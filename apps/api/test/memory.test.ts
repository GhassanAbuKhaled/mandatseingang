import { describe, expect, it } from 'vitest';
import { createMemoryStore, type MemoryState } from '../src/index.ts';
import { mara } from './helpers.ts';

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
