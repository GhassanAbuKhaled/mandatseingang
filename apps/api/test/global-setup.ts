import { globSync } from 'node:fs';
import { join } from 'node:path';
import { createContractValidator, spec } from '@plattform/contract';
import type { TestProject } from 'vitest/node';
import { clearRecorded, ENFORCE, readRecorded, uncovered } from './coverage.ts';

/**
 * Voller Lauf der Apps-Tests: Es sind genauso viele Testdateien gelaufen, wie es unter apps/ gibt.
 * (Vitest gibt die Dateifilter der Kommandozeile an Global-Setups nicht weiter.) Bei einem Lauf mit
 * Dateifilter oder Namensmuster gilt das nicht.
 */
function isFullRun(project: TestProject): boolean {
  const { testNamePattern, changed, shard } = project.vitest.config;
  if (testNamePattern || changed || shard) return false;
  const root = join(import.meta.dirname, '../../..');
  const all = globSync('apps/*/**/*.test.{ts,tsx}', {
    cwd: root,
    exclude: (name) => name === 'node_modules',
  }).filter((f) => !f.endsWith('.int.test.ts'));
  const ran = project.vitest.state
    .getFiles()
    .filter((f) => f.filepath.startsWith(join(root, 'apps') + '/'));
  return all.length > 0 && ran.length >= all.length;
}

// Läuft einmal vor und nach allen Testdateien, egal in welcher Reihenfolge oder in welchem Worker
// sie laufen. Bei einem vollen Lauf muss die Coverage-Testdatei mitgelaufen sein (sonst würde die
// Prüfung still entfallen); bei Einzeldateien oder Filtern wird nicht geprüft.
export default function setup(project: TestProject) {
  clearRecorded();
  return () => {
    const recorded = readRecorded();
    clearRecorded();
    if (!recorded.includes(ENFORCE)) {
      if (isFullRun(project)) {
        throw new Error(
          'Vertrags-Abdeckung nicht geprüft: apps/api/test/contract-coverage.test.ts ist in einem vollen Lauf nicht mitgelaufen. ' +
            'Ohne diese Datei bleibt unbemerkt, wenn eine Operation des Vertrags keinen Test hat.',
        );
      }
      return;
    }
    const missing = uncovered(
      createContractValidator(spec).operations.map((o) => o.operationId),
      recorded,
    );
    if (missing.length > 0) {
      throw new Error(
        `Vertrags-Abdeckung unvollständig: keine Antwort wurde per expectContract geprüft für: ${missing.join(', ')}`,
      );
    }
  };
}
