import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Integrationstests gegen das lokale Supabase. Zugangsdaten kommen aus `.env.local` und `.env.admin.local` (geheimer Schlüssel); schon gesetzte
// Umgebungsvariablen (z. B. in CI) haben Vorrang. Fehlt etwas, meldet global-setup.ts, was zu tun ist.
for (const file of ['.env.local', '.env.admin.local']) {
  if (existsSync(file)) process.loadEnvFile(file);
}

export default defineConfig({
  test: {
    name: 'integration',
    include: ['**/*.int.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    globalSetup: ['apps/api/test/integration/global-setup.ts'],
    // Alle Dateien teilen sich eine Datenbank: nacheinander laufen lassen.
    fileParallelism: false,
    testTimeout: 15_000,
    hookTimeout: 30_000,
    // Die Vertrags-Abdeckung zählt nur die Unit-Tests (siehe apps/api/test/coverage.ts).
    env: { CONTRACT_COVERAGE: 'off' },
  },
});
