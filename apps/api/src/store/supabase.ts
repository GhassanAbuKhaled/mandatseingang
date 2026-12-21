import { can } from '@plattform/auth';
import { createClient, type PostgrestError, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { SupabaseOptions } from '../auth/supabase.ts';
import { KonfliktError, type KiDienstFactory, type Store, type StoreFactory } from '../deps.ts';
import type { Pruefungen } from '../domain/pruefung.ts';
import { wirksameEinordnung } from '../domain/regeln.ts';
import type { TriageErgebnis } from '../domain/triage.ts';
import { pruefungenSchema, trefferSchema, triageAntwortSchema } from '../domain/triage-schema.ts';
import type {
  Aktion,
  AnfrageRow,
  Dringlichkeit,
  EntscheidungRow,
  PersonRow,
  Rechtsgebiet,
  Status,
  TriageRow,
  VerlaufRow,
} from '../domain/types.ts';

// Domänen-Speicher auf Supabase. Jeder Aufruf geht mit dem JWT des Benutzers an PostgREST: Postgres
// sieht dessen Rolle und `auth.uid()`, RLS greift immer (Migration `…_mandatseingang.sql`). Der
// geheime Schlüssel kommt hier nie vor. Zeitstempel, Nummern, Status, Bearbeitung, Verlauf, `vorher`
// und übernommene Werte setzt die Datenbank (Trigger, `anfrage_oeffnen`); Triagen schreibt nur der
// KI-Dienst (`createSupabaseKiDienst`). Verhalten und Fehler wie der Memory-Store
// (`store/memory.ts`): verbotene Wege werfen „Keine Berechtigung im Speicher: …“ schon vor der
// Datenbank (die sie ohnehin ablehnt), Konflikte werden zu `KonfliktError`.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Fehlercode der Datenbank für „schon entschieden oder nicht mehr offen“ (PostgREST: HTTP 409). */
const SCHON_ENTSCHIEDEN = 'PT409';
/** Zweite Entscheidung, die an der Sperre vorbeikäme: Unique-Constraint auf `anfrage_id`. */
const UNIQUE_VERLETZT = '23505';
/** Der Trigger findet die Anfrage nicht. */
const NICHT_GEFUNDEN = 'P0002';

interface BearbeitungDb {
  geoeffnet_von: string | null;
  zugewiesen_an: string | null;
}

interface AnfrageDb {
  id: string;
  nummer: string;
  mandant_id: string;
  betreff: string;
  text: string;
  unternehmen: string | null;
  status: Status;
  erstellt_am: string;
  /**
   * Eingebettet (1:1); nur die Kanzlei liest die Tabelle, für Mandant:innen `null`. Je nach
   * PostgREST-Version Objekt oder Liste.
   */
  anfragen_bearbeitung: BearbeitungDb | BearbeitungDb[] | null;
}

/** Spalten einer Anfrage samt Bearbeitung (für die Mandant:in liefert RLS keine Bearbeitung). */
const ANFRAGE = '*, anfragen_bearbeitung(geoeffnet_von, zugewiesen_an)';

interface TriageDb {
  id: string;
  anfrage_id: string;
  gueltig: boolean;
  /** Ungeprüftes JSON; `toTriage` prüft es. */
  ergebnis: { antwort?: unknown; fehler?: unknown } | null;
  treffer: unknown;
  pruefungen: unknown;
  modell: string | null;
  herkunft: 'live' | 'aufgezeichnet' | 'regelbasiert' | null;
  aufgezeichnet_am: string | null;
  versuche: number;
  erstellt_am: string;
  lfd: number;
}

interface EntscheidungDb {
  id: string;
  anfrage_id: string;
  aktion: Aktion;
  rechtsgebiet: Rechtsgebiet | null;
  dringlichkeit: Dringlichkeit | null;
  begruendung: string | null;
  an: string | null;
  entschieden_von: string;
  vorher: { rechtsgebiet: Rechtsgebiet | null; dringlichkeit: Dringlichkeit | null };
  erstellt_am: string;
}

interface VerlaufDb {
  id: string;
  anfrage_id: string;
  zeit: string;
  art: VerlaufRow['art'];
  person_id: string | null;
  quellen: number | null;
  gueltig: boolean | null;
  aktion: Aktion | null;
  an: string | null;
}

/** Anfrage mit eingebetteten Triagen und Entscheidung (nur für den Klassifikationsfilter). */
interface AnfrageMitEinordnungDb extends AnfrageDb {
  triagen: TriageDb[] | null;
  /** Wegen `unique (anfrage_id)` liefert PostgREST ein Objekt; je nach Version auch eine Liste. */
  entscheidungen: EntscheidungDb | EntscheidungDb[] | null;
}

/** Zeitstempel der Datenbank in der Form des Memory-Stores (ISO, UTC, Millisekunden). */
const iso = (zeit: string) => new Date(zeit).toISOString();

function toAnfrage(r: AnfrageDb): AnfrageRow {
  const bearbeitung = [r.anfragen_bearbeitung ?? []].flat()[0];
  return {
    id: r.id,
    nummer: r.nummer,
    mandantId: r.mandant_id,
    betreff: r.betreff,
    text: r.text,
    unternehmen: r.unternehmen,
    status: r.status,
    zugewiesenAn: bearbeitung?.zugewiesen_an ?? null,
    geoeffnetVon: bearbeitung?.geoeffnet_von ?? null,
    erstelltAm: iso(r.erstellt_am),
  };
}

const fehlerSchema = z.array(z.string());
const KEINE_PRUEFUNGEN: Pruefungen = {
  formatGueltig: false,
  zitate: { woertlich: 0, gesamt: 0 },
  quellen: { ausSuche: 0, gesamt: 0 },
};
const TRIAGE_BESCHAEDIGT = 'Die gespeicherte Triage hat ein ungültiges Format.';

/**
 * Triage aus der Datenbank, geprüft mit den Schemas des Memory-Stores (die Datenbank prüft JSON nur
 * grob). Eine beschädigte Zeile gilt als ungültiger
 * Vorschlag, statt Eingang und Detail scheitern zu lassen. Die Schemas geben die Felder auch in der
 * Reihenfolge des Memory-Stores zurück (jsonb sortiert Schlüssel um).
 */
function toTriage(r: TriageDb): TriageRow {
  const treffer = z.array(trefferSchema).safeParse(r.treffer);
  const pruefungen = pruefungenSchema.safeParse(r.pruefungen);
  const basis = {
    id: r.id,
    anfrageId: r.anfrage_id,
    erstelltAm: iso(r.erstellt_am),
    treffer: treffer.success ? treffer.data : [],
    versuche: r.versuche,
    pruefungen: pruefungen.success ? pruefungen.data : KEINE_PRUEFUNGEN,
  };
  const herkunft = {
    ...(r.modell !== null && { modell: r.modell }),
    ...(r.herkunft !== null && { herkunft: r.herkunft }),
  };
  const beschaedigt: TriageRow = {
    ...basis,
    gueltig: false,
    fehler: [TRIAGE_BESCHAEDIGT],
    ...herkunft,
  };
  if (!treffer.success || !pruefungen.success) return beschaedigt;
  if (r.gueltig) {
    const antwort = triageAntwortSchema.safeParse(r.ergebnis?.antwort);
    if (!antwort.success || r.modell === null || r.herkunft === null) return beschaedigt;
    return {
      ...basis,
      gueltig: true,
      antwort: antwort.data,
      modell: r.modell,
      herkunft: r.herkunft,
      ...(r.aufgezeichnet_am !== null && { aufgezeichnetAm: iso(r.aufgezeichnet_am) }),
    };
  }
  const fehler = fehlerSchema.safeParse(r.ergebnis?.fehler);
  if (!fehler.success) return beschaedigt;
  return { ...basis, gueltig: false, fehler: fehler.data, ...herkunft };
}

/** Spalten für `triagen` aus dem Ergebnis der Triage. */
function triageZeile(anfrageId: string, e: TriageErgebnis) {
  return {
    anfrage_id: anfrageId,
    gueltig: e.gueltig,
    ergebnis: e.gueltig ? { antwort: e.antwort } : { fehler: e.fehler },
    treffer: e.treffer,
    pruefungen: e.pruefungen,
    modell: e.modell ?? null,
    herkunft: e.herkunft ?? null,
    aufgezeichnet_am: (e.gueltig && e.aufgezeichnetAm) || null,
    versuche: e.versuche,
  };
}

const toEntscheidung = (r: EntscheidungDb): EntscheidungRow => ({
  id: r.id,
  anfrageId: r.anfrage_id,
  aktion: r.aktion,
  rechtsgebiet: r.rechtsgebiet,
  dringlichkeit: r.dringlichkeit,
  begruendung: r.begruendung,
  an: r.an,
  entschiedenVon: r.entschieden_von,
  vorher: { rechtsgebiet: r.vorher.rechtsgebiet, dringlichkeit: r.vorher.dringlichkeit },
  erstelltAm: iso(r.erstellt_am),
});

function toVerlauf(r: VerlaufDb): VerlaufRow {
  const basis = { id: r.id, anfrageId: r.anfrage_id, zeit: iso(r.zeit), personId: r.person_id };
  switch (r.art) {
    case 'triage':
      return { ...basis, art: 'triage', quellen: r.quellen ?? 0, gueltig: r.gueltig ?? false };
    case 'entschieden':
      if (r.aktion === null) throw new Error(`Supabase-Speicher: Verlauf ${r.id} ohne Aktion.`);
      return { ...basis, art: 'entschieden', aktion: r.aktion, an: r.an };
    default:
      return { ...basis, art: r.art };
  }
}

const toPerson = (r: PersonRow): PersonRow => ({
  id: r.id,
  name: r.name,
  rolle: r.rolle,
  unternehmen: r.unternehmen,
});

/** Neueste Triage (Zeit, dann Einfügereihenfolge) wie `triagen.current`. */
function neuesteTriage(triagen: readonly TriageDb[] | null): TriageDb | null {
  let neueste: TriageDb | null = null;
  for (const t of triagen ?? []) {
    const zeit = Date.parse(t.erstellt_am);
    const bisher = neueste ? Date.parse(neueste.erstellt_am) : -Infinity;
    if (zeit > bisher || (zeit === bisher && t.lfd > (neueste?.lfd ?? -Infinity))) neueste = t;
  }
  return neueste;
}

/** Datenbankfehler → Fehler des Speichers; `konflikte` sind die Codes, die 409 bedeuten. */
function alsFehler(
  error: PostgrestError,
  was: string,
  { konflikte = [] as string[], anfrageId }: { konflikte?: string[]; anfrageId?: string } = {},
): Error {
  if (konflikte.includes(error.code)) return new KonfliktError();
  if (error.code === NICHT_GEFUNDEN && anfrageId) {
    return new Error(`Anfrage ${anfrageId} nicht gefunden.`);
  }
  return new Error(`Supabase-Speicher: ${was} fehlgeschlagen (${error.code}: ${error.message}).`);
}

type Antwort = { data: unknown; error: PostgrestError | null };

async function ergebnis<T>(
  anfrage: PromiseLike<Antwort>,
  was: string,
  fehler?: Parameters<typeof alsFehler>[2],
): Promise<T> {
  const { data, error } = await anfrage;
  if (error) throw alsFehler(error, was, fehler);
  return data as T;
}

function pruefeOptionen(opts: SupabaseOptions) {
  if (!opts.url || !opts.publishableKey) {
    throw new Error('Supabase-Speicher: URL und Publishable Key fehlen.');
  }
}

/** Client mit dem Token eines Benutzers (ohne eigene Sitzung): PostgREST und RLS sehen ihn. */
function clientMit(opts: SupabaseOptions, token: () => Promise<string>): SupabaseClient {
  return createClient(opts.url, opts.publishableKey, { accessToken: token });
}

/**
 * Domänen-Speicher je Benutzer (`AppDeps.stores`). Pro Anfrage ein Client mit dem JWT des Benutzers.
 */
export function createSupabaseStores(opts: SupabaseOptions): StoreFactory {
  pruefeOptionen(opts);
  return (user, token) => {
    const db = clientMit(opts, async () => token);
    const kanzlei = can(user, 'anfrage:lesen:alle');
    const verboten = (was: string) => new Error(`Keine Berechtigung im Speicher: ${was}.`);

    const store: Store = {
      anfragen: {
        async list(f) {
          const klassifiziert = Boolean(f.rechtsgebiet || f.dringlichkeit);
          let query = db
            .from('anfragen')
            .select(klassifiziert ? `${ANFRAGE}, triagen(*), entscheidungen(*)` : ANFRAGE);
          if (!(f.alle && kanzlei)) query = query.eq('mandant_id', f.mandantId);
          if (f.status) query = query.eq('status', f.status);
          const rows = await ergebnis<AnfrageMitEinordnungDb[]>(
            query.order('erstellt_am').order('nummer'),
            'Anfragen lesen',
          );
          return rows
            .filter((r) => {
              if (!klassifiziert) return true;
              // Wie RLS: Was die Person nicht sehen darf, liefert die Datenbank gar nicht mit.
              const triage = neuesteTriage(r.triagen);
              const e = [r.entscheidungen ?? []].flat()[0];
              const einordnung = wirksameEinordnung(
                triage ? toTriage(triage) : null,
                e ? toEntscheidung(e) : null,
              );
              return (
                (!f.rechtsgebiet || einordnung.rechtsgebiet === f.rechtsgebiet) &&
                (!f.dringlichkeit || einordnung.dringlichkeit === f.dringlichkeit)
              );
            })
            .map(toAnfrage);
        },
        async get(id) {
          if (!UUID.test(id)) return null;
          const row = await ergebnis<AnfrageDb | null>(
            db.from('anfragen').select(ANFRAGE).eq('id', id).maybeSingle(),
            'Anfrage lesen',
          );
          return row ? toAnfrage(row) : null;
        },
        async create(mandantId, input) {
          if (!can(user, 'anfrage:erstellen') || mandantId !== user.id) {
            throw verboten('Anfrage für eine andere Person anlegen');
          }
          const row = await ergebnis<AnfrageDb>(
            db
              .from('anfragen')
              .insert({
                mandant_id: mandantId,
                betreff: input.betreff,
                text: input.text,
                unternehmen: input.unternehmen ?? null,
              })
              .select(ANFRAGE)
              .single(),
            'Anfrage anlegen',
          );
          return toAnfrage(row);
        },
        async oeffnen(id, personId) {
          if (!can(user, 'anfrage:oeffnen') || personId !== user.id)
            throw verboten('Anfrage öffnen');
          if (!UUID.test(id)) return null;
          const rows = await ergebnis<{ id: string }[]>(
            db.rpc('anfrage_oeffnen', { p_id: id }).select('id'),
            'Anfrage öffnen',
          );
          // Die Bearbeitung mit eigener Abfrage: In den Aufruf eingebettet läse PostgREST sie in
          // derselben Anweisung, also im Stand vor dem Öffnen.
          return rows[0] ? store.anfragen.get(id) : null;
        },
      },
      triagen: {
        async current(anfrageId) {
          const row = await ergebnis<TriageDb | null>(
            db
              .from('triagen')
              .select('*')
              .eq('anfrage_id', anfrageId)
              .order('erstellt_am', { ascending: false })
              .order('lfd', { ascending: false })
              .limit(1)
              .maybeSingle(),
            'Triage lesen',
          );
          return row ? toTriage(row) : null;
        },
        // Kein Schreibweg: Triagen fügt nur der KI-Dienst ein (RLS ebenso).
      },
      entscheidungen: {
        async list(anfrageId) {
          const rows = await ergebnis<EntscheidungDb[]>(
            db.from('entscheidungen').select('*').eq('anfrage_id', anfrageId),
            'Entscheidungen lesen',
          );
          return rows.map(toEntscheidung);
        },
        async create(input) {
          const darf =
            can(user, 'entscheidung:treffen') &&
            input.entschiedenVon === user.id &&
            (input.aktion !== 'weiterleiten' || can(user, 'entscheidung:weiterleiten'));
          if (!darf) throw verboten(`Entscheidung „${input.aktion}“`);
          // `vorher` und fehlende Werte setzt der Trigger unter der Sperre der Anfrage aus der
          // neuesten Triage (`kiEinordnung`, `entschiedeneWerte`), ohne Wettlauf.
          const row = await ergebnis<EntscheidungDb>(
            db
              .from('entscheidungen')
              .insert({
                anfrage_id: input.anfrageId,
                aktion: input.aktion,
                rechtsgebiet: input.rechtsgebiet,
                dringlichkeit: input.dringlichkeit,
                begruendung: input.begruendung,
                an: input.an,
                entschieden_von: input.entschiedenVon,
              })
              .select('*')
              .single(),
            'Entscheidung speichern',
            { konflikte: [SCHON_ENTSCHIEDEN, UNIQUE_VERLETZT], anfrageId: input.anfrageId },
          );
          return toEntscheidung(row);
        },
        async listAll() {
          const rows = await ergebnis<EntscheidungDb[]>(
            db.from('entscheidungen').select('*').order('erstellt_am').order('id'),
            'Entscheidungen lesen',
          );
          return rows.map(toEntscheidung);
        },
      },
      verlauf: {
        async list(anfrageId) {
          const rows = await ergebnis<VerlaufDb[]>(
            db.from('verlauf').select('*').eq('anfrage_id', anfrageId).order('zeit').order('lfd'),
            'Verlauf lesen',
          );
          return rows.map(toVerlauf);
        },
      },
      personen: {
        async list() {
          const rows = await ergebnis<PersonRow[]>(
            db.from('personen').select('*').order('id'),
            'Personen lesen',
          );
          return rows.map(toPerson);
        },
        async get(id) {
          if (!UUID.test(id)) return null;
          const row = await ergebnis<PersonRow | null>(
            db.from('personen').select('*').eq('id', id).maybeSingle(),
            'Person lesen',
          );
          return row ? toPerson(row) : null;
        },
      },
    };
    return store;
  };
}

/**
 * Schreibweg der KI (`AppDeps.kiDienst`) über den technischen Benutzer mit der Rolle `ki_dienst`, der
 * einzige für Triagen: darf nur Triagen für offene Anfragen einfügen und nichts lesen. Deshalb ohne Rückgabe der Zeile
 * (`return=minimal`): Die Kennung erzeugt der Dienst selbst; `erstelltAm` der Rückgabe ist die Uhr
 * der App, gespeichert ist die Zeit der Datenbank. `token` liefert ein gültiges Access Token, z. B.
 * `kiDienstAnmeldung(…)`. Wirft `KonfliktError`, wenn die Anfrage schon entschieden ist.
 */
export function createSupabaseKiDienst(
  opts: SupabaseOptions,
  token: () => Promise<string>,
): KiDienstFactory {
  pruefeOptionen(opts);
  const db = clientMit(opts, token);
  return (ctx) => ({
    async speichereTriage(anfrageId, e) {
      const id = crypto.randomUUID();
      await ergebnis<null>(
        db.from('triagen').insert({ id, ...triageZeile(anfrageId, e) }),
        'Triage des KI-Dienstes speichern',
        { konflikte: [SCHON_ENTSCHIEDEN], anfrageId },
      );
      return { ...structuredClone(e), id, anfrageId, erstelltAm: ctx.now().toISOString() };
    },
  });
}

/** Erneut anmelden, wenn das Token in weniger als einer Minute abläuft. */
const VORLAUF_MS = 60_000;

/**
 * Access Token des KI-Dienstes über eine Anmeldung mit Passwort, im Speicher gehalten und vor dem
 * Ablauf erneuert. Eine Anmeldung je Stunde statt je Anfrage (Supabase begrenzt Anmeldungen).
 */
export function kiDienstAnmeldung(
  opts: SupabaseOptions,
  email: string,
  passwort: string,
): () => Promise<string> {
  pruefeOptionen(opts);
  const auth = createClient(opts.url, opts.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).auth;
  let gueltig: { token: string; bis: number } | null = null;
  let laufend: Promise<string> | null = null;

  const anmelden = async () => {
    const { data, error } = await auth.signInWithPassword({ email, password: passwort });
    if (error || !data.session) {
      throw new Error(
        `KI-Dienst: Anmeldung als ${email} fehlgeschlagen (${error?.message ?? 'keine Sitzung'}). ` +
          'Stimmt KI_DIENST_PASSWORT? `npm run setup` legt den Benutzer neu an.',
      );
    }
    const bis = (data.session.expires_at ?? 0) * 1000;
    gueltig = { token: data.session.access_token, bis };
    return gueltig.token;
  };

  return async () => {
    if (gueltig && gueltig.bis - VORLAUF_MS > Date.now()) return gueltig.token;
    laufend ??= anmelden().finally(() => {
      laufend = null;
    });
    return laufend;
  };
}
