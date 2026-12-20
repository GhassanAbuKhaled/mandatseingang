import { globSync } from 'node:fs';
import { join } from 'node:path';
import { createContractValidator, spec } from '@plattform/contract';
import type { TestProject } from 'vitest/node';
import { clearRecorded, ENFORCE, readRecorded, uncovered } from './coverage.ts';
import { isFullRun } from './full-run.ts';

/** Sind in diesem Lauf alle API-Testdateien gelaufen? (Web-Tests zählen nicht mit.) */
function isFullApiRun(project: TestProject): boolean {
  const { testNamePattern, changed, shard } = project.vitest.config;
  const apiDir = join(import.meta.dirname, '..');
  const onDisk = globSync('**/*.test.{ts,tsx}', {
    cwd: apiDir,
    exclude: (name) => name === 'node_modules',
  })
    .filter((f) => !f.endsWith('.int.test.ts'))
    .map((f) => join(apiDir, f));
  const ran = project.vitest.state.getFiles().map((f) => f.filepath);
  return isFullRun({ filtered: Boolean(testNamePattern || changed || shard), onDisk, ran });
}

/**
 * Bis Task 17: Operationen, deren Routen und API-Tests erst dort entstehen. Task 17 löscht diese
 * Liste und damit die Ausnahme.
 */
const BIS_TASK_17 = [
  'listAnfragen',
  'createAnfrage',
  'getAnfrage',
  'openAnfrage',
  'startTriage',
  'createEntscheidung',
  'listPersonen',
  'exportTraining',
];

// Läuft einmal vor und nach allen Testdateien, egal in welcher Reihenfolge oder in welchem Worker
// sie laufen. Bei einem vollen Lauf muss die Coverage-Testdatei mitgelaufen sein (sonst würde die
// Prüfung still entfallen); bei Einzeldateien oder Filtern wird nicht geprüft.
export default function setup(project: TestProject) {
  clearRecorded();
  return () => {
    const recorded = readRecorded();
    clearRecorded();
    if (!recorded.includes(ENFORCE)) {
      if (isFullApiRun(project)) {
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
    ).filter((id) => !BIS_TASK_17.includes(id));
    if (missing.length > 0) {
      throw new Error(
        `Vertrags-Abdeckung unvollständig: keine Antwort wurde per expectContract geprüft für: ${missing.join(', ')}`,
      );
    }
  };
}
