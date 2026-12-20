import { QueryClient } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { StrictMode } from 'react';
import { DEMO_USERS } from 'api';
import { createMemoryRouter } from 'react-router';
import { App } from '../src/app.tsx';
import { createApiClient } from '../src/lib/api.ts';
import { routes } from '../src/routes.tsx';
import { createDemoBackend, type DemoBackend } from '../src/lib/demo-backend.ts';
import { createDemoSession } from '../src/lib/demo-session.ts';
import type { SessionStore } from '../src/lib/session.ts';

/** Storage im Arbeitsspeicher (wie localStorage), damit Tests sich nichts teilen. */
export function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
}

const byRole = (role: string) => {
  const user = DEMO_USERS.find((u) => u.role === role);
  if (!user) throw new Error(`Kein Demo-Benutzer mit Rolle ${role}`);
  return user;
};
export const mandant = byRole('mandant');
export const sachbearbeitung = byRole('sachbearbeitung');
export const partner = byRole('partner');

/** Demo-Backend, das jede Anfrage mitschreibt. */
export function recordingBackend(storage: Storage = memoryStorage()) {
  const backend = createDemoBackend(storage);
  const requests: Request[] = [];
  const recording: DemoBackend = {
    ...backend,
    fetch: (req) => {
      requests.push(req.clone());
      return backend.fetch(req);
    },
  };
  return { backend: recording, requests };
}

export function renderApp(
  path: string,
  store: SessionStore = createDemoSession(recordingBackend().backend),
  { strict = false }: { strict?: boolean } = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const app = <App store={store} router={router} queryClient={queryClient} />;
  return {
    ...render(strict ? <StrictMode>{app}</StrictMode> : app),
    router,
    queryClient,
  };
}

/** Demo-Sitzung, die schon als `user` angemeldet ist. */
export function sitzungAls(backend: DemoBackend, user: { id: string }): SessionStore {
  const store = createDemoSession(backend);
  store.getSnapshot().switchTo?.(user.id);
  return store;
}

/** API-Client als eine Person (Demo-Token), z. B. um eine parallele Entscheidung nachzustellen. */
export const apiAls = (backend: DemoBackend, user: { id: string }) =>
  createApiClient({ fetch: backend.fetch, getToken: () => `demo:${user.id}` });

/** id einer Beispielanfrage über die echte API (Kanzlei-Sicht), gesucht nach dem Betreff. */
export async function idVon(backend: DemoBackend, betreff: string): Promise<string> {
  const { data } = await apiAls(backend, partner).GET('/anfragen');
  const eintrag = data?.eintraege.find((e) => e.betreff === betreff);
  if (!eintrag) throw new Error(`Keine Anfrage mit Betreff „${betreff}“`);
  return eintrag.id;
}

/**
 * Backend, dessen JSON-Antworten `patch` ersetzen kann (Rückgabe `undefined` = unverändert), um
 * seltene Zustände zu zeigen, die die Beispiele nicht haben (z. B. eine ungültige Triage).
 */
export function patchBackend(
  backend: DemoBackend,
  patch: (req: Request, json: unknown) => unknown,
): DemoBackend {
  return {
    ...backend,
    fetch: async (req) => {
      const res = await backend.fetch(req);
      if (!res.headers.get('content-type')?.includes('json')) return res;
      const neu = patch(req, await res.clone().json());
      return neu === undefined
        ? res
        : new Response(JSON.stringify(neu), { status: res.status, headers: res.headers });
    },
  };
}

/** Pfad und Methode einer Anfrage, z. B. `GET /api/anfragen`. */
export const route = (req: Request) => `${req.method} ${new URL(req.url).pathname}`;
