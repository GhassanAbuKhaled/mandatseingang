// Speicherzeilen → Antworten des Vertrags. Die Ansicht der Mandant:in enthält nie Triage,
// Entscheidungen, Einordnung, Verlauf oder Personen der Kanzlei.
import type { Hit } from '@plattform/ai';
import type { components } from '@plattform/contract';
import { wirksameEinordnung } from './regeln.ts';
import type { TriageAntwort } from './triage-schema.ts';
import type {
  Aktion,
  AnfrageRow,
  Einordnung,
  EntscheidungRow,
  PersonRow,
  TriageRow,
  VerlaufRow,
} from './types.ts';

type Schemas = components['schemas'];
export type AnfrageKurz = Schemas['AnfrageKurz'];
export type AnfrageDetail = Schemas['AnfrageDetail'];
export type Triage = Schemas['Triage'];
export type Treffer = Schemas['Treffer'];
export type Frist = Schemas['Frist'];
export type Entscheidung = Schemas['Entscheidung'];
export type VerlaufEintrag = Schemas['VerlaufEintrag'];
export type Person = Schemas['Person'];

export type Sicht = 'mandant' | 'kanzlei';

/** Personen nach id. */
export type PersonenIndex = ReadonlyMap<string, PersonRow>;

export const personenIndex = (personen: readonly PersonRow[]): PersonenIndex =>
  new Map(personen.map((p) => [p.id, p]));

/** Person für die Antwort; eine unbekannte id (sollte es nicht geben) bleibt erkennbar. */
function person(id: string, personen: PersonenIndex): Person {
  const p = personen.get(id);
  return p
    ? { id: p.id, name: p.name, rolle: p.rolle }
    : { id, name: 'Unbekannt', rolle: 'mandant' };
}

const optionalPerson = (id: string | null, personen: PersonenIndex) =>
  id === null ? {} : { person: person(id, personen) };

const AUSZUG_MAX = 300;

/** Auszug für die Quellenliste: Leerraum zusammengefasst, höchstens 300 Zeichen, am Wortende gekürzt. */
export function auszug(text: string): string {
  const flach = text.replace(/\s+/g, ' ').trim();
  if (flach.length <= AUSZUG_MAX) return flach;
  const schnitt = flach.slice(0, AUSZUG_MAX - 1);
  const wortende = schnitt.lastIndexOf(' ');
  return `${(wortende > AUSZUG_MAX / 2 ? schnitt.slice(0, wortende) : schnitt).trimEnd()}…`;
}

const ARTEN: readonly Treffer['art'][] = ['gesetz', 'leitfaden', 'musterfall'];

export function toTreffer(hit: Hit): Treffer {
  const p = hit.passage;
  if (!ARTEN.includes(p.art as Treffer['art'])) {
    throw new Error(`Unbekannte Art der Quelle „${p.art}“ in ${p.id}.`);
  }
  return {
    passageId: p.id,
    titel: p.titel,
    art: p.art as Treffer['art'],
    dokument: p.dokument,
    ...(p.abschnitt && { abschnitt: p.abschnitt }),
    auszug: auszug(p.text),
    ...(p.quelleUrl && { quelleUrl: p.quelleUrl }),
    rang: hit.rank,
    methode: hit.method,
    gefundeneBegriffe: hit.matchedTerms,
    raenge: hit.ranks,
  };
}

/** Frist der KI-Antwort; `null` bei `datum`/`quelleId` wird zum fehlenden Feld (Vertrag: optional). */
export function toFrist(f: TriageAntwort['fristen'][number]): Frist {
  return {
    beschreibung: f.beschreibung,
    kurz: f.kurz,
    ...(f.datum !== null && { datum: f.datum }),
    zitat: f.zitat,
    ...(f.quelleId !== null && { quelleId: f.quelleId }),
  };
}

export function toTriage(row: TriageRow): Triage {
  const basis = {
    id: row.id,
    treffer: row.treffer.map(toTreffer),
    pruefungen: row.pruefungen,
    versuche: row.versuche,
    erstelltAm: row.erstelltAm,
  };
  if (row.gueltig) {
    const a = row.antwort;
    return {
      ...basis,
      gueltig: true,
      fehler: [],
      rechtsgebiet: a.rechtsgebiet,
      dringlichkeit: a.dringlichkeit,
      dringlichkeitGrund: a.dringlichkeitGrund,
      zusammenfassung: a.zusammenfassung,
      fristen: a.fristen.map(toFrist),
      offeneFragen: a.offeneFragen,
      quellen: a.quellen,
      modell: row.modell,
      herkunft: row.herkunft,
      ...(row.aufgezeichnetAm !== undefined && { aufgezeichnetAm: row.aufgezeichnetAm }),
    };
  }
  return {
    ...basis,
    gueltig: false,
    fehler: row.fehler,
    fristen: [],
    offeneFragen: [],
    quellen: [],
    // Antwortete der Anbieter nie, kennt das Ergebnis Modell und Herkunft nicht (die Route
    // ergänzt sie aus dem Anbieter); hier nur die Rückfallwerte für den Vertrag.
    modell: row.modell ?? 'unbekannt',
    herkunft: row.herkunft ?? 'live',
  };
}

