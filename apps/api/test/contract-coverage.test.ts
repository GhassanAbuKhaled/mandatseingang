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
});
