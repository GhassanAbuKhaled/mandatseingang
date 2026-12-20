import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');

// Ein falsches `docker` vorne im PATH: Exit-Codes für `docker info` und `docker run` sind steuerbar.
const fake = mkdtempSync(join(tmpdir(), 'fake-docker-'));
const log = join(fake, 'aufrufe.log');
writeFileSync(
  join(fake, 'docker'),
  `#!/bin/sh
echo "$@" >> "${log}"
case "$1" in
  info) exit "\${FAKE_INFO:-0}" ;;
  run) echo "(Ausgabe von oasdiff)"; exit "\${FAKE_RUN:-0}" ;;
esac
exit 0
`,
);
chmodSync(join(fake, 'docker'), 0o755);

function pruefe(env: { FAKE_INFO?: string; FAKE_RUN?: string }) {
  rmSync(log, { force: true });
  const result = spawnSync('bash', ['scripts/contract-check.sh', 'HEAD'], {
    cwd: root,
    env: { ...process.env, ...env, PATH: `${fake}:${process.env.PATH ?? ''}` },
    encoding: 'utf8',
    timeout: 20_000,
  });
  return { status: result.status, ausgabe: `${result.stdout}${result.stderr}` };
}

describe('scripts/contract-check.sh', () => {
  afterAll(() => rmSync(fake, { recursive: true, force: true }));

  it('meldet keine Breaking Changes, wenn oasdiff mit 0 endet', () => {
    const { status, ausgabe } = pruefe({});
    expect(status).toBe(0);
    expect(ausgabe).toContain('keine Breaking Changes');
  });

  it('meldet Breaking Changes nur, wenn oasdiff mit 1 endet', () => {
    const { status, ausgabe } = pruefe({ FAKE_RUN: '1' });
    expect(status).toBe(1);
    expect(ausgabe).toContain('Breaking Changes gegenüber HEAD');
  });

  it('meldet ein nicht erreichbares Docker auf Deutsch, nicht als Breaking Change', () => {
    const { status, ausgabe } = pruefe({ FAKE_INFO: '1' });
    expect(status).toBe(2);
    expect(ausgabe).toContain('Docker nicht erreichbar');
    expect(ausgabe).not.toContain('Breaking Changes');
  });

  it('meldet einen Fehler von docker run (z. B. Image nicht ladbar) nicht als Breaking Change', () => {
    const { status, ausgabe } = pruefe({ FAKE_RUN: '125' });
    expect(status).toBe(2);
    expect(ausgabe).toContain('konnte nicht laufen');
    expect(ausgabe).not.toContain('Breaking Changes gegenüber');
  });

  it('nutzt ein festes oasdiff-Image (Versions-Tag, nicht latest)', () => {
    pruefe({});
    expect(readFileSync(log, 'utf8')).toMatch(/ tufin\/oasdiff:v\d+\.\d+\.\d+ /);
  });
});
