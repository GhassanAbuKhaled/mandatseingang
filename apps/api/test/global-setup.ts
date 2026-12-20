import { createContractValidator, spec } from '@plattform/contract';
import { clearRecorded, ENFORCE, readRecorded, uncovered } from './coverage.ts';

// Läuft einmal vor und nach allen Testdateien, egal in welcher Reihenfolge oder in welchem Worker
// sie laufen. Geprüft wird nur, wenn die Coverage-Testdatei mitlief (also bei einem Lauf der Suite,
// nicht bei einer einzelnen Datei).
export default function setup() {
  clearRecorded();
  return () => {
    const recorded = readRecorded();
    clearRecorded();
    if (!recorded.includes(ENFORCE)) return;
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
