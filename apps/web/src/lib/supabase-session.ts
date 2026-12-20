import {
  createClient,
  isAuthApiError,
  isAuthRetryableFetchError,
  type SupabaseClient,
} from '@supabase/supabase-js';
import { createApiClient } from './api.ts';
import { createSnapshotStore, type Me, type SessionStore } from './session.ts';

/** Der Teil von Supabase Auth, den die Sitzung braucht (in Tests ersetzbar). */
export type AuthClient = Pick<
  SupabaseClient['auth'],
  'getSession' | 'onAuthStateChange' | 'signInWithPassword' | 'signOut'
>;

export interface SupabaseSessionOptions {
  auth?: AuthClient;
  /** `fetch` für die eigene API (Standard: global, im Dev-Server per Proxy auf Port 3000). */
  fetch?: (req: Request) => Promise<Response>;
  url?: string;
  key?: string;
}

const MELDUNG = {
  nichtEingerichtet:
    'Supabase ist nicht eingerichtet: VITE_SUPABASE_URL und VITE_SUPABASE_PUBLISHABLE_KEY fehlen in .env.local. Führen Sie npm run setup aus.',
  falscheDaten: 'E-Mail-Adresse oder Passwort ist falsch.',
  supabaseWeg:
    'Supabase ist nicht erreichbar. Läuft das lokale Supabase? Starten Sie es mit: npx supabase start',
  keineRolle: 'Ihr Konto hat keine gültige Rolle. Melden Sie sich mit einem der Demo-Konten an.',
  apiWeg: 'Die API ist nicht erreichbar. Läuft npm run dev?',
  abgelaufen: 'Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich erneut an.',
  unbekannt: 'Die Anmeldung ist fehlgeschlagen. Bitte versuchen Sie es erneut.',
} as const;

function anmeldeMeldung(error: unknown): string {
  if (isAuthRetryableFetchError(error)) return MELDUNG.supabaseWeg;
  if (isAuthApiError(error) && (error.code === 'invalid_credentials' || error.status === 400)) {
    return MELDUNG.falscheDaten;
  }
  return MELDUNG.unbekannt;
}

/**
 * Anmeldung über Supabase Auth (E-Mail und Passwort). Wer angemeldet ist und welche Rolle gilt,
 * sagt danach die eigene API (`GET /api/me`) – dieselbe Prüfung wie bei jeder anderen Anfrage.
 */
export function createSupabaseSession(options: SupabaseSessionOptions = {}): SessionStore {
  const url = options.url ?? import.meta.env.VITE_SUPABASE_URL ?? '';
  const key = options.key ?? import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';
  const auth: AuthClient | null = options.auth ?? (url && key ? createClient(url, key).auth : null);

  const store = createSnapshotStore({
    mode: 'supabase',
    status: 'laden',
    me: null,
    token: null,
    fehler: auth ? null : MELDUNG.nichtEingerichtet,
    signIn,
    signOut,
  });
  const apiFetch = options.fetch ?? ((req: Request) => globalThis.fetch(req));
  const api = createApiClient({
    fetch: async (req) => {
      const response = await apiFetch(req);
      if (response.status === 401) abgelaufen(req);
      return response;
    },
    getToken: () => store.get().token,
  });

  /**
   * Die API lehnt das Token der laufenden Sitzung ab (abgelaufen, widerrufen): abmelden und das
   * auf der Anmeldeseite sagen, statt die Seite mit einem Ladefehler stehen zu lassen. Anfragen
   * ohne Sitzung (Anmeldung, Wiederherstellung) oder mit einem älteren Token zählen nicht.
   */
  function abgelaufen(req: Request): void {
    const { me, token } = store.get();
    if (!me || !token || req.headers.get('Authorization') !== `Bearer ${token}`) return;
    store.set({ me: null, token: null, fehler: MELDUNG.abgelaufen });
    void auth?.signOut().catch(() => undefined);
  }

  /** Fragt die API, wer zu diesem Token gehört. Wirft mit deutscher Meldung. */
  async function ladeMe(token: string): Promise<Me> {
    const result = await api
      .GET('/me', { headers: { Authorization: `Bearer ${token}` } })
      .catch(() => null);
    if (!result) throw new Error(MELDUNG.apiWeg);
    if (result.data) return result.data;
    if (result.response.status === 401) throw new Error(MELDUNG.keineRolle);
    throw new Error(`${MELDUNG.apiWeg} (Status ${result.response.status})`);
  }

  async function signIn(email: string, password: string): Promise<void> {
    if (!auth) throw new Error(MELDUNG.nichtEingerichtet);
    const { data, error } = await auth.signInWithPassword({ email, password });
    if (error || !data.session) throw new Error(anmeldeMeldung(error));
    try {
      const me = await ladeMe(data.session.access_token);
      store.set({ me, token: data.session.access_token, fehler: null });
    } catch (fehler) {
      void auth.signOut().catch(() => undefined);
      store.set({ me: null, token: null });
      throw fehler;
    }
  }

  function signOut(): void {
    store.set({ me: null, token: null });
    void auth?.signOut().catch(() => undefined);
  }

  async function wiederherstellen(client: AuthClient): Promise<void> {
    try {
      const { data } = await client.getSession();
      const token = data.session?.access_token;
      if (token) store.set({ me: await ladeMe(token), token });
    } catch (fehler) {
      const meldung = (fehler as Error).message;
      if (meldung === MELDUNG.keineRolle) void client.signOut().catch(() => undefined);
      store.set({ me: null, token: null, fehler: meldung });
    } finally {
      store.set({ status: 'bereit' });
    }
  }

  if (auth) {
    // Supabase erneuert das Token selbst; abgemeldet (auch in einem anderen Tab) heißt abgemeldet.
    auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') store.set({ me: null, token: null });
      else if (event === 'TOKEN_REFRESHED' && session && store.get().me) {
        store.set({ token: session.access_token });
      }
    });
    void wiederherstellen(auth);
  } else {
    store.set({ status: 'bereit' });
  }

  return { subscribe: store.subscribe, getSnapshot: store.get, api };
}
