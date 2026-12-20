import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const SKRIPT = join(import.meta.dirname, '../scripts/check-bundle.mjs');
const temp: string[] = [];

/** Legt ein Bundle-Verzeichnis mit den angegebenen Dateien an. */
function bundle(dateien: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'check-bundle-'));
  temp.push(dir);
  for (const [name, inhalt] of Object.entries(dateien)) {
    const ziel = join(dir, name);
    mkdirSync(join(ziel, '..'), { recursive: true });
    writeFileSync(ziel, inhalt);
  }
  return dir;
}

function pruefe(dir: string, env: Record<string, string> = {}) {
  const ergebnis = spawnSync(process.execPath, [SKRIPT, dir], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', ...env },
  });
  return { status: ergebnis.status, stderr: ergebnis.stderr, stdout: ergebnis.stdout };
}

const jwt = (payload: object) =>
  [{ alg: 'HS256', typ: 'JWT' }, payload, 'sig']
    .map((teil) =>
      typeof teil === 'string' ? teil : Buffer.from(JSON.stringify(teil)).toString('base64url'),
    )
    .join('.');

afterEach(() => {
  for (const dir of temp.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('check-bundle', () => {
  it('besteht bei einem sauberen Bundle', () => {
    const { status } = pruefe(bundle({ 'assets/index.js': 'console.log("hallo");' }));
    expect(status).toBe(0);
  });

  it('besteht, wenn nur das Literal sb_secret_ vorkommt (Formatprüfung in supabase-js)', () => {
    const dir = bundle({ 'assets/index.js': 'if(!k.startsWith("sb_secret_")) throw new Error()' });
    expect(pruefe(dir).status).toBe(0);
  });

  it('besteht mit einem JWT ohne service_role (anon)', () => {
    const dir = bundle({ 'assets/index.js': `const k="${jwt({ role: 'anon' })}";` });
    expect(pruefe(dir).status).toBe(0);
  });

  it('scheitert bei einem echten sb_secret_-Schlüssel und nennt Datei und Muster', () => {
    const dir = bundle({ 'assets/index.js': 'const k="sb_secret_abcdefghijklmnopqrstuvwx";' });
    const { status, stderr } = pruefe(dir);
    expect(status).toBe(1);
    expect(stderr).toContain('assets/index.js');
    expect(stderr).toContain('sb_secret_');
  });

  it('scheitert bei einem JWT mit der Rolle service_role', () => {
    const dir = bundle({ 'a.js': `const k="${jwt({ role: 'service_role' })}";` });
    const { status, stderr } = pruefe(dir);
    expect(status).toBe(1);
    expect(stderr).toContain('a.js');
    expect(stderr).toContain('service_role');
  });

  it('scheitert bei sk-ant-Schlüssel und privatem Schlüsselblock', () => {
    expect(pruefe(bundle({ 'b.js': 'x="sk-ant-api03-abcdefghijklmnopqrstu"' })).status).toBe(1);
    expect(pruefe(bundle({ 'c.js': '-----BEGIN PRIVATE KEY-----' })).status).toBe(1);
  });

  it('scheitert bei Anthropic-SDK und OpenAI-kompatiblem Anbieter im Bundle', () => {
    expect(
      pruefe(bundle({ 'd.js': 'fetch("https://api.anthropic.com/v1/messages")' })).status,
    ).toBe(1);
    expect(pruefe(bundle({ 'e.js': 'fetch(base + "/chat/completions")' })).status).toBe(1);
  });

  it('scheitert, wenn der Wert aus SUPABASE_SECRET_KEY im Bundle steht', () => {
    const dir = bundle({ 'f.js': 'const k="geheimer-testwert-12345";' });
    const { status, stderr } = pruefe(dir, { SUPABASE_SECRET_KEY: 'geheimer-testwert-12345' });
    expect(status).toBe(1);
    expect(stderr).toContain('SUPABASE_SECRET_KEY');
    expect(stderr).not.toContain('geheimer-testwert-12345');
  });

  it('scheitert, wenn der Wert aus KI_DIENST_PASSWORT im Bundle steht', () => {
    const dir = bundle({ 'g.js': 'const p="ki-dienst-testwert-12345";' });
    const { status, stderr } = pruefe(dir, { KI_DIENST_PASSWORT: 'ki-dienst-testwert-12345' });
    expect(status).toBe(1);
    expect(stderr).toContain('KI_DIENST_PASSWORT');
    expect(stderr).not.toContain('ki-dienst-testwert-12345');
  });

  it('scheitert bei fehlendem oder leerem Verzeichnis', () => {
    expect(pruefe(join(tmpdir(), 'gibt-es-nicht-check-bundle')).status).toBe(1);
    expect(pruefe(bundle({})).status).toBe(1);
  });
});
