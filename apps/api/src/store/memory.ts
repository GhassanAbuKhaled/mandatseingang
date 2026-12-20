import { can } from '@plattform/auth';
import { z } from 'zod';
import {
  KonfliktError,
  type KiDienstFactory,
  type Store,
  type StoreContext,
  type StoreFactory,
} from '../deps.ts';
import { DEMO_PERSONEN } from '../domain/personen.ts';
import { istOffen, STATUS_NACH_AKTION, wirksameEinordnung } from '../domain/regeln.ts';
import { kalendertag } from '../domain/stichtag.ts';
import type { TriageErgebnis } from '../domain/triage.ts';
import { triageAntwortSchema } from '../domain/triage-schema.ts';
import {
  AKTIONEN,
  DRINGLICHKEITEN,
  RECHTSGEBIETE,
  STATUS_WERTE,
  type AnfrageRow,
  type EntscheidungRow,
  type PersonRow,
  type TriageRow,
  type VerlaufRow,
} from '../domain/types.ts';

/** Zustand des Memory-Stores (Demo im Browser, Tests). Personen sind fest und gehören nicht dazu. */
export interface MemoryState {
  version: 2;
  /** Nächste fortlaufende Nummer (`A-<Jahr>-<Nummer>`). */
  naechsteNummer: number;
  /** Zähler für stabile Kennungen je Art (gleicher Ablauf → gleiche Adressen in der Demo). */
  naechsteId: { anfrage: number; triage: number; entscheidung: number; verlauf: number };
  anfragen: AnfrageRow[];
  triagen: TriageRow[];
  entscheidungen: EntscheidungRow[];
  verlauf: VerlaufRow[];
}

/** Speicherort für den Zustand, z. B. localStorage im Browser. `load` liefert ungeprüfte Daten. */
export interface Persistence<S> {
  load(): unknown;
  save(state: S): void;
}

export interface MemoryStoreOptions {
  seed?: MemoryState;
  persistence?: Persistence<MemoryState>;
  /** Personen (Standard: Demo-Benutzer und Beispiel-Mandant:innen). */
  personen?: readonly PersonRow[];
}

/** Leerer Zustand; die Demo füllt ihn über die echte API (`seedBeispiele`). */
export const DEFAULT_SEED: MemoryState = {
  version: 2,
  naechsteNummer: 136,
  naechsteId: { anfrage: 1, triage: 1, entscheidung: 1, verlauf: 1 },
  anfragen: [],
  triagen: [],
  entscheidungen: [],
  verlauf: [],
};

