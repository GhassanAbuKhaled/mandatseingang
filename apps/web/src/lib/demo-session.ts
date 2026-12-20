import { createApiClient } from './api.ts';
import { createDemoBackend, type DemoBackend } from './demo-backend.ts';
import { createSnapshotStore, meFromUser, type SessionStore } from './session.ts';

/**
 * Anmeldung im Demo-Modus: kein Passwort, der Rollenwechsel wählt einen Demo-Benutzer. Das Token
 * `demo:<id>` prüft die Hono-App wie ein echtes. Die Demo startet als Partner (sieht alles).
 */
export function createDemoSession(backend: DemoBackend = createDemoBackend()): SessionStore {
  const tokenFor = (id: string) => `demo:${id}`;
  const start = backend.users.find((u) => u.role === 'partner') ?? backend.users[0];

  const store = createSnapshotStore({
    mode: 'demo',
    status: 'bereit',
    me: start ? meFromUser(start) : null,
    token: start ? tokenFor(start.id) : null,
    fehler: null,
    signOut: () => store.set({ me: null, token: null }),
    switchTo: (userId) => {
      const user = backend.users.find((u) => u.id === userId);
      if (user) store.set({ me: meFromUser(user), token: tokenFor(user.id) });
    },
  });

  return {
    subscribe: store.subscribe,
    getSnapshot: store.get,
    api: createApiClient({ fetch: backend.fetch, getToken: () => store.get().token }),
    demo: { users: backend.users, reset: backend.reset, beispielBetreff: backend.beispielBetreff },
  };
}
