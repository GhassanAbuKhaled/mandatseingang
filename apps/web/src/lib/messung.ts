import type { Messung } from '@plattform/ai';
import daten from '../../../../docs/messung-suche.json';

/**
 * Ergebnis von `npm run eval:suche --schreiben docs/messung-suche.md`: nur gemessene Verfahren,
 * keine geschätzten Werte. Messung und Über-Seite zeigen beide diese Zahlen.
 */
export const MESSUNG = daten as Messung;

/** Alle Suchverfahren, die die Messung kennt (in dieser Reihenfolge). */
const VERFAHREN = ['bm25', 'vektor', 'hybrid'] as const;

/** Verfahren ohne Messwert (noch nicht gebaut oder nicht gemessen). */
export function offeneVerfahren(messung: Messung = MESSUNG): string[] {
  const gemessen = new Set(messung.ergebnisse.map((e) => e.methode));
  return VERFAHREN.filter((v) => !gemessen.has(v));
}

/** „Vektor- und Hybridsuche folgen“ usw. aus den offenen Verfahren; `null`, wenn keins fehlt. */
export function folgenSatz(offen: readonly string[]): string | null {
  const vektor = offen.includes('vektor');
  const hybrid = offen.includes('hybrid');
  if (vektor && hybrid) return 'Vektor- und Hybridsuche folgen';
  if (vektor) return 'Vektorsuche folgt';
  if (hybrid) return 'Hybridsuche folgt';
  return null;
}
