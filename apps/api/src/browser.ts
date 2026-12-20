// Gemeinsame Fachregeln für die Web-App (Paket-Export `api/browser`), auch ohne Demo-Modus:
// dieselbe Zitat-Regel wie die Prüfung, dieselben Entscheidungsregeln und Meldungen wie die Routen,
// der Stichtag der Demo. Nur Domänendateien, keine App, keine Speicher, kein Node-Code (ein Test
// prüft das).
export { sanitizeForPrompt } from './domain/prompt.ts';
export {
  MIN_ZITAT,
  normalize,
  vergleichstext,
  zaehlePruefungen,
  zitatPosition,
} from './domain/pruefung.ts';
export {
  BEREITS_ENTSCHIEDEN,
  pruefeEntscheidung,
  REGEL_ABLEHNEN,
  REGEL_KORRIGIEREN,
  REGEL_WEITERLEITEN,
} from './domain/regeln.ts';
export { DEMO_STICHTAG, kalendertag, tageZwischen } from './domain/stichtag.ts';
export { MIT_EINORDNUNG } from './domain/training.ts';
// Bewusst nicht hier: Aufnahmen und Beispiele. Die braucht nur die Demo (apps/web/src/lib/
// demo-backend.ts, per dynamischem Import); ohne Demo-Modus gehören sie nicht ins Bundle.
