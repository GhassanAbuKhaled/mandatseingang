import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { EvalCase } from '../eval/evaluate.ts';
import { istPassagenDatei, parsePassage } from '../retrieval/passage.ts';
import type { Passage } from '../retrieval/types.ts';

/**
 * Liest alle Passagen eines Ordners (`*.md`, nach Dateiname sortiert; Dokumentation wie
 * `QUELLEN.md` bleibt außen vor, siehe `istPassagenDatei`). IDs müssen eindeutig sein.
 */
export async function loadPassages(dir: string): Promise<Passage[]> {
  const names = (await readdir(dir)).filter(istPassagenDatei).sort();
  const passages = await Promise.all(
    names.map(async (n) => parsePassage(n, await readFile(join(dir, n), 'utf8'))),
  );
  const fundort = new Map<string, string>();
  passages.forEach((p, i) => {
    const erste = fundort.get(p.id);
    if (erste) throw new Error(`Doppelte Passage-ID „${p.id}“ in ${erste} und ${names[i]}.`);
    fundort.set(p.id, names[i]!);
  });
  return passages;
}

export async function loadEvalCases(file: string): Promise<EvalCase[]> {
  const data: unknown = JSON.parse(await readFile(file, 'utf8'));
  if (!Array.isArray(data)) throw new Error(`${file}: Erwartet wird eine Liste von Anfragen.`);
  return data.map((c: unknown, i) => {
    const o = c as Partial<EvalCase> | null;
    if (
      !o ||
      typeof o.id !== 'string' ||
      typeof o.anfrage !== 'string' ||
      !Array.isArray(o.erwartet) ||
      !o.erwartet.every((e) => typeof e === 'string')
    )
      throw new Error(`${file}: Anfrage ${i + 1} braucht "id", "anfrage" und "erwartet" (Liste).`);
    return o as EvalCase;
  });
}