// Form des gespeicherten Zustands: Was nicht passt (alte Version, von Hand geändert, kaputt),
// wird verworfen, statt später in einer Route zu scheitern.
const kennung = z.string().min(1);
const zeitpunkt = z.string().min(1);
const einordnung = z.object({
  rechtsgebiet: z.enum(RECHTSGEBIETE).nullable(),
  dringlichkeit: z.enum(DRINGLICHKEITEN).nullable(),
});
const anfrageSchema = z.object({
  id: kennung,
  nummer: z.string().regex(/^A-\d{4}-\d{4}$/),
  mandantId: kennung,
  betreff: z.string(),
  text: z.string(),
  unternehmen: z.string().nullable(),
  status: z.enum(STATUS_WERTE),
  zugewiesenAn: kennung.nullable(),
  geoeffnetVon: kennung.nullable(),
  erstelltAm: zeitpunkt,
});
const trefferSchema = z.object({
  passage: z.object({
    id: kennung,
    dokument: z.string(),
    titel: z.string(),
    abschnitt: z.string().optional(),
    art: z.string(),
    text: z.string(),
    quelleUrl: z.string().optional(),
  }),
  score: z.number(),
  rank: z.number().int().min(1),
  method: z.enum(['bm25', 'vektor', 'hybrid']),
  matchedTerms: z.array(z.string()),
  ranks: z.object({ bm25: z.number().int().optional(), vektor: z.number().int().optional() }),
});
const anzahl = z.number().int().min(0);
const pruefungenSchema = z.object({
  formatGueltig: z.boolean(),
  zitate: z.object({ woertlich: anzahl, gesamt: anzahl }),
  quellen: z.object({ ausSuche: anzahl, gesamt: anzahl }),
});
const herkunft = z.enum(['live', 'aufgezeichnet', 'regelbasiert']);
const triageBasis = {
  id: kennung,
  anfrageId: kennung,
  erstelltAm: zeitpunkt,
  treffer: z.array(trefferSchema),
  versuche: anzahl,
  pruefungen: pruefungenSchema,
};
const triageSchema = z.discriminatedUnion('gueltig', [
  z.object({
    ...triageBasis,
    gueltig: z.literal(true),
    antwort: triageAntwortSchema,
    modell: z.string(),
    herkunft,
    aufgezeichnetAm: z.string().optional(),
  }),
  z.object({
    ...triageBasis,
    gueltig: z.literal(false),
    fehler: z.array(z.string()),
    modell: z.string().optional(),
    herkunft: herkunft.optional(),
  }),
]);
const entscheidungSchema = einordnung.extend({
  id: kennung,
  anfrageId: kennung,
  aktion: z.enum(AKTIONEN),
  begruendung: z.string().nullable(),
  an: kennung.nullable(),
  entschiedenVon: kennung,
  vorher: einordnung,
  erstelltAm: zeitpunkt,
});
const verlaufBasis = {
  id: kennung,
  anfrageId: kennung,
  zeit: zeitpunkt,
  personId: kennung.nullable(),
};
const verlaufSchema = z.discriminatedUnion('art', [
  z.object({ ...verlaufBasis, art: z.literal('eingegangen') }),
  z.object({ ...verlaufBasis, art: z.literal('triage'), quellen: anzahl, gueltig: z.boolean() }),
  z.object({ ...verlaufBasis, art: z.literal('geoeffnet') }),
  z.object({
    ...verlaufBasis,
    art: z.literal('entschieden'),
    aktion: z.enum(AKTIONEN),
    an: kennung.nullable(),
  }),
]);
const zaehler = z.number().int().min(1);
const memoryStateSchema = z.object({
  version: z.literal(2),
  naechsteNummer: zaehler,
  naechsteId: z.object({
    anfrage: zaehler,
    triage: zaehler,
    entscheidung: zaehler,
    verlauf: zaehler,
  }),
  anfragen: z.array(anfrageSchema),
  triagen: z.array(triageSchema),
  entscheidungen: z.array(entscheidungSchema),
  verlauf: z.array(verlaufSchema),
});

/** Gespeicherter Zustand in geprüfter Form oder `null`. */
function alsMemoryState(v: unknown): MemoryState | null {
  const geprueft = memoryStateSchema.safeParse(v);
  return geprueft.success ? geprueft.data : null;
}

const clone = <T>(v: T): T => structuredClone(v);

/** Präfix der Kennung je Art; der Rest zählt hoch (gültige UUID-Form, Version 4). */
const PRAEFIX = { anfrage: 'a', triage: 'b', entscheidung: 'e', verlauf: 'f' } as const;

/** Verlaufseintrag ohne Kennung und Zeit (Omit je Variante der Union). */
type VerlaufDaten = VerlaufRow extends infer V
  ? V extends VerlaufRow
    ? Omit<V, 'id' | 'zeit'>
    : never
  : never;

