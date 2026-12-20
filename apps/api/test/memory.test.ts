import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStore, type MemoryState } from '../src/index.ts';
import { bearer, json, mara } from './helpers.ts';
import { createApp, createDemoAuth, DEMO_USERS } from '../src/index.ts';

afterEach(() => vi.restoreAllMocks());

const seed: MemoryState = {
  version: 1,
  notizen: [
    {
      id: '00000000-0000-4000-8000-0000000000b1',
      besitzerId: mara.id,
      titel: 'Seed',
      inhalt: '',
      erstelltAm: '2026-12-01T10:00:00.000Z',
    },
  ],
};

describe('Memory-Store', () => {
  it('fällt zurück auf den Seed, wenn load() eine Ausnahme wirft', () => {
    const store = createMemoryStore({
      seed,
      persistence: {
        load: () => JSON.parse('{kaputt'),
        save() {},
      },
    });
    expect(store.state()).toEqual(seed);
  });

  it('legt trotz fehlschlagendem save() an (201), behält die Notiz und warnt einmal', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const memory = createMemoryStore({
      seed: { version: 1, notizen: [] },
      persistence: {
        load: () => null,
        save: () => {
          throw new Error('QuotaExceededError');
        },
      },
    });
    const app = createApp({ auth: createDemoAuth(DEMO_USERS), stores: memory.forUser });
    for (const titel of ['A', 'B']) {
      const res = await app.request('/api/notizen', json(mara, { titel, inhalt: '' }));
      expect(res.status).toBe(201);
    }
    expect(memory.state().notizen.map((n) => n.titel)).toEqual(['A', 'B']);
    const list = await app.request('/api/notizen', { headers: bearer(mara) });
    expect(((await list.json()) as { eintraege: unknown[] }).eintraege).toHaveLength(2);
    expect(warn).toHaveBeenCalledOnce();
  });

  it.each([['{kaputt'], [{ version: 0 }], [null], [{ version: 1, notizen: [{ id: 1 }] }]])(
    'fällt bei ungültigen gespeicherten Daten (%j) auf den Seed zurück',
    (stored) => {
      const store = createMemoryStore({ seed, persistence: { load: () => stored, save() {} } });
      expect(store.state()).toEqual(seed);
    },
  );

  it('lädt gültige gespeicherte Daten', () => {
    const stored: MemoryState = { version: 1, notizen: [] };
    const store = createMemoryStore({ seed, persistence: { load: () => stored, save() {} } });
    expect(store.state()).toEqual(stored);
  });

  it('speichert nach jeder Änderung und setzt per reset() zurück', async () => {
    const saved: MemoryState[] = [];
    const store = createMemoryStore({
      seed,
      persistence: { load: () => null, save: (s) => saved.push(s) },
      now: () => new Date('2026-12-20T08:00:00Z'),
    });
    const notizen = store.forUser(mara, 't').notizen;
    const created = await notizen.create(mara.id, { titel: 'Neu', inhalt: 'x' });
    expect(created.erstelltAm).toBe('2026-12-20T08:00:00.000Z');
    expect(saved.at(-1)?.notizen).toHaveLength(2);
    store.reset();
    expect(store.state()).toEqual(seed);
    expect(saved.at(-1)).toEqual(seed);
  });

  it('nutzt ohne Angaben die zwei Seed-Notizen aus dem Entwurf', () => {
    expect(
      createMemoryStore()
        .state()
        .notizen.map((n) => n.titel),
    ).toEqual(['Ideen für den ersten Kundentermin sammeln', 'Rückfrage zur Rechnung klären']);
  });
});
