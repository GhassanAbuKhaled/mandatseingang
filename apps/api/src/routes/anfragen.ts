import type { AiProvider, Retriever } from '@plattform/ai';
import { can, type AuthUser } from '@plattform/auth';
import { createContractValidator, spec, type components } from '@plattform/contract';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { KonfliktError, type AppDeps, type AppEnv, type Store } from '../deps.ts';
import {
  personenIndex,
  toAnfrageDetail,
  toAnfrageKurz,
  toTriage,
  type AnfrageKurz,
  type Sicht,
} from '../domain/mapper.ts';
import {
  BEREITS_ENTSCHIEDEN,
  istOffen,
  pruefeEntscheidung,
  type EntscheidungNeu,
} from '../domain/regeln.ts';
import { runTriage, type TriageErgebnis } from '../domain/triage.ts';
import {
  DRINGLICHKEITEN,
  RECHTSGEBIETE,
  STATUS_WERTE,
  type AnfrageRow,
  type Dringlichkeit,
} from '../domain/types.ts';
import { allow } from '../middleware/auth.ts';
import { validBody } from '../middleware/validate.ts';
import { problem } from '../problem.ts';

type AnfrageNeu = components['schemas']['AnfrageNeu'];

const validator = createContractValidator(spec);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Der Vertrags-Validator prüft keine Query-Parameter: unbekannte Filterwerte → 400. */
const filterSchema = z.object({
  status: z.enum(STATUS_WERTE).optional(),
  rechtsgebiet: z.enum(RECHTSGEBIETE).optional(),
  dringlichkeit: z.enum(DRINGLICHKEITEN).optional(),
});

/** Herkunft, wenn der Anbieter nie geantwortet hat (sonst steht sie im Ergebnis). */
const HERKUNFT_DES_ANBIETERS = {
  mock: 'regelbasiert',
  recorded: 'aufgezeichnet',
  claude: 'live',
  'openai-compatible': 'live',
} as const satisfies Record<AiProvider['name'], string>;

const vergleiche = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Neueste zuerst; bei gleicher Zeit die höhere Nummer. */
const neuesteZuerst = (a: AnfrageKurz, b: AnfrageKurz) =>
  vergleiche(b.erstelltAm, a.erstelltAm) || vergleiche(b.nummer, a.nummer);

const RANG: Record<Dringlichkeit, number> = { hoch: 0, mittel: 1, niedrig: 2 };
const rang = (z: AnfrageKurz) => (z.dringlichkeit ? RANG[z.dringlichkeit] : 3);

/** Eingang der Kanzlei: hoch, mittel, niedrig, ohne Einordnung; darin neueste zuerst. */
const nachDringlichkeit = (a: AnfrageKurz, b: AnfrageKurz) =>
  rang(a) - rang(b) || neuesteZuerst(a, b);

/** Kanzlei sieht alles, Mandant:in nur Eigenes, sonst nichts. */
function sichtVon(user: AuthUser): Sicht | null {
  if (can(user, 'anfrage:lesen:alle')) return 'kanzlei';
  if (can(user, 'anfrage:lesen:eigene')) return 'mandant';
  return null;
}

const nichtGefunden = (c: Context) => problem(c, 404, 'Nicht gefunden');

const ungueltig = (c: Context, detail: string) => problem(c, 400, 'Ungültige Anfrage', detail);

/** Detail in der Ansicht `sicht`; für die Mandant:in werden Triage und Verlauf gar nicht geladen. */
async function detailVon(store: Store, row: AnfrageRow, sicht: Sicht) {
  if (sicht === 'mandant') {
    const ich = await store.personen.get(row.mandantId);
    return toAnfrageDetail(row, null, [], [], personenIndex(ich ? [ich] : []), 'mandant');
  }
  const [triage, entscheidungen, verlauf, personen] = await Promise.all([
    store.triagen.current(row.id),
    store.entscheidungen.list(row.id),
    store.verlauf.list(row.id),
    store.personen.list(),
  ]);
  return toAnfrageDetail(row, triage, entscheidungen, verlauf, personenIndex(personen), 'kanzlei');
}

