import { afterAll, describe, expect, it } from 'vitest';
import { ENFORCE, record, uncovered } from './coverage.ts';
import { validator } from './helpers.ts';

// Die eigentliche Prüfung läuft in global-setup.ts (Teardown), weil Vitest die Reihenfolge der
// Testdateien nicht garantiert. Diese Datei meldet nur: „die ganze Suite läuft“.
afterAll(() => record(ENFORCE));

describe('Vertragsabdeckung', () => {
  it('liest die Operationen aus dem Vertrag, jede mit eindeutiger Kennung', () => {
    const ids = validator.operations.map((o) => o.operationId);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('erkennt nicht abgedeckte Operationen', () => {
    expect(uncovered(['a', 'b', 'c'], ['a', 'c', 'x'])).toEqual(['b']);
  });

  // bis Task 17: Task 17 löscht BIS_TASK_17 in global-setup.ts und macht daraus einen echten Test.
  it.todo('Vertrags-Abdeckung ohne BIS_TASK_17: jede Operation hat einen expectContract-Test');
});
