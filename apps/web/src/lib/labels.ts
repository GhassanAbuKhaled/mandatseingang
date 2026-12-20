import type { Role } from '@plattform/auth';
import type { components } from '@plattform/contract';
import { formatTag } from './format.ts';

type Schemas = components['schemas'];

/** Anzeige der Werte aus dem Vertrag (dort klein geschrieben). */
export const RECHTSGEBIET_LABEL: Readonly<Record<Schemas['Rechtsgebiet'], string>> = {
  energierecht: 'Energierecht',
  vergaberecht: 'Vergaberecht',
  arbeitsrecht: 'Arbeitsrecht',
  gesellschaftsrecht: 'Gesellschaftsrecht',
  datenschutzrecht: 'Datenschutzrecht',
  sonstiges: 'Sonstiges',
};

export const DRINGLICHKEIT_LABEL: Readonly<Record<Schemas['Dringlichkeit'], string>> = {
  hoch: 'Hoch',
  mittel: 'Mittel',
  niedrig: 'Niedrig',
};

export const STATUS_LABEL: Readonly<Record<Schemas['Status'], string>> = {
  neu: 'Neu',
  in_pruefung: 'In Prüfung',
  angenommen: 'Angenommen',
  abgelehnt: 'Abgelehnt',
  weitergeleitet: 'Weitergeleitet',
};

/** Art einer Quelle; Leitfäden und Musterfälle der Musterkanzlei sind erfunden. */
export const ART_LABEL: Readonly<Record<Schemas['Treffer']['art'], string>> = {
  gesetz: 'Gesetz',
  leitfaden: 'Leitfaden (fiktiv)',
  musterfall: 'Musterfall (fiktiv)',
};

export const METHODE_LABEL: Readonly<Record<string, string>> = {
  bm25: 'Stichwortsuche (BM25)',
  vektor: 'Vektorsuche',
  hybrid: 'Hybridsuche',
};

/** Rollen im Rollenwechsel, wie die Demo-Personen (Mara Mandantin, Paula Partnerin). */
export const ROLLEN_LABEL: Readonly<Record<Role, string>> = {
  mandant: 'Mandantin',
  sachbearbeitung: 'Sachbearbeitung',
  partner: 'Partnerin',
};

/** Ergebnis einer Entscheidung, wie im Entwurf (Bildschirm 2). */
export function entscheidungLabel(e: Schemas['Entscheidung']): string {
  switch (e.aktion) {
    case 'annehmen':
      return 'Angenommen';
    case 'korrigieren':
      return 'Korrigiert und angenommen';
    case 'ablehnen':
      return 'Abgelehnt';
    case 'weiterleiten':
      return `Weitergeleitet an ${e.an?.name ?? 'eine Person der Kanzlei'}`;
  }
}

/** Woher der KI-Vorschlag kommt, z. B. „Aufgezeichnete KI-Antwort · Claude · 20.12.2026“. */
export function herkunftLabel(
  t: Pick<Schemas['Triage'], 'herkunft' | 'modell' | 'aufgezeichnetAm'>,
): string {
  switch (t.herkunft) {
    case 'regelbasiert':
      return 'Testmodus (regelbasiert)';
    case 'live':
      return `Live-KI · ${t.modell}`;
    case 'aufgezeichnet': {
      const anbieter = /^claude/i.test(t.modell) ? 'Claude' : t.modell;
      return [
        'Aufgezeichnete KI-Antwort',
        anbieter,
        t.aufgezeichnetAm && formatTag(t.aufgezeichnetAm),
      ]
        .filter(Boolean)
        .join(' · ');
    }
  }
}

/** Kurzer Name für Tabellen: „Sven Sachbearbeiter“ → „Sven S.“; ein einzelnes Wort bleibt. */
export function kurzName(name: string): string {
  const teile = name.trim().split(/\s+/);
  const [vorname, ...rest] = teile;
  const nachname = rest.at(-1);
  return nachname ? `${vorname} ${nachname[0]!.toUpperCase()}.` : (vorname ?? name);
}
