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

/**
 * Schlüssel des Demo-Zustands im localStorage, je Basis-Pfad des Builds (`VITE_BASE`): Mehrere
 * Demos auf derselben Origin (z. B. `<konto>.github.io/<repo>/`) teilen sich sonst den Zustand.
 */
export const demoStorageKey = (basePath: string = import.meta.env.BASE_URL) =>
  `prototyp-demo-v1:${basePath}`;

/** Schlüssel dieses Builds. */
export const DEMO_STORAGE_KEY = demoStorageKey();

export interface DemoBackend {
  /** Beantwortet Anfragen mit der echten Hono-App: gleiche Routen, `can()` und Prüfungen wie der Server. */
  fetch: (req: Request) => Promise<Response>;
  /** Stellt den Seed wieder her. */
  reset(): void;
  users: readonly AuthUser[];
}

function storagePersistence(storage: Storage, key: string): Persistence<MemoryState> {
  return {
    // Ungeprüft: createMemoryStore verwirft kaputte oder alte Daten und startet mit dem Seed.
    load: () => {
      const raw = storage.getItem(key);
      return raw === null ? undefined : JSON.parse(raw);
    },
    save: (state) => storage.setItem(key, JSON.stringify(state)),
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

/**
 * Demo-Backend im Browser: Zustand in `storage` (Standard: localStorage) unter dem Schlüssel des
 * Basis-Pfads (Standard: der des Builds), Anmeldung per Rollenwechsel.
 */
export function createDemoBackend(
  storage: Storage | undefined = browserStorage(),
  basePath: string = import.meta.env.BASE_URL,
): DemoBackend {
  const memory = createMemoryStore({
    persistence: storage ? storagePersistence(storage, demoStorageKey(basePath)) : undefined,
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
