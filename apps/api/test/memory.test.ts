import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStore, type MemoryState } from '../src/index.ts';

afterEach(() => vi.restoreAllMocks());

const seed: MemoryState = { version: 1 };

describe('Memory-Store', () => {
  it('startet ohne Angaben mit dem leeren Seed', () => {
    expect(createMemoryStore().state()).toEqual({ version: 1 });
  });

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

  it.each([['{kaputt'], [{ version: 0 }], [null], [42]])(
    'fällt bei ungültigen gespeicherten Daten (%j) auf den Seed zurück',
    (stored) => {
      const store = createMemoryStore({ seed, persistence: { load: () => stored, save() {} } });
      expect(store.state()).toEqual(seed);
    },
  );

  it('lädt gültige gespeicherte Daten', () => {
    const store = createMemoryStore({
      seed,
      persistence: { load: () => ({ version: 1 }), save() {} },
    });
    expect(store.state()).toEqual({ version: 1 });
  });

  it('speichert bei reset() und warnt bei Speicherfehlern nur einmal', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const saved: MemoryState[] = [];
    const ok = createMemoryStore({
      seed,
      persistence: { load: () => null, save: (s) => saved.push(s) },
    });
    ok.reset();
    expect(saved.at(-1)).toEqual(seed);

    const kaputt = createMemoryStore({
      seed,
      persistence: {
        load: () => null,
        save: () => {
          throw new Error('QuotaExceededError');
        },
      },
    });
    kaputt.reset();
    kaputt.reset();
    expect(warn).toHaveBeenCalledOnce();
  });
});
