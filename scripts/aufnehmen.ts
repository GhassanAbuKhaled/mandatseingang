// Nimmt die Antworten von Claude auf die sieben Beispielanfragen auf und führt sie in
// apps/api/src/domain/aufnahmen.json zusammen (Demo und Seed spielen sie ab). Das kostet echtes
// Geld: etwa 7 bis 14 Anfragen. Der Schlüssel kommt nur aus der Umgebung (.env.local), wird nicht
// geschrieben und nicht ausgegeben.
// Aufruf: npm run aufnehmen
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Bm25Retriever, type Recordings } from '@plattform/ai';
import { ClaudeProvider } from '@plattform/ai/server';
import { loadPassages } from '@plattform/ai/node';
import { DEMO_STICHTAG } from '../apps/api/src/domain/stichtag.ts';
import { nimmAuf, schreibeAufnahmen, zaehleVerbrauch } from './lib/aufnehmen.ts';

const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
if (!apiKey) {
  console.error(
    '✗ ANTHROPIC_API_KEY fehlt. Tragen Sie den Schlüssel in .env.local ein (nur dort, nie einchecken) und starten Sie `npm run aufnehmen` erneut.',
  );
  process.exit(1);
}

const root = resolve(import.meta.dirname, '..');
const datei = resolve(root, 'apps/api/src/domain/aufnahmen.json');
const bestehend = JSON.parse(readFileSync(datei, 'utf8')) as Recordings;
// `loadPassages` filtert mit `istPassagenDatei` (QUELLEN.md bleibt außen vor).
const retriever = new Bm25Retriever(await loadPassages(resolve(root, 'wissen')));

const zaehler = zaehleVerbrauch();
const ai = new ClaudeProvider({ apiKey, fetch: zaehler.fetch });

console.log(`Nehme die Beispiele mit Claude auf (Stichtag ${DEMO_STICHTAG.toISOString()}) …`);
const ergebnis = await nimmAuf({ ai, retriever, heute: DEMO_STICHTAG, bestehend });

for (const p of ergebnis.proBeispiel) {
  console.log(
    p.gueltig
      ? `✓ ${p.schluessel}: ${p.rechtsgebiet}, ${p.dringlichkeit}, Versuche ${p.versuche}, gültig`
      : `✗ ${p.schluessel}: Versuche ${p.versuche}, ungültig – ${p.fehler?.join('; ')}`,
  );
}
const v = zaehler.summe();
console.log(
  `Verbrauch laut API: ${v.anfragen} Anfragen, ${v.eingabe} Eingabe-Tokens, ${v.ausgabe} Ausgabe-Tokens.`,
);

// Auch bei Teilerfolg schreiben: gültige Beispiele bleiben erhalten, bestehende Einträge auch.
schreibeAufnahmen(datei, ergebnis.aufnahmen);
console.log(`Geschrieben: ${datei}`);
if (ergebnis.fehlgeschlagen > 0) {
  console.error(`✗ ${ergebnis.fehlgeschlagen} Beispiel(e) scheiterten in beiden Versuchen.`);
  process.exit(1);
}
