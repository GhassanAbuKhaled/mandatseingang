import { tokenize } from '@plattform/ai';

/**
 * Die Suche meldet ihre Treffer-Begriffe in normalisierter Form („berucksichtigt“, „informatio“).
 * Für „Warum gefunden“ wird jeder Begriff dem ersten Wort im Text zugeordnet, das die Suche zu
 * genau diesem Begriff macht („berücksichtigt“, „Information“); ohne passendes Wort bleibt er.
 */
export function begriffeImText(begriffe: readonly string[], text: string): string[] {
  const woerter = new Map<string, string>();
  for (const m of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    for (const begriff of tokenize(m[0])) if (!woerter.has(begriff)) woerter.set(begriff, m[0]);
  }
  return begriffe.map((b) => woerter.get(b) ?? b);
}
