import type { components } from '@plattform/contract';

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
