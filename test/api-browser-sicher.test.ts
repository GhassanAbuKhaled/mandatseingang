import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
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

// Das Web (auch ohne Demo) importiert gemeinsame Regeln über `api/browser`: Zitat-Regel,
// Entscheidungsregeln, Stichtag. Dieser Einstieg darf weder Node-Code noch die App oder die
// Speicher erreichen (sonst landen API und Speicher im Bundle des Supabase-Modus).
const BROWSER = resolve(import.meta.dirname, '../apps/api/src/browser.ts');

describe('api: Einstieg browser.ts (Paket-Export api/browser) ist browser-sicher und schlank', () => {
  it('ist als Paket-Export api/browser eingetragen', () => {
    const pkg = JSON.parse(
      readFileSync(resolve(import.meta.dirname, '../apps/api/package.json'), 'utf8'),
    ) as { exports: Record<string, string> };
    expect(pkg.exports['./browser']).toBe('./src/browser.ts');
  });

  const { dateien, module } = importGraph(BROWSER, { eigenePakete: true });

  it('importiert weder node:-Module noch SDK, Server-Einstiege oder supabase-js', () => {
    expect(nodeModule(module)).toEqual([]);
    expect(
      [...module].filter((m) =>
        /^@supabase\/|^@hono\/|^hono|^@anthropic-ai\/|^@plattform\/ai\/(server|node)$/.test(m),
      ),
    ).toEqual([]);
  });

  it('erreicht weder die App noch Routen, Speicher oder Anmeldung', () => {
    const verboten = [...dateien].filter((d) =>
      /\/apps\/api\/src\/(app|server|ai|deps)\.ts$|\/apps\/api\/src\/(routes|store|middleware|auth)\//.test(
        d,
      ),
    );
    expect(verboten).toEqual([]);
  });

  it('lädt weder Aufnahmen noch Beispiele: die gehören nur auf den Demo-Weg', () => {
    expect([...dateien].filter((d) => /\/domain\/(aufnahmen|beispiele)\./.test(d))).toEqual([]);
  });
});

describe('web: Aufnahmen und Beispiele nur im Demo-Bundle', () => {
  const WEB = resolve(import.meta.dirname, '../apps/web/src');
  const dateien = (ordner: string): string[] =>
    readdirSync(ordner, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? dateien(join(ordner, e.name))
        : /\.tsx?$/.test(e.name)
          ? [join(ordner, e.name)]
          : [],
    );

  it('nur lib/demo-backend.ts (per dynamischem Import geladen) importiert das Paket api', () => {
    const mitApi = dateien(WEB)
      .filter((d) => /from ['"]api['"]/.test(readFileSync(d, 'utf8')))
      .map((d) => relative(WEB, d));
    expect(mitApi).toEqual(['lib/demo-backend.ts']);
  });
});
