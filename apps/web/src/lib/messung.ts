import type { Messung } from '@plattform/ai';
import daten from '../../../../docs/messung-suche.json';

/**
 * Ergebnis von `npm run eval:suche --schreiben docs/messung-suche.md`: nur gemessene Verfahren,
 * keine geschätzten Werte. Messung und Über-Seite zeigen beide diese Zahlen.
 */
export const MESSUNG = daten as Messung;
