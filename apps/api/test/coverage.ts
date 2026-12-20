import { appendFileSync, mkdirSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** Marker: Die Coverage-Datei wurde von der ganzen Suite beschrieben, nicht von einer Einzeldatei. */
export const ENFORCE = '__enforce__';

export const COVERAGE_FILE = join(
  import.meta.dirname,
  '../../../node_modules/.cache/contract-coverage.txt',
);

export function record(entry: string): void {
  // Die Integrationstests prüfen ihre Antworten auch per expectContract, zählen aber nicht mit:
  // Sonst könnte ein paralleler Integrationslauf fehlende Unit-Tests verdecken.
  if (process.env.CONTRACT_COVERAGE === 'off') return;
  mkdirSync(dirname(COVERAGE_FILE), { recursive: true });
  appendFileSync(COVERAGE_FILE, `${entry}\n`);
}

export function readRecorded(): string[] {
  return existsSync(COVERAGE_FILE)
    ? readFileSync(COVERAGE_FILE, 'utf8').split('\n').filter(Boolean)
    : [];
}

export function clearRecorded(): void {
  rmSync(COVERAGE_FILE, { force: true });
}

export function uncovered(all: readonly string[], recorded: readonly string[]): string[] {
  return all.filter((id) => !recorded.includes(id));
}