export function createMemoryStore(options: MemoryStoreOptions = {}) {
  const { persistence } = options;
  const seed = options.seed ?? DEFAULT_SEED;
  const personen = options.personen ?? DEMO_PERSONEN;

  let loaded: unknown;
  try {
    loaded = persistence?.load();
  } catch {
    loaded = undefined; // defekter oder nicht lesbarer Speicher: mit dem Seed starten
  }
  const wiederhergestellt = alsMemoryState(loaded);
  let state: MemoryState = wiederhergestellt ?? clone(seed);
  // Der Arbeitsspeicher bleibt maßgeblich: Ein Speicherfehler (z. B. Kontingent voll) darf die
  // Anfrage nicht scheitern lassen. Gemeldet wird einmal, bis ein Speichern wieder gelingt.
  let saveFailing = false;
  const save = () => {
    try {
      persistence?.save(clone(state));
      saveFailing = false;
    } catch (error) {
      if (!saveFailing) console.warn('Demo-Zustand konnte nicht gespeichert werden:', error);
      saveFailing = true;
    }
  };

  const neueId = (art: keyof typeof PRAEFIX) => {
    const n = state.naechsteId[art]++;
    return `${PRAEFIX[art]}0000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
  };
  const finde = (id: string) => state.anfragen.find((a) => a.id === id);
  const neuesteTriage = (anfrageId: string) =>
    state.triagen.findLast((t) => t.anfrageId === anfrageId) ?? null;
  const entscheidungZu = (anfrageId: string) =>
    state.entscheidungen.find((e) => e.anfrageId === anfrageId) ?? null;
  /** Entschieden (oder nicht mehr offen): Danach gibt es weder Triage noch zweite Entscheidung. */
  const entschieden = (a: AnfrageRow) => entscheidungZu(a.id) !== null || !istOffen(a.status);
  const verlaufNeu = (daten: VerlaufDaten, zeit: Date) => {
    state.verlauf.push({ ...daten, id: neueId('verlauf'), zeit: zeit.toISOString() });
  };

  /** Triage einfügen (für Kanzlei und KI-Dienst); Prüfen und Schreiben in einem Schritt. */
  const triageEinfuegen = (a: AnfrageRow, ergebnis: TriageErgebnis, jetzt: Date): TriageRow => {
    if (entschieden(a)) throw new KonfliktError();
    const row: TriageRow = {
      ...clone(ergebnis),
      id: neueId('triage'),
      anfrageId: a.id,
      erstelltAm: jetzt.toISOString(),
    };
    state.triagen.push(row);
    verlaufNeu(
      {
        anfrageId: a.id,
        personId: null,
        art: 'triage',
        quellen: row.treffer.length,
        gueltig: row.gueltig,
      },
      jetzt,
    );
    save();
    return clone(row);
  };

  /** Schreibweg der KI: darf nur Triagen einfügen (wie die Rolle `ki_dienst` in Task 18). */
  const kiDienst: KiDienstFactory = (ctx: StoreContext) => ({
    async speichereTriage(anfrageId, ergebnis) {
      const a = finde(anfrageId);
      if (!a) throw new Error(`Anfrage ${anfrageId} nicht gefunden.`);
      return triageEinfuegen(a, ergebnis, ctx.now());
    },
  });

  // Jede Methode läuft ohne `await` bis zum Ende durch: Prüfen und Schreiben geschehen in einem
  // Schritt, auch wenn zwei Anfragen gleichzeitig kommen (z. B. zwei Entscheidungen).
  const forUser: StoreFactory = (user, _token, ctx) => {
    const kanzlei = can(user, 'anfrage:lesen:alle');
    const triageSichtbar = can(user, 'triage:lesen');
    const sichtbar = (a: AnfrageRow) =>
      kanzlei || (can(user, 'anfrage:lesen:eigene') && a.mandantId === user.id);
    const verboten = (was: string) => new Error(`Keine Berechtigung im Speicher: ${was}.`);

    const store: Store = {
      anfragen: {
        async list(f) {
          return clone(
            state.anfragen.filter((a) => {
              if (!sichtbar(a) || !((f.alle && kanzlei) || a.mandantId === f.mandantId))
                return false;
              if (f.status && a.status !== f.status) return false;
              if (!f.rechtsgebiet && !f.dringlichkeit) return true;
              // Wie RLS: Wer Triage und Entscheidungen nicht sehen darf, filtert auch nicht danach.
              const e = wirksameEinordnung(
                triageSichtbar ? neuesteTriage(a.id) : null,
                kanzlei ? entscheidungZu(a.id) : null,
              );
              return (
                (!f.rechtsgebiet || e.rechtsgebiet === f.rechtsgebiet) &&
                (!f.dringlichkeit || e.dringlichkeit === f.dringlichkeit)
              );
            }),
          );
        },
        async get(id) {
          const a = finde(id);
          return a && sichtbar(a) ? clone(a) : null;
        },
        async create(mandantId, input) {
          if (!can(user, 'anfrage:erstellen') || mandantId !== user.id) {
            throw verboten('Anfrage für eine andere Person anlegen');
          }
          const jetzt = ctx.now();
          const nummer = String(state.naechsteNummer++).padStart(4, '0');
          const row: AnfrageRow = {
            id: neueId('anfrage'),
            nummer: `A-${kalendertag(jetzt).slice(0, 4)}-${nummer}`,
            mandantId,
            betreff: input.betreff,
            text: input.text,
            unternehmen: input.unternehmen ?? null,
            status: 'neu',
            zugewiesenAn: null,
            geoeffnetVon: null,
            erstelltAm: jetzt.toISOString(),
          };
          state.anfragen.push(row);
          verlaufNeu({ anfrageId: row.id, personId: mandantId, art: 'eingegangen' }, jetzt);
          save();
          return clone(row);
        },
        async oeffnen(id, personId) {
          if (!kanzlei || personId !== user.id) throw verboten('Anfrage öffnen');
          const a = finde(id);
          if (!a) return null;
          let geaendert = false;
          if (a.status === 'neu') {
            a.status = 'in_pruefung';
            a.geoeffnetVon = personId;
            geaendert = true;
          }
          const schonGeoeffnet = state.verlauf.some(
            (v) => v.anfrageId === id && v.art === 'geoeffnet' && v.personId === personId,
          );
          if (a.status === 'in_pruefung' && !schonGeoeffnet) {
            verlaufNeu({ anfrageId: id, personId, art: 'geoeffnet' }, ctx.now());
            geaendert = true;
          }
          if (geaendert) save();
          return clone(a);
        },
      },
      triagen: {
        async current(anfrageId) {
          return triageSichtbar ? clone(neuesteTriage(anfrageId)) : null;
        },
        async save(anfrageId, ergebnis) {
          // Wie RLS in Task 18: nur die Kanzlei. Mandant:innen nie, auch nicht für die eigene
          // Anfrage; sonst könnten sie (in Supabase direkt über die Datenbank) eine Einschätzung
          // fälschen. Die Triage beim Anlegen schreibt der KI-Dienst.
          if (!can(user, 'triage:neu_starten')) throw verboten('Triage speichern');
          const a = finde(anfrageId);
          if (!a) throw new Error(`Anfrage ${anfrageId} nicht gefunden.`);
          return triageEinfuegen(a, ergebnis, ctx.now());
        },
      },
      entscheidungen: {
        async list(anfrageId) {
          return kanzlei
            ? clone(state.entscheidungen.filter((e) => e.anfrageId === anfrageId))
            : [];
        },
        async create(input) {
          const darf =
            can(user, 'entscheidung:treffen') &&
            input.entschiedenVon === user.id &&
            (input.aktion !== 'weiterleiten' || can(user, 'entscheidung:weiterleiten'));
          if (!darf) throw verboten(`Entscheidung „${input.aktion}“`);
          const a = finde(input.anfrageId);
          if (!a) throw new Error(`Anfrage ${input.anfrageId} nicht gefunden.`);
          if (entschieden(a)) throw new KonfliktError();
          const row: EntscheidungRow = {
            ...clone(input),
            id: neueId('entscheidung'),
            erstelltAm: ctx.now().toISOString(),
          };
          state.entscheidungen.push(row);
          a.status = STATUS_NACH_AKTION[row.aktion];
          if (row.aktion === 'weiterleiten') a.zugewiesenAn = row.an;
          verlaufNeu(
            {
              anfrageId: a.id,
              personId: row.entschiedenVon,
              art: 'entschieden',
              aktion: row.aktion,
              an: row.an,
            },
            new Date(row.erstelltAm),
          );
          save();
          return clone(row);
        },
        async listAll() {
          if (!kanzlei) return [];
          // ISO-Zeitstempel gleicher Form: Zeichenvergleich = zeitliche Reihenfolge (ohne Locale).
          return clone(state.entscheidungen).sort((x, y) =>
            x.erstelltAm < y.erstelltAm ? -1 : x.erstelltAm > y.erstelltAm ? 1 : 0,
          );
        },
      },
      verlauf: {
        async list(anfrageId) {
          return kanzlei ? clone(state.verlauf.filter((v) => v.anfrageId === anfrageId)) : [];
        },
      },
      personen: {
        async list() {
          return clone(kanzlei ? [...personen] : personen.filter((p) => p.id === user.id));
        },
        async get(id) {
          const p = personen.find((x) => x.id === id);
          return p && (kanzlei || p.id === user.id) ? clone(p) : null;
        },
      },
    };
    return store;
  };

  return {
    forUser,
    /** Schreibweg der KI für die Triage beim Anlegen (`AppDeps.kiDienst`). */
    kiDienst,
    /** War ein gültiger gespeicherter Zustand da (sonst: Seed)? */
    restored: wiederhergestellt !== null,
    /** Setzt den Zustand auf den Seed zurück und speichert. */
    reset() {
      state = clone(seed);
      save();
    },
    /** Speichert den aktuellen Zustand (z. B. nach einem Seed mit ausgesetzter Speicherung). */
    persist: save,
    state: () => state,
  };
}
