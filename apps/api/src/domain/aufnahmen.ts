import type { Recordings } from '@plattform/ai';
import daten from './aufnahmen.json';

/**
 * Aufgezeichnete KI-Antworten zu den Beispielanfragen (Schlüssel: `requestKey` des Prompts).
 * Leer, bis sie aufgenommen werden; ohne Treffer antwortet der Testmodus.
 */
export const AUFNAHMEN: Recordings = daten as Recordings;
