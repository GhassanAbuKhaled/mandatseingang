import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { messungMarkdown, type Messung } from '@plattform/ai';
import { afterEach, describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..');
const SKRIPT = join(root, 'scripts/eval-suche.ts');
const temp: string[] = [];

function lauf(...args: string[]) {
  const ergebnis = spawnSync(process.execPath, ['--import', 'tsx', SKRIPT, ...args], {
    cwd: root,
    encoding: 'utf8',
  });
  return { status: ergebnis.status, stdout: ergebnis.stdout, stderr: ergebnis.stderr };
}

afterEach(() => {
  for (const dir of temp.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('scripts/eval-suche.ts', () => {
  it('--help zeigt den Aufruf und endet ohne Fehler', () => {
    const { status, stdout } = lauf('--help');
    expect(status).toBe(0);
    expect(stdout).toContain('Aufruf: npm run eval:suche');
  });

  it('lehnt unbekannte Optionen ab', () => {
    const { status, stderr } = lauf('--gibt-es-nicht');
    expect(status).toBe(1);
    expect(stderr).toContain('Unbekannte Option: --gibt-es-nicht');
  });

  it('--schreiben legt Markdown und JSON mit denselben Werten nebeneinander', () => {
    const dir = mkdtempSync(join(tmpdir(), 'eval-suche-'));
    temp.push(dir);
    const { status, stdout } = lauf('--nur-bm25', '--schreiben', join(dir, 'messung.md'));
    expect(status).toBe(0);
    expect(stdout).toContain('20 Anfragen');
    const messung = JSON.parse(readFileSync(join(dir, 'messung.json'), 'utf8')) as Messung;
    expect(messung).toMatchObject({ faelle: 20, k: 3 });
    expect(messung.stand).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(messung.ergebnisse.map((e) => e.methode)).toEqual(['bm25']);
    expect(readFileSync(join(dir, 'messung.md'), 'utf8')).toBe(messungMarkdown(messung));
  });
});
