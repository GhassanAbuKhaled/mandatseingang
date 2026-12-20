import { describe, expect, it } from 'vitest';
import { isFullRun } from './full-run.ts';

const onDisk = ['/repo/apps/api/test/a.test.ts', '/repo/apps/api/test/b.test.ts'];

describe('isFullRun (Vertrags-Abdeckung nur bei vollem API-Lauf erzwingen)', () => {
  it('gilt, wenn alle API-Testdateien gelaufen sind', () => {
    expect(isFullRun({ filtered: false, onDisk, ran: [...onDisk] })).toBe(true);
  });

  it('gilt auch, wenn daneben andere Projekte (z. B. Web) gelaufen sind', () => {
    const ran = [...onDisk, '/repo/apps/web/test/notizen.test.tsx'];
    expect(isFullRun({ filtered: false, onDisk, ran })).toBe(true);
  });

  it('gilt nicht, wenn nur Web-Tests gelaufen sind (npx vitest run apps/web)', () => {
    const ran = ['/repo/apps/web/test/notizen.test.tsx', '/repo/apps/web/test/session.test.tsx'];
    expect(isFullRun({ filtered: false, onDisk, ran })).toBe(false);
  });

  it('gilt nicht bei einer einzelnen API-Datei', () => {
    expect(isFullRun({ filtered: false, onDisk, ran: [onDisk[0]!] })).toBe(false);
  });

  it('gilt nicht bei Namensfilter, --changed oder --shard', () => {
    expect(isFullRun({ filtered: true, onDisk, ran: [...onDisk] })).toBe(false);
  });

  it('gilt nicht, wenn es keine API-Testdateien gibt', () => {
    expect(isFullRun({ filtered: false, onDisk: [], ran: [] })).toBe(false);
  });
});
