import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { CI_PRUEFUNGEN } from '../apps/web/src/lib/ci.ts';

interface Job {
  if?: string;
  needs?: string | string[];
  steps?: Array<{ uses?: string; run?: string; with?: Record<string, string> }>;
}

/** Jobs, die keine Prüfung sind, sondern veröffentlichen. */
const KEINE_PRUEFUNG = ['pages-build', 'deploy', 'release'];

describe('CI_PRUEFUNGEN', () => {
  const workflow = parse(
    readFileSync(join(import.meta.dirname, '../.github/workflows/ci.yml'), 'utf8'),
  ) as {
    concurrency: { group: string; 'cancel-in-progress': string };
    jobs: Record<string, Job>;
  };

  it('entspricht den Prüf-Jobs in .github/workflows/ci.yml (ohne pages-build, deploy, release)', () => {
    const jobs = Object.keys(workflow.jobs).filter((name) => !KEINE_PRUEFUNG.includes(name));
    expect(new Set(jobs)).toEqual(new Set(CI_PRUEFUNGEN));
    expect(jobs).toHaveLength(CI_PRUEFUNGEN.length);
  });

  it('die Veröffentlichungs-Jobs gibt es (der Test prüft sonst nichts Sinnvolles)', () => {
    for (const name of KEINE_PRUEFUNG) expect(workflow.jobs).toHaveProperty(name);
  });

  // `contract` ist bei Push übersprungen; ohne eigene Bedingung würden deploy und release mit
  // übersprungen (implizites success() über alle Vorgänger).
  it('deploy und release laufen, wenn pages-build (und deploy) erfolgreich waren', () => {
    const deploy = workflow.jobs.deploy!.if ?? '';
    const release = workflow.jobs.release!.if ?? '';
    for (const bedingung of [deploy, release]) {
      expect(bedingung).toContain('!cancelled() && !failure()');
      expect(bedingung).toContain("needs.pages-build.result == 'success'");
    }
    expect(release).toContain("needs.deploy.result == 'success'");
  });

  it('ein wartender Deploy blockiert main nicht: eigene Gruppe pro Lauf außer bei Pull Requests', () => {
    expect(workflow.concurrency.group).toContain('github.run_id');
    expect(workflow.concurrency.group).toContain("github.event_name == 'pull_request'");
    expect(workflow.concurrency['cancel-in-progress']).toContain(
      "github.event_name == 'pull_request'",
    );
  });

  it('release überspringt ein schon vorhandenes Release (Wiederholung des Laufs)', () => {
    const run = workflow.jobs.release!.steps!.map((s) => s.run ?? '').join('\n');
    expect(run).toMatch(/gh release view "\$VERSION"/);
  });

  it('setup-node liest die Node-Version aus .nvmrc', () => {
    const setupNode = Object.values(workflow.jobs).flatMap((job) =>
      (job.steps ?? []).filter((s) => s.uses?.startsWith('actions/setup-node')),
    );
    expect(setupNode.length).toBeGreaterThan(0);
    for (const step of setupNode)
      expect(step.with).toMatchObject({ 'node-version-file': '.nvmrc' });
  });
});
