import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(import.meta.dirname, '../src');

describe('Build-Variablen', () => {
  // `import.meta.env` als Ganzes schreibt Vite mit allen VITE_-Werten ins Bundle, z. B. die
  // Supabase-Werte aus .env.local in die Demo. Einzelzugriffe (`import.meta.env.VITE_X`) sind ok.
  it('liest import.meta.env nur variablenweise', () => {
    const treffer = globSync('**/*.{ts,tsx}', { cwd: src }).filter((datei) =>
      /import\.meta\.env(?!\.)/.test(
        readFileSync(join(src, datei), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, ''),
      ),
    );
    expect(treffer).toEqual([]);
  });
});
