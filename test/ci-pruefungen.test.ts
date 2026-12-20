import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { CI_PRUEFUNGEN } from '../apps/web/src/lib/ci.ts';

/** Jobs, die keine Prüfung sind, sondern veröffentlichen. */
const KEINE_PRUEFUNG = ['pages-build', 'deploy', 'release'];

describe('CI_PRUEFUNGEN', () => {
  const workflow = parse(
    readFileSync(join(import.meta.dirname, '../.github/workflows/ci.yml'), 'utf8'),
  ) as {
    jobs: Record<string, unknown>;
  };

  it('entspricht den Prüf-Jobs in .github/workflows/ci.yml (ohne pages-build, deploy, release)', () => {
    const jobs = Object.keys(workflow.jobs).filter((name) => !KEINE_PRUEFUNG.includes(name));
    expect(new Set(jobs)).toEqual(new Set(CI_PRUEFUNGEN));
    expect(jobs).toHaveLength(CI_PRUEFUNGEN.length);
  });

  it('die Veröffentlichungs-Jobs gibt es (der Test prüft sonst nichts Sinnvolles)', () => {
    for (const name of KEINE_PRUEFUNG) expect(workflow.jobs).toHaveProperty(name);
  });
});
