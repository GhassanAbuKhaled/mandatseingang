import { afterAll, describe, expect, it } from 'vitest';
import { ENFORCE, record, uncovered } from './coverage.ts';
import { validator } from './helpers.ts';

// Die eigentliche Prüfung läuft in global-setup.ts (Teardown), weil Vitest die Reihenfolge der
// Testdateien nicht garantiert. Diese Datei meldet nur: „die ganze Suite läuft“.
afterAll(() => record(ENFORCE));

describe('Vertragsabdeckung', () => {
  it('kennt die fünf Operationen des Vertrags', () => {
    expect(validator.operations.map((o) => o.operationId)).toEqual([
      'health',
      'getMe',
      'listNotizen',
      'createNotiz',
      'deleteNotiz',
    ]);
  });

  it('erkennt nicht abgedeckte Operationen', () => {
    expect(uncovered(['a', 'b', 'c'], ['a', 'c', 'x'])).toEqual(['b']);
  });
});
