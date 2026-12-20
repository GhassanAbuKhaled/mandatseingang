import { QueryClient } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { DEMO_USERS } from 'api';
import { createMemoryRouter } from 'react-router';
import { App } from '../src/app.tsx';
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
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return {
    ...render(<App store={store} router={router} queryClient={queryClient} />),
    router,
    queryClient,
  };
}
