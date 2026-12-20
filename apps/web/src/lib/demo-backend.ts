import {
  Bm25Retriever,
  istPassagenDatei,
  MockProvider,
  parsePassage,
  RecordedProvider,
  type Passage,
} from '@plattform/ai';
import type { AuthUser } from '@plattform/auth';
import {
  AUFNAHMEN,
  createApp,
  createDemoAuth,
  createMemoryStore,
  DEMO_ANMELDUNGEN,
  DEMO_STICHTAG,
  DEMO_USERS,
  mockRegeln,
  seedBeispiele,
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

/**
 * Die Wissensbasis (`wissen/*.md`) im Bundle, nach Dateiname sortiert wie `loadPassages` auf dem
 * Server – gleiche Reihenfolge, gleiche Treffer, gleiche Prompts (Aufzeichnungen passen).
 * Dokumentation wie `QUELLEN.md` gehört nicht dazu.
 */
export const DEMO_PASSAGEN: readonly Passage[] = Object.entries(
  // Dokumentation (Großbuchstaben, z. B. QUELLEN.md) gar nicht erst ins Bundle laden.
  import.meta.glob<string>(['../../../../wissen/*.md', '!../../../../wissen/[A-Z]*.md'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
)
  .map(([pfad, roh]) => ({ name: pfad.split('/').pop() ?? pfad, roh }))
  .filter(({ name }) => istPassagenDatei(name))
  .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  .map(({ name, roh }) => parsePassage(name, roh));

export interface DemoBackend {
  /** Beantwortet Anfragen mit der echten Hono-App: gleiche Routen, `can()` und Prüfungen wie der Server. */
  fetch: (req: Request) => Promise<Response>;
  /** Legt die Demo-Daten neu an (wie beim ersten Start). */
  reset(): Promise<void>;
  /** Für den Rollenwechsel: nur die drei Demo-Benutzer. */
  users: readonly AuthUser[];
}

function storagePersistence(
  storage: Storage,
  key: string,
  pausiert: () => boolean,
): Persistence<MemoryState> {
  return {
    // Ungeprüft: createMemoryStore verwirft kaputte oder alte Daten (→ frische Demo-Daten).
    load: () => {
      const raw = storage.getItem(key);
      return raw === null ? undefined : JSON.parse(raw);
    },
    save: (state) => {
      if (!pausiert()) storage.setItem(key, JSON.stringify(state));
    },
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
 * Basis-Pfads (Standard: der des Builds), Anmeldung per Rollenwechsel, Triage im Testmodus (oder
 * aufgezeichnet) mit Stichwortsuche über die Wissensbasis, „heute“ = Stichtag. Ohne gültigen
 * gespeicherten Zustand legt `seedBeispiele` die Beispiele über die echte API an.
 */
export function createDemoBackend(
  storage: Storage | undefined = browserStorage(),
  basePath: string = import.meta.env.BASE_URL,
): DemoBackend {
  let seedLaeuft = false;
  const memory = createMemoryStore({
    persistence: storage
      ? storagePersistence(storage, demoStorageKey(basePath), () => seedLaeuft)
      : undefined,
  });
  // Echte Zeit, außer während des Seeds: dann der Eingang bzw. die Zeit der jeweiligen Aktion.
  let festeZeit: Date | null = null;
  const app = createApp({
    // Der Login kennt auch die Absender:innen der Beispiele (für den Seed).
    auth: createDemoAuth(DEMO_ANMELDUNGEN),
    stores: memory.forUser,
    // Jede Triage (beim Anlegen und beim Neustart): eigener Schreibweg der KI, nie der Speicher
    // einer Person.
    kiDienst: memory.kiDienst,
    // Wie `createAiProvider` für `recorded`: Aufzeichnungen, sonst Testmodus zum Stichtag.
    ai: new RecordedProvider(AUFNAHMEN, new MockProvider(mockRegeln(DEMO_STICHTAG))),
    retriever: new Bm25Retriever([...DEMO_PASSAGEN]),
    now: () => festeZeit ?? new Date(),
    heute: () => DEMO_STICHTAG,
  });

  async function seed() {
    // Gespeichert wird erst der fertige Stand: Ein abgebrochener Seed hinterlässt keinen halben,
    // weder im Speicher noch im localStorage (der nächste Start versucht es neu).
    seedLaeuft = true;
    try {
      memory.reset();
      await seedBeispiele({
        fetch: (req) => app.fetch(req),
        token: (id) => `demo:${id}`,
        uhr: (zeit) => {
          festeZeit = zeit;
        },
      });
      seedLaeuft = false;
      memory.persist();
    } catch (error) {
      memory.reset();
      console.error('Demo-Daten konnten nicht angelegt werden:', error);
    } finally {
      seedLaeuft = false;
    }
  }

  // Jede Anfrage wartet, bis die Demo-Daten stehen.
  let bereit: Promise<void> = memory.restored ? Promise.resolve() : seed();
  return {
    fetch: async (req) => {
      await bereit;
      return app.fetch(req);
    },
    reset: () => {
      bereit = bereit.then(seed);
      return bereit;
    },
    users: DEMO_USERS,
  };
}