/** `null` → Feld fehlt. */
const einordnungFelder = (e: Einordnung) => ({
  ...(e.rechtsgebiet !== null && { rechtsgebiet: e.rechtsgebiet }),
  ...(e.dringlichkeit !== null && { dringlichkeit: e.dringlichkeit }),
});

export function toEntscheidung(row: EntscheidungRow, personen: PersonenIndex): Entscheidung {
  return {
    id: row.id,
    aktion: row.aktion,
    ...einordnungFelder(row),
    ...(row.begruendung !== null && { begruendung: row.begruendung }),
    ...(row.an !== null && { an: person(row.an, personen) }),
    entschiedenVon: person(row.entschiedenVon, personen),
    vorher: einordnungFelder(row.vorher),
    erstelltAm: row.erstelltAm,
  };
}

const ENTSCHIEDEN_TEXT: Record<Exclude<Aktion, 'weiterleiten'>, string> = {
  annehmen: 'Angenommen',
  korrigieren: 'Korrigiert und angenommen',
  ablehnen: 'Abgelehnt',
};

/** Text eines Verlaufseintrags, wie im Entwurf (Bildschirm 2). */
export function verlaufText(row: VerlaufRow, personen: PersonenIndex): string {
  switch (row.art) {
    case 'eingegangen':
      return 'Anfrage eingegangen';
    case 'triage': {
      const quellen =
        row.quellen === 0
          ? 'keine Quellen gefunden'
          : `${row.quellen} ${row.quellen === 1 ? 'Quelle' : 'Quellen'} gefunden`;
      const pruefung = row.gueltig ? 'alle Prüfungen bestanden' : 'KI-Vorschlag nicht verwendbar';
      return `KI-Triage erstellt · ${quellen}, ${pruefung}`;
    }
    case 'geoeffnet':
      return 'Geöffnet';
    case 'entschieden':
      return row.aktion === 'weiterleiten'
        ? `Weitergeleitet an ${row.an ? person(row.an, personen).name : 'Unbekannt'}`
        : ENTSCHIEDEN_TEXT[row.aktion];
  }
}

export function toVerlaufEintrag(row: VerlaufRow, personen: PersonenIndex): VerlaufEintrag {
  return {
    zeit: row.zeit,
    art: row.art,
    text: verlaufText(row, personen),
    ...optionalPerson(row.personId, personen),
  };
}

/** Zustand des KI-Vorschlags für die Eingangsliste. */
const kiStatus = (triage: TriageRow | null): NonNullable<AnfrageKurz['kiStatus']> =>
  triage === null ? 'fehlt' : triage.gueltig ? 'gueltig' : 'ungueltig';

/** Felder, die beide Ansichten zeigen. */
function gemeinsam(row: AnfrageRow) {
  return {
    id: row.id,
    nummer: row.nummer,
    betreff: row.betreff,
    status: row.status,
    erstelltAm: row.erstelltAm,
    ...(row.unternehmen !== null && { unternehmen: row.unternehmen }),
  };
}

/** Personen der Kanzlei an der Anfrage (nur Kanzlei-Ansicht). */
const kanzleiPersonen = (row: AnfrageRow, personen: PersonenIndex) => ({
  ...(row.geoeffnetVon !== null && { geoeffnetVon: person(row.geoeffnetVon, personen) }),
  ...(row.zugewiesenAn !== null && { zugewiesenAn: person(row.zugewiesenAn, personen) }),
});

/**
 * Zeile der Eingangsliste. Mandant:in: nur id, nummer, betreff, status, erstelltAm, unternehmen.
 * Kanzlei: zusätzlich Mandant:in, wirksame Einordnung (Entscheidung, sonst gültiger KI-Vorschlag),
 * KI-Status, Fristen des gültigen Vorschlags, geöffnet von / zugewiesen an.
 */
export function toAnfrageKurz(
  row: AnfrageRow,
  triage: TriageRow | null,
  entscheidung: EntscheidungRow | null,
  personen: PersonenIndex,
  sicht: Sicht,
): AnfrageKurz {
  if (sicht === 'mandant') return gemeinsam(row);
  return {
    ...gemeinsam(row),
    mandant: person(row.mandantId, personen),
    ...einordnungFelder(wirksameEinordnung(triage, entscheidung)),
    kiStatus: kiStatus(triage),
    fristen: triage?.gueltig ? triage.antwort.fristen.map(toFrist) : [],
    ...kanzleiPersonen(row, personen),
  };
}

/** Detail einer Anfrage. Mandant:in: ohne Triage, Entscheidungen, Verlauf und Kanzlei-Personen. */
export function toAnfrageDetail(
  row: AnfrageRow,
  triage: TriageRow | null,
  entscheidungen: readonly EntscheidungRow[],
  verlauf: readonly VerlaufRow[],
  personen: PersonenIndex,
  sicht: Sicht,
): AnfrageDetail {
  const basis = { ...gemeinsam(row), text: row.text, mandant: person(row.mandantId, personen) };
  if (sicht === 'mandant') return basis;
  return {
    ...basis,
    ...kanzleiPersonen(row, personen),
    ...(triage && { triage: toTriage(triage) }),
    entscheidungen: entscheidungen.map((e) => toEntscheidung(e, personen)),
    verlauf: verlauf.map((v) => toVerlaufEintrag(v, personen)),
  };
}
