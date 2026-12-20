import type { AuthUser } from '@plattform/auth';
import type { components } from '@plattform/contract';
import { createContext, use, useSyncExternalStore } from 'react';
import type { ApiClient } from './api.ts';

export type Me = components['schemas']['Me'];

/** Was die Oberfläche über die Anmeldung weiß. Jede Änderung liefert ein neues Objekt. */
export interface Session {
  mode: 'demo' | 'supabase';
  /** `laden`, bis eine gespeicherte Anmeldung geprüft ist. */
  status: 'laden' | 'bereit';
  me: Me | null;
  token: string | null;
  /** Dauerhaftes Problem (z. B. fehlende Einstellungen) oder Grund einer automatischen Abmeldung, sonst `null`. */
  fehler: string | null;
  /** Nur Supabase-Modus. Wirft einen Fehler mit deutscher Meldung. */
  signIn?(email: string, password: string): Promise<void>;
  signOut(): void;
  /** Nur Demo-Modus: als anderer Demo-Benutzer weiterarbeiten. */
  switchTo?(userId: string): void;
}

export interface DemoSteuerung {
  users: readonly AuthUser[];
  /** Betreff der ersten Beispielanfrage (für den Rundgang); `null`, wenn es keine gibt. */
  beispielBetreff: string | null;
  /** Legt die Daten der Demo neu an (wie beim ersten Start); fertig, wenn das Promise erfüllt ist. */
  reset(): Promise<void>;
}

/** Quelle der Sitzung (Demo oder Supabase), gelesen per `useSyncExternalStore`. */
export interface SessionStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): Session;
  /** API-Client, der das Token dieser Sitzung mitschickt. */
  api: ApiClient;
  demo?: DemoSteuerung;
}

export const meFromUser = (user: AuthUser): Me => ({
  id: user.id,
  email: user.email,
  name: user.name,
  rolle: user.role,
});

/** Kleiner Beobachter-Speicher für eine Sitzung. */
export function createSnapshotStore(initial: Session) {
  let snapshot = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => snapshot,
    set(patch: Partial<Session>) {
      snapshot = { ...snapshot, ...patch };
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** Wird von `SessionProvider` (session-provider.tsx) gesetzt. */
export const SessionContext = createContext<SessionStore | null>(null);

function useStore(): SessionStore {
  const store = use(SessionContext);
  if (!store) throw new Error('SessionProvider fehlt.');
  return store;
}

export function useSession(): Session {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

export const useApi = (): ApiClient => useStore().api;

/** Steuerung der Demo (Benutzer, Zurücksetzen); `null` im Supabase-Modus. */
export const useDemo = (): DemoSteuerung | null => useStore().demo ?? null;
