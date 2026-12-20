import { resolve } from 'node:path';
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
