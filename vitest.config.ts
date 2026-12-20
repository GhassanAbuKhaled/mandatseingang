import { defineConfig } from 'vitest/config';

const exclude = ['**/node_modules/**', '**/dist/**', '**/*.int.test.ts'];

// Globs that match nothing are fine, so workspaces may not exist yet.
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'packages', include: ['packages/*/**/*.test.ts'], exclude } },
      { test: { name: 'apps', include: ['apps/*/**/*.test.{ts,tsx}'], exclude } },
      { test: { name: 'root', include: ['test/**/*.test.ts'], exclude } },
    ],
  },
});
