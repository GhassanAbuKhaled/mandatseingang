import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import pkg from '../package.json' with { type: 'json' };

it('runs on Node 24.2 or newer (import.meta.main), as package.json and .nvmrc say', () => {
  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
  expect(major * 1000 + minor).toBeGreaterThanOrEqual(24_002);
  expect(pkg.engines.node).toBe('>=24.2');
  expect(readFileSync(join(import.meta.dirname, '../.nvmrc'), 'utf8').trim()).toBe('24');
});
