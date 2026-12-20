import { describe, expect, it } from 'vitest';
import { createApiClient } from '../src/lib/api.ts';
import { createDemoBackend, DEMO_STORAGE_KEY, demoStorageKey } from '../src/lib/demo-backend.ts';
import { mandant, memoryStorage, partner } from './helpers.tsx';

function clientFor(backend: ReturnType<typeof createDemoBackend>, user = mandant) {
  return createApiClient({ fetch: backend.fetch, getToken: () => `demo:${user.id}` });
}

describe('Demo-Backend (echte Hono-App im Browser)', () => {
  it('beantwortet /me mit dem angemeldeten Demo-Benutzer', async () => {
    const backend = createDemoBackend(memoryStorage());
    const { data, error } = await clientFor(backend, partner).GET('/me');
    expect(error).toBeUndefined();
    expect(data).toMatchObject({ id: partner.id, rolle: 'partner' });
  });

  it('beantwortet /health ohne Anmeldung', async () => {
    const backend = createDemoBackend(memoryStorage());
    const { data } = await createApiClient({ fetch: backend.fetch, getToken: () => null }).GET(
      '/health',
    );
    expect(data).toEqual({ status: 'ok', ki: 'recorded' });
  });

  it('lehnt Anfragen ohne gültiges Token mit 401 ab', async () => {
    const backend = createDemoBackend(memoryStorage());
    const { response } = await createApiClient({
      fetch: backend.fetch,
      getToken: () => 'demo:unbekannt',
    }).GET('/me');
    expect(response.status).toBe(401);
  });

  it('leitet den Speicherschlüssel aus dem Basis-Pfad ab', () => {
    expect(DEMO_STORAGE_KEY).toBe('prototyp-demo-v1:/');
    expect(demoStorageKey('/demo-a/')).toBe('prototyp-demo-v1:/demo-a/');
    expect(demoStorageKey('/demo-b/')).not.toBe(demoStorageKey('/demo-a/'));
  });

  it('schreibt beim Zurücksetzen den Seed unter dem Schlüssel des Basis-Pfads', () => {
    const storage = memoryStorage();
    createDemoBackend(storage, '/demo-a/').reset();
    expect(JSON.parse(storage.getItem(demoStorageKey('/demo-a/'))!)).toMatchObject({
      version: 2,
      anfragen: [],
    });
    expect(storage.getItem(demoStorageKey('/demo-b/'))).toBeNull();
  });

  it('nennt die drei Demo-Benutzer', () => {
    const backend = createDemoBackend(memoryStorage());
    expect(backend.users.map((u) => u.role)).toEqual(['mandant', 'sachbearbeitung', 'partner']);
  });
});
