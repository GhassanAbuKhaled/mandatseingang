import { defineConfig } from 'vitest/config';

const exclude = ['**/node_modules/**', '**/dist/**', '**/*.int.test.ts'];

// Globs that match nothing are fine, so workspaces may not exist yet.
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'packages', include: ['packages/*/**/*.test.ts'], exclude } },
      {
        test: {
          name: 'api',
          include: ['apps/api/**/*.test.ts'],
          exclude,
          // Prüft nach dem Lauf, dass jede Vertrags-Operation per expectContract getestet wurde.
          globalSetup: ['apps/api/test/global-setup.ts'],
        },
      },
      {
        test: {
          name: 'web',
          include: ['apps/web/**/*.test.{ts,tsx}'],
          exclude,
          environment: 'jsdom',
          setupFiles: ['apps/web/test/setup.ts'],
        },
      },
      { test: { name: 'root', include: ['test/**/*.test.ts'], exclude } },
    ],
  },
});
