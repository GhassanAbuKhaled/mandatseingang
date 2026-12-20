import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

/** Alle Importziele einer Datei (statisch, `export … from`, dynamisch), ohne Kommentare. */
function importe(datei: string): string[] {
  const code = readFileSync(datei, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const ziele = new Set<string>();
  for (const m of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g)) {
    ziele.add(m[1]!);
  }
  return [...ziele];
}

/** Einstieg eines eigenen Pakets (`@plattform/auth` → packages/auth/src/index.ts), sonst `undefined`. */
function eigenesPaket(ziel: string): string | undefined {
  const m = /^@plattform\/([a-z-]+)$/.exec(ziel);
  return m ? resolve(root, 'packages', m[1]!, 'src/index.ts') : undefined;
}

/**
 * Sammelt alle Dateien und fremden Module, die der Einstieg (transitiv) lädt. Relative Importe
 * werden verfolgt; mit `eigenePakete` auch die Haupteinstiege von `@plattform/*`.
 */
export function importGraph(einstieg: string, { eigenePakete = false } = {}) {
  const dateien = new Set<string>();
  const module = new Set<string>();
  const offen = [einstieg];
  while (offen.length > 0) {
    const datei = offen.pop()!;
    if (dateien.has(datei)) continue;
    dateien.add(datei);
    for (const ziel of importe(datei)) {
      const paket = eigenePakete ? eigenesPaket(ziel) : undefined;
      if (ziel.startsWith('.')) offen.push(resolve(dirname(datei), ziel));
      else if (paket) offen.push(paket);
      else module.add(ziel);
    }
  }
  return { dateien, module };
}

/** Node-eigene Module (`node:fs`, `fs`, `path/posix` …) aus einer Liste von Modulnamen. */
export const nodeModule = (module: Iterable<string>) =>
  [...module].filter((m) => m.startsWith('node:') || builtinModules.includes(m.split('/')[0]!));
