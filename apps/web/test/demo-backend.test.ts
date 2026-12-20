import { describe, expect, it } from 'vitest';
import { createApiClient } from '../src/lib/api.ts';
import { createDemoBackend, DEMO_STORAGE_KEY, demoStorageKey } from '../src/lib/demo-backend.ts';
import { mandant, memoryStorage, partner } from './helpers.tsx';

function clientFor(backend: ReturnType<typeof createDemoBackend>, user = mandant) {
  return createApiClient({ fetch: backend.fetch, getToken: () => `demo:${user.id}` });
}

async function titles(backend: ReturnType<typeof createDemoBackend>, user = mandant) {
  const { data, error } = await clientFor(backend, user).GET('/notizen');
  expect(error).toBeUndefined();
  return data!.eintraege.map((n) => n.titel);
}

describe('Demo-Backend (echte Hono-App im Browser)', () => {
  it('liefert als Demo-Mandant nur die eigene Seed-Notiz', async () => {
    const backend = createDemoBackend(memoryStorage());
    expect(await titles(backend)).toEqual(['Ideen für den ersten Kundentermin sammeln']);
  });

  it('legt eine Notiz an und speichert sie unter prototyp-demo-v1:<Basis-Pfad>', async () => {
    const storage = memoryStorage();
    const backend = createDemoBackend(storage);
    const { response } = await clientFor(backend).POST('/notizen', {
      body: { titel: 'Neue Idee', inhalt: '' },
    });
    expect(response.status).toBe(201);
    expect(await titles(backend)).toHaveLength(2);
    expect(DEMO_STORAGE_KEY).toBe('prototyp-demo-v1:/');
    expect(storage.getItem(DEMO_STORAGE_KEY)).toContain('Neue Idee');
  });

  it('behält den Zustand für ein neues Backend auf demselben Speicher', async () => {
    const storage = memoryStorage();
    await clientFor(createDemoBackend(storage)).POST('/notizen', {
      body: { titel: 'Bleibt', inhalt: '' },
    });
    expect(await titles(createDemoBackend(storage))).toHaveLength(2);
  });

  it('trennt den Zustand zweier Demos mit verschiedenem Basis-Pfad auf derselben Origin', async () => {
    expect(demoStorageKey('/demo-a/')).toBe('prototyp-demo-v1:/demo-a/');
    const storage = memoryStorage();
    await clientFor(createDemoBackend(storage, '/demo-a/')).POST('/notizen', {
      body: { titel: 'Nur in Demo A', inhalt: '' },
    });
    expect(await titles(createDemoBackend(storage, '/demo-a/'))).toHaveLength(2);
    expect(await titles(createDemoBackend(storage, '/demo-b/'))).toHaveLength(1);
    expect(storage.getItem(demoStorageKey('/demo-b/')) ?? '').not.toContain('Nur in Demo A');
  });

  it('setzt mit reset() auf den Seed zurück', async () => {
    const storage = memoryStorage();
    const backend = createDemoBackend(storage);
    await clientFor(backend).POST('/notizen', { body: { titel: 'Weg damit', inhalt: '' } });
    backend.reset();
    expect(await titles(backend)).toHaveLength(1);
    expect(await titles(createDemoBackend(storage))).toHaveLength(1);
  });

  it('startet bei kaputtem Speicherinhalt mit dem Seed', async () => {
    const backend = createDemoBackend(memoryStorage({ [DEMO_STORAGE_KEY]: '{kaputt' }));
    expect(await titles(backend)).toEqual(['Ideen für den ersten Kundentermin sammeln']);
    expect(await titles(backend, partner)).toHaveLength(2);
  });

  it('startet bei einer alten Speicherversion mit dem Seed', async () => {
    const old = JSON.stringify({ version: 0, notizen: [] });
    const backend = createDemoBackend(memoryStorage({ [DEMO_STORAGE_KEY]: old }));
    expect(await titles(backend, partner)).toHaveLength(2);
  });

  it('prüft Rechte wie der Server: Mandant darf nicht löschen', async () => {
    const backend = createDemoBackend(memoryStorage());
    const [notiz] = (await clientFor(backend).GET('/notizen')).data!.eintraege;
    const { response } = await clientFor(backend).DELETE('/notizen/{id}', {
      params: { path: { id: notiz!.id } },
    });
    expect(response.status).toBe(403);
  });

  it('nennt die drei Demo-Benutzer', () => {
    const backend = createDemoBackend(memoryStorage());
    expect(backend.users.map((u) => u.role)).toEqual(['mandant', 'sachbearbeitung', 'partner']);
  });
});
