import type { NotizStore, Notiz, StoreFactory } from '../deps.ts';
import { DEMO_USERS } from '../auth/demo-users.ts';

export interface MemoryState {
  version: 1;
  notizen: Notiz[];
}

/** Speicherort für den Zustand, z. B. localStorage im Browser. `load` liefert ungeprüfte Daten. */
export interface Persistence<S> {
  load(): unknown;
  save(state: S): void;
}

export interface MemoryStoreOptions {
  seed?: MemoryState;
  persistence?: Persistence<MemoryState>;
  now?: () => Date;
}

const [mandant, sachbearbeitung] = DEMO_USERS;

/** Die zwei Notizen aus dem UI-Entwurf. */
export const SEED_NOTIZEN: readonly Notiz[] = [
  {
    id: '00000000-0000-4000-8000-0000000000a1',
    besitzerId: mandant!.id,
    titel: 'Ideen für den ersten Kundentermin sammeln',
    inhalt: 'Fragen, Unterlagen und Ziele für das Erstgespräch zusammentragen.',
    erstelltAm: '2026-12-18T09:30:00.000Z',
  },
  {
    id: '00000000-0000-4000-8000-0000000000a2',
    besitzerId: sachbearbeitung!.id,
    titel: 'Rückfrage zur Rechnung klären',
    inhalt: 'Die offene Frage zur letzten Rechnung mit der Buchhaltung klären.',
    erstelltAm: '2026-12-19T14:15:00.000Z',
  },
];

export const DEFAULT_SEED: MemoryState = { version: 1, notizen: [...SEED_NOTIZEN] };

const isString = (v: unknown): v is string => typeof v === 'string';

function isNotiz(v: unknown): v is Notiz {
  if (!v || typeof v !== 'object') return false;
  const n = v as Record<string, unknown>;
  return [n.id, n.besitzerId, n.titel, n.inhalt, n.erstelltAm].every(isString);
}

function isMemoryState(v: unknown): v is MemoryState {
  if (!v || typeof v !== 'object') return false;
  const s = v as { version?: unknown; notizen?: unknown };
  return s.version === 1 && Array.isArray(s.notizen) && s.notizen.every(isNotiz);
}

const clone = <T>(v: T): T => structuredClone(v);

export function createMemoryStore(options: MemoryStoreOptions = {}) {
  const { persistence, now = () => new Date() } = options;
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

  const notizen: NotizStore = {
    async list({ alle, besitzerId }) {
      return state.notizen
        .filter((n) => alle || n.besitzerId === besitzerId)
        .map(clone)
        .sort((a, b) => b.erstelltAm.localeCompare(a.erstelltAm));
    },
    async create(besitzerId, input) {
      const notiz: Notiz = {
        id: crypto.randomUUID(),
        besitzerId,
        titel: input.titel,
        inhalt: input.inhalt,
        erstelltAm: now().toISOString(),
      };
      state.notizen.push(notiz);
      save();
      return clone(notiz);
    },
    async remove(id) {
      const index = state.notizen.findIndex((n) => n.id === id);
      if (index < 0) return false;
      state.notizen.splice(index, 1);
      save();
      return true;
    },
  };

  const forUser: StoreFactory = () => ({ notizen });

  return {
    forUser,
    reset() {
      state = clone(seed);
      save();
    },
    state: () => state,
  };
}
