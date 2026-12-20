import { MockProvider, RecordedProvider } from '@plattform/ai';
import type { AuthUser } from '@plattform/auth';
import {
  createApp,
  createDemoAuth,
  createMemoryStore,
  DEMO_USERS,
  type MemoryState,
  type Persistence,
} from 'api';

export const DEMO_STORAGE_KEY = 'prototyp-demo-v1';

export interface DemoBackend {
  /** Beantwortet Anfragen mit der echten Hono-App: gleiche Routen, `can()` und Prüfungen wie der Server. */
  fetch: (req: Request) => Promise<Response>;
  /** Stellt den Seed wieder her. */
  reset(): void;
  users: readonly AuthUser[];
}

function storagePersistence(storage: Storage): Persistence<MemoryState> {
  return {
    // Ungeprüft: createMemoryStore verwirft kaputte oder alte Daten und startet mit dem Seed.
    load: () => {
      const raw = storage.getItem(DEMO_STORAGE_KEY);
      return raw === null ? undefined : JSON.parse(raw);
    },
    save: (state) => storage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state)),
  };
}

/** localStorage, falls der Browser ihn erlaubt (sonst wirft schon der Zugriff, z. B. bei gesperrten Cookies). */
function browserStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

/** Demo-Backend im Browser: Zustand in `storage` (Standard: localStorage), Anmeldung per Rollenwechsel. */
export function createDemoBackend(storage: Storage | undefined = browserStorage()): DemoBackend {
  const memory = createMemoryStore({
    persistence: storage ? storagePersistence(storage) : undefined,
  });
  // Wie `createAiProvider` für `recorded`, nur ohne Node-Konfiguration: Aufzeichnungen kommen im Produkt dazu.
  const ai = new RecordedProvider({}, new MockProvider(() => ({})));
  const app = createApp({ auth: createDemoAuth(DEMO_USERS), stores: memory.forUser, ai });
  return {
    fetch: async (req) => app.fetch(req),
    reset: () => memory.reset(),
    users: DEMO_USERS,
  };
}
