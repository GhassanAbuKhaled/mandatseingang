import { describe, expect, it } from 'vitest';
import type { ConfigEnv, UserConfig } from 'vite';
import konfiguration from '../apps/web/vite.config.ts';

const env = (mode: string): ConfigEnv => ({ mode, command: 'build', isSsrBuild: false });
const lade = async (mode: string): Promise<UserConfig> =>
  (typeof konfiguration === 'function'
    ? await konfiguration(env(mode))
    : konfiguration) as UserConfig;

describe('apps/web/vite.config.ts', () => {
  it('lehnt den Modus „admin“ ab (sonst landet .env.admin.local im Build)', async () => {
    await expect(lade('admin')).rejects.toThrow(/admin/);
  });

  it('akzeptiert die normalen Modi', async () => {
    await expect(lade('production')).resolves.toMatchObject({ preview: { port: 4173 } });
    await expect(lade('development')).resolves.toBeDefined();
  });
});
