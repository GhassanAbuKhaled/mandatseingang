import type { StoreFactory } from '../deps.ts';

/** Zustand der Demo im Arbeitsspeicher; die Fachdaten kommen mit den Produkt-Tasks dazu. */
export interface MemoryState {
  version: 1;
}

/** Speicherort für den Zustand, z. B. localStorage im Browser. `load` liefert ungeprüfte Daten. */
export interface Persistence<S> {
  load(): unknown;
  save(state: S): void;
}

export interface MemoryStoreOptions {
  seed?: MemoryState;
  persistence?: Persistence<MemoryState>;
}

export const DEFAULT_SEED: MemoryState = { version: 1 };

function isMemoryState(v: unknown): v is MemoryState {
  return !!v && typeof v === 'object' && (v as { version?: unknown }).version === 1;
}

const clone = <T>(v: T): T => structuredClone(v);

export function createMemoryStore(options: MemoryStoreOptions = {}) {
  const { persistence } = options;
  const seed = options.seed ?? DEFAULT_SEED;

  let loaded: unknown;
  try {
    loaded = persistence?.load();
  } catch {
    loaded = undefined; // defekter oder nicht lesbarer Speicher: mit dem Seed starten
  }
  let state: MemoryState = isMemoryState(loaded) ? clone(loaded) : clone(seed);
  // Der Arbeitsspeicher bleibt maßgeblich: Ein Speicherfehler (z. B. Kontingent voll) darf die
  // Anfrage nicht scheitern lassen. Gemeldet wird einmal, bis ein Speichern wieder gelingt.
  let saveFailing = false;
  const save = () => {
    try {
      persistence?.save(clone(state));
      saveFailing = false;
    } catch (error) {
      if (!saveFailing) console.warn('Demo-Zustand konnte nicht gespeichert werden:', error);
      saveFailing = true;
    }
  };

  const forUser: StoreFactory = () => ({});

  return {
    forUser,
    reset() {
      state = clone(seed);
      save();
    },
    state: () => state,
  };
}
