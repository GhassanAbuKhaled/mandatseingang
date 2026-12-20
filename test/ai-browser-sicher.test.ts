import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const EINSTIEG = resolve(import.meta.dirname, '../packages/ai/src/index.ts');

/** Alle Importziele einer Datei (statisch, `export … from`, dynamisch), ohne Kommentare. */
function importe(datei: string): string[] {
  const code = readFileSync(datei, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const ziele = new Set<string>();
  for (const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g)) {
    ziele.add(m[1]!);
  }
  return [...ziele];
}

/** Sammelt alle Dateien und fremden Module, die der Einstieg (transitiv) lädt. */
function importGraph(einstieg: string) {
  const dateien = new Set<string>();
  const module = new Set<string>();
  const offen = [einstieg];
  while (offen.length > 0) {
    const datei = offen.pop()!;
    if (dateien.has(datei)) continue;
    dateien.add(datei);
    for (const ziel of importe(datei)) {
      if (ziel.startsWith('.')) offen.push(resolve(dirname(datei), ziel));
      else module.add(ziel);
    }
  }
  return { dateien, module };
}

describe('@plattform/ai: Haupteinstieg ist browser-sicher', () => {
  const { dateien, module } = importGraph(EINSTIEG);

  it('lädt den ganzen Baum (mehr als nur den Einstieg)', () => {
    expect(dateien.size).toBeGreaterThan(5);
  });

  it('importiert weder node:-Module noch Node-Bibliotheken', () => {
    const node = [...module].filter(
      (m) => m.startsWith('node:') || builtinModules.includes(m.split('/')[0]!),
    );
    expect(node).toEqual([]);
  });

  it('importiert das Anthropic-SDK nicht', () => {
    expect([...module].filter((m) => m.startsWith('@anthropic-ai/'))).toEqual([]);
  });

  it('erreicht weder server.ts noch node.ts noch die Netzwerk-Anbieter', () => {
    const verboten = [...dateien].filter((d) =>
      /\/(server|node)\.ts$|\/providers\/(claude|openai-compatible)\.ts$/.test(d),
    );
    expect(verboten).toEqual([]);
  });
});
