import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import pkg from '../package.json' with { type: 'json' };

const SKRIPT = join(import.meta.dirname, '../scripts/check-supabase.mjs');

describe('npm run dev: Vorprüfung', () => {
  const leer = mkdtempSync(join(tmpdir(), 'ohne-env-'));
  afterAll(() => rmSync(leer, { recursive: true, force: true }));

  it('lädt .env.local nur, wenn es sie gibt (sonst bricht Node vor der Meldung ab)', () => {
    expect(pkg.scripts.dev).toMatch(
      /^node --env-file-if-exists=\.env\.local scripts\/check-supabase\.mjs && /,
    );
  });

  it('nennt ohne .env.local auf Deutsch den ersten Schritt', () => {
    const env = { PATH: process.env.PATH ?? '' };
    const result = spawnSync(process.execPath, ['--env-file-if-exists=.env.local', SKRIPT], {
      cwd: leer,
      env,
      encoding: 'utf8',
      timeout: 20_000,
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Zuerst `npm run setup` ausführen');
  });
});
