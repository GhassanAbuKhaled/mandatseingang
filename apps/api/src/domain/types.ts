import type { Role } from '@plattform/auth';
import type { components } from '@plattform/contract';
import type { TriageErgebnis } from './triage.ts';

// Die Werte kommen aus dem Vertrag (packages/contract/openapi.yaml); ein Test prüft Listen und
// Reihenfolge gegen ihn.
type Schemas = components['schemas'];

export type Rechtsgebiet = Schemas['Rechtsgebiet'];
export type Dringlichkeit = Schemas['Dringlichkeit'];
export type Status = Schemas['Status'];
export type Aktion = Schemas['Aktion'];

/** Reihenfolge wie im Vertrag; im Testmodus entscheidet sie bei Gleichstand. */
export const RECHTSGEBIETE = [
  'energierecht',
  'vergaberecht',
  'arbeitsrecht',
  'gesellschaftsrecht',
  'datenschutzrecht',
  'sonstiges',
] as const satisfies readonly Rechtsgebiet[];

export const DRINGLICHKEITEN = [
  'hoch',
  'mittel',
  'niedrig',
] as const satisfies readonly Dringlichkeit[];

export const STATUS_WERTE = [
  'neu',
  'in_pruefung',
  'angenommen',
  'abgelehnt',
  'weitergeleitet',
] as const satisfies readonly Status[];

export const AKTIONEN = [
  'annehmen',
  'korrigieren',
  'ablehnen',
  'weiterleiten',
] as const satisfies readonly Aktion[];

export const RECHTSGEBIET_LABEL: Record<Rechtsgebiet, string> = {
  energierecht: 'Energierecht',
  vergaberecht: 'Vergaberecht',
  arbeitsrecht: 'Arbeitsrecht',
  gesellschaftsrecht: 'Gesellschaftsrecht',
  datenschutzrecht: 'Datenschutzrecht',
  sonstiges: 'Sonstiges',
};

export const DRINGLICHKEIT_LABEL: Record<Dringlichkeit, string> = {
  hoch: 'Hoch',
  mittel: 'Mittel',
  niedrig: 'Niedrig',
};

export const STATUS_LABEL: Record<Status, string> = {
  neu: 'Neu',
  in_pruefung: 'In Prüfung',
  angenommen: 'Angenommen',
  abgelehnt: 'Abgelehnt',
  weitergeleitet: 'Weitergeleitet',
};

export const AKTION_LABEL: Record<Aktion, string> = {
  annehmen: 'Annehmen',
  korrigieren: 'Korrigieren',
  ablehnen: 'Ablehnen',
  weiterleiten: 'Weiterleiten',
};

// Zeilen der Speicher (Memory-Store, Supabase in Task 18). Zeitpunkte als ISO-Zeichenkette (UTC).

export interface AnfrageRow {
  id: string;
  /** `A-<Jahr des Eingangs>-<4 Ziffern>`, fortlaufend über alle Anfragen. */
  nummer: string;
  mandantId: string;
  betreff: string;
  text: string;
  unternehmen: string | null;
  status: Status;
  /** Ziel einer Weiterleitung. */
  zugewiesenAn: string | null;
  /** Wer die Anfrage in der Kanzlei zuerst geöffnet hat. */
  geoeffnetVon: string | null;
  erstelltAm: string;
}

export type TriageRow = { id: string; anfrageId: string; erstelltAm: string } & TriageErgebnis;

/** Rechtsgebiet und Dringlichkeit; `null` = nicht festgelegt. */
export interface Einordnung {
  rechtsgebiet: Rechtsgebiet | null;
  dringlichkeit: Dringlichkeit | null;
}

export interface EntscheidungRow extends Einordnung {
  id: string;
  anfrageId: string;
  aktion: Aktion;
  begruendung: string | null;
  /** Ziel bei `weiterleiten`. */
  an: string | null;
  entschiedenVon: string;
  /** Einordnung des KI-Vorschlags zum Zeitpunkt der Entscheidung. */
  vorher: Einordnung;
  erstelltAm: string;
}

export interface PersonRow {
  id: string;
  name: string;
  rolle: Role;
  unternehmen: string | null;
}

export type VerlaufArt = Schemas['VerlaufEintrag']['art'];

/** Verlauf einer Anfrage als Daten; den Text bildet `verlaufText` (mapper.ts). */
export type VerlaufRow = {
  id: string;
  anfrageId: string;
  zeit: string;
  personId: string | null;
} & (
  | { art: 'eingegangen' }
  | { art: 'triage'; quellen: number; gueltig: boolean }
  | { art: 'geoeffnet' }
  | { art: 'entschieden'; aktion: Aktion; an: string | null }
);