export function anfragenRoutes(deps: AppDeps) {
  const now = deps.now ?? (() => new Date());
  const heute = deps.heute ?? now;

  /** Anfrage aus dem Pfad; `null` bei unbekannter oder nicht sichtbarer Kennung. */
  async function ladeAnfrage(c: Context<AppEnv>): Promise<AnfrageRow | null> {
    const id = c.req.param('id') ?? '';
    if (!UUID.test(id)) return null;
    const row = await c.var.store.anfragen.get(id);
    // Zweite Schicht neben dem Speicher: eine Mandant:in sieht nur eigene Anfragen.
    if (row && sichtVon(c.var.user) !== 'kanzlei' && row.mandantId !== c.var.user.id) return null;
    return row;
  }

  /** Triage laufen lassen. Ein ungültiger Vorschlag ist ein Ergebnis, kein Fehler. */
  async function triageErstellen(row: AnfrageRow, ai: AiProvider, retriever: Retriever) {
    const ergebnis = await runTriage(
      { ai, retriever, heute: heute() },
      { betreff: row.betreff, text: row.text, unternehmen: row.unternehmen },
    );
    return mitAnbieter(ergebnis, ai);
  }

  return new Hono<AppEnv>()
    .get('/anfragen', async (c) => {
      const user = c.var.user;
      const sicht = sichtVon(user);
      if (!sicht) return problem(c, 403, 'Keine Berechtigung');
      const filter = filterSchema.safeParse(c.req.query());
      if (!filter.success) {
        const felder = [...new Set(filter.error.issues.map((i) => String(i.path[0])))];
        return ungueltig(c, `Unbekannter Filterwert für ${felder.join(', ')}.`);
      }
      const { status, rechtsgebiet, dringlichkeit } = filter.data;
      // Sonst ließe sich die Einordnung der eigenen Anfragen über den Filter erraten.
      if (sicht === 'mandant' && (rechtsgebiet || dringlichkeit)) {
        return problem(
          c,
          403,
          'Keine Berechtigung',
          'Nach Rechtsgebiet oder Dringlichkeit filtert nur die Kanzlei.',
        );
      }
      const store = c.var.store;
      const rows = await store.anfragen.list({
        alle: sicht === 'kanzlei',
        mandantId: user.id,
        ...(status && { status }),
        ...(rechtsgebiet && { rechtsgebiet }),
        ...(dringlichkeit && { dringlichkeit }),
      });
      if (sicht === 'mandant') {
        // Ohne Einordnung und nicht nach Dringlichkeit sortiert: Auch die Reihenfolge verrät nichts.
        const eintraege = rows
          .filter((r) => r.mandantId === user.id)
          .map((r) => toAnfrageKurz(r, null, null, new Map(), 'mandant'));
        return c.json({ eintraege: eintraege.sort(neuesteZuerst) });
      }
      const personen = personenIndex(await store.personen.list());
      const eintraege = await Promise.all(
        rows.map(async (r) => {
          const [triage, entscheidungen] = await Promise.all([
            store.triagen.current(r.id),
            store.entscheidungen.list(r.id),
          ]);
          return toAnfrageKurz(r, triage, entscheidungen[0] ?? null, personen, 'kanzlei');
        }),
      );
      return c.json({ eintraege: eintraege.sort(nachDringlichkeit) });
    })
    .post(
      '/anfragen',
      allow('anfrage:erstellen'),
      validBody(validator, 'createAnfrage'),
      async (c) => {
        const body = c.var.body as AnfrageNeu;
        const betreff = body.betreff.trim();
        const text = body.text.trim();
        if (betreff.length < 3) {
          return ungueltig(
            c,
            'Der Betreff braucht mindestens 3 Zeichen (ohne Leerzeichen am Rand).',
          );
        }
        if (text.length < 20) {
          return ungueltig(
            c,
            'Das Anliegen braucht mindestens 20 Zeichen (ohne Leerzeichen am Rand).',
          );
        }
        const store = c.var.store;
        const row = await store.anfragen.create(c.var.user.id, {
          betreff,
          text,
          unternehmen: body.unternehmen?.trim() || null,
        });
        if (deps.ai && deps.retriever && deps.kiDienst) {
          // Gespeichert wird über den KI-Dienst, nicht über den Speicher der Mandant:in: Sie darf
          // keine Triage schreiben. Ein Ausfall der KI verliert nie die Anfrage: Sie bleibt `neu`.
          try {
            const ergebnis = await triageErstellen(row, deps.ai, deps.retriever);
            await deps.kiDienst({ now }).speichereTriage(row.id, ergebnis);
          } catch (error) {
            console.error(
              'Triage beim Anlegen fehlgeschlagen, die Anfrage ist gespeichert:',
              error,
            );
          }
        }
        return c.json(await detailVon(store, row, 'mandant'), 201);
      },
    )
    .get('/anfragen/:id', async (c) => {
      const sicht = sichtVon(c.var.user);
      const row = sicht ? await ladeAnfrage(c) : null;
      if (!sicht || !row) return nichtGefunden(c);
      return c.json(await detailVon(c.var.store, row, sicht));
    })
    .post('/anfragen/:id/oeffnen', allow('anfrage:lesen:alle'), async (c) => {
      const id = c.req.param('id');
      const row = UUID.test(id) ? await c.var.store.anfragen.oeffnen(id, c.var.user.id) : null;
      if (!row) return nichtGefunden(c);
      return c.json(await detailVon(c.var.store, row, 'kanzlei'));
    })
    .post('/anfragen/:id/triage', allow('triage:neu_starten'), async (c) => {
      const row = await ladeAnfrage(c);
      if (!row) return nichtGefunden(c);
      if (!istOffen(row.status)) return problem(c, 409, 'Konflikt', BEREITS_ENTSCHIEDEN);
      if (!deps.ai || !deps.retriever || !deps.kiDienst) {
        return problem(
          c,
          503,
          'KI nicht eingerichtet',
          'Für die Triage fehlen KI-Anbieter, Wissensbasis oder KI-Dienst.',
        );
      }
      const ergebnis = await triageErstellen(row, deps.ai, deps.retriever);
      try {
        // Gespeichert wird über den KI-Dienst (die Kanzlei hat oben `triage:neu_starten` gezeigt):
        // Personen schreiben nie selbst einen KI-Vorschlag. Er prüft erneut: Wurde entschieden,
        // während die KI rechnete, gilt die Entscheidung.
        const gespeichert = await deps.kiDienst({ now }).speichereTriage(row.id, ergebnis);
        // Antwort aus dem Speicher der Kanzlei (Zeit der Datenbank), solange keine neuere kam.
        const aktuell = await c.var.store.triagen.current(row.id);
        return c.json(toTriage(aktuell?.id === gespeichert.id ? aktuell : gespeichert));
      } catch (error) {
        if (error instanceof KonfliktError) return problem(c, 409, 'Konflikt', error.message);
        throw error;
      }
    })
    .post(
      '/anfragen/:id/entscheidungen',
      allow('entscheidung:treffen'),
      validBody(validator, 'createEntscheidung'),
      async (c) => {
        const input = c.var.body as EntscheidungNeu;
        const user = c.var.user;
        if (input.aktion === 'weiterleiten' && !can(user, 'entscheidung:weiterleiten')) {
          return problem(c, 403, 'Keine Berechtigung', 'Weiterleiten dürfen nur Partner:innen.');
        }
        const store = c.var.store;
        const row = await ladeAnfrage(c);
        if (!row) return nichtGefunden(c);
        const personen = await store.personen.list();
        const kanzleiIds = personen.filter((p) => p.rolle !== 'mandant').map((p) => p.id);
        const regel = pruefeEntscheidung(input, { kanzleiIds });
        if (regel) return ungueltig(c, regel);
        try {
          // Nur die Angaben der Person: `vorher` und fehlende Werte setzt der Speicher im selben
          // Schritt aus der neuesten Triage (Supabase: Trigger unter der Sperre der Anfrage).
          await store.entscheidungen.create({
            anfrageId: row.id,
            aktion: input.aktion,
            rechtsgebiet: input.rechtsgebiet ?? null,
            dringlichkeit: input.dringlichkeit ?? null,
            begruendung: input.begruendung?.trim() || null,
            an: input.aktion === 'weiterleiten' ? (input.an ?? null) : null,
            entschiedenVon: user.id,
          });
        } catch (error) {
          if (error instanceof KonfliktError) return problem(c, 409, 'Konflikt', error.message);
          throw error;
        }
        const entschieden = (await store.anfragen.get(row.id)) ?? row;
        return c.json(await detailVon(store, entschieden, 'kanzlei'), 201);
      },
    );
}

/** Antwortete der Anbieter nie (z. B. zweimal nicht erreichbar), Modell und Herkunft aus ihm. */
function mitAnbieter(e: TriageErgebnis, ai: AiProvider): TriageErgebnis {
  if (e.gueltig) return e;
  return {
    ...e,
    modell: e.modell ?? ai.name,
    herkunft: e.herkunft ?? HERKUNFT_DES_ANBIETERS[ai.name],
  };
}
