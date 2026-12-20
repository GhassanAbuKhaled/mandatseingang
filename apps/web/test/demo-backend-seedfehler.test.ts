import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../src/lib/api.ts';
import { createDemoBackend, demoStorageKey } from '../src/lib/demo-backend.ts';
import { memoryStorage, partner } from './helpers.tsx';

// Der Seed hat schon Daten angelegt, dann bricht er ab (wie ein Fehler in einer späten Route).
vi.mock('api', async (importOriginal) => {
  const original = await importOriginal<typeof import('api')>();
  return {
    ...original,
    seedBeispiele: vi.fn(async (umgebung: Parameters<typeof original.seedBeispiele>[0]) => {
      await original.seedBeispiele(umgebung);
      throw new Error('Seed: POST /anfragen antwortete mit 500');
    }),
  };
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Demo-Backend: Seed schlägt fehl', () => {
  it('meldet den Fehler, arbeitet leer weiter und speichert keinen halben Stand', async () => {
    const fehler = vi.spyOn(console, 'error').mockImplementation(() => {});
    const storage = memoryStorage();
    const backend = createDemoBackend(storage, '/');
    const { data, error } = await createApiClient({
      fetch: backend.fetch,
      getToken: () => `demo:${partner.id}`,
    }).GET('/anfragen');
    expect(error).toBeUndefined();
    expect(data?.eintraege).toEqual([]);
    expect(storage.getItem(demoStorageKey('/'))).toBeNull();
    expect(fehler).toHaveBeenCalledWith(
      'Demo-Daten konnten nicht angelegt werden:',
      expect.any(Error),
    );
  });
});
