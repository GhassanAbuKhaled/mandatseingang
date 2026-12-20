import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { importGraph, nodeModule } from './import-graph.ts';

// Die Demo lädt `apps/api/src/index.ts` im Browser (apps/web/src/lib/demo-backend.ts). Die
// Supabase-Adapter und der Node-Server gehören deshalb nicht in diesen Einstieg.
const EINSTIEG = resolve(import.meta.dirname, '../apps/api/src/index.ts');

describe('api: Einstieg index.ts ist browser-sicher', () => {
  const { dateien, module } = importGraph(EINSTIEG, { eigenePakete: true });

  it('lädt den ganzen Baum, auch die eigenen Pakete', () => {
    expect(dateien.size).toBeGreaterThan(5);
    expect([...dateien].some((d) => d.includes('/packages/contract/src/'))).toBe(true);
    expect([...dateien].some((d) => d.includes('/packages/auth/src/'))).toBe(true);
  });

  it('importiert weder node:-Module noch Node-Bibliotheken', () => {
    expect(nodeModule(module)).toEqual([]);
  });

  it('importiert weder supabase-js noch Node-Server, SDK oder Server-Einstiege von @plattform/ai', () => {
    expect(
      [...module].filter((m) =>
        /^@supabase\/|^@hono\/node-server|^@anthropic-ai\/|^@plattform\/ai\/(server|node)$/.test(m),
      ),
    ).toEqual([]);
  });

  it('erreicht weder server.ts noch die Supabase-Adapter', () => {
    const verboten = [...dateien].filter((d) =>
      /\/apps\/api\/src\/(server|ai)\.ts$|\/supabase\.ts$/.test(d),
    );
    expect(verboten).toEqual([]);
  });
});

// Triage, Prüfungen, Regeln und Beispiele laufen später in der Browser-Demo (Task 17) und das Web
// importiert `normalize` (Task 20) – schon bevor `index.ts` sie erreicht.
const DOMAENE = resolve(import.meta.dirname, '../apps/api/src/domain');

describe('api: Domänendateien sind browser-sicher', () => {
  const dateien = readdirSync(DOMAENE).filter((d) => d.endsWith('.ts'));

  it('es gibt die Domänendateien', () => {
    expect(dateien).toEqual(expect.arrayContaining(['triage.ts', 'pruefung.ts', 'mock-regeln.ts']));
  });

  it.each(dateien)(
    '%s importiert weder Node-Module noch SDK, Server-Einstiege oder supabase-js',
    (datei) => {
      const { module } = importGraph(join(DOMAENE, datei), { eigenePakete: true });
      expect(nodeModule(module)).toEqual([]);
      expect(
        [...module].filter((m) =>
          /^@supabase\/|^@hono\/node-server|^@anthropic-ai\/|^@plattform\/ai\/(server|node)$/.test(
            m,
          ),
        ),
      ).toEqual([]);
    },
  );
});
