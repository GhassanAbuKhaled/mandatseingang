import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AuthUser } from '@plattform/auth';
import { createApp, createMemoryStore } from 'api';
import { describe, expect, it, vi } from 'vitest';
import { createSupabaseSession, type AuthClient } from '../src/lib/supabase-session.ts';
import { partner, renderApp } from './helpers.tsx';

const PASSWORT = 'richtiges-passwort';

/** Die echte Hono-App mit einem Anmelde-Anbieter, der feste Tokens kennt. */
function apiMit(tokens: Record<string, AuthUser | null>) {
  const app = createApp({
    auth: { authenticate: async (token) => tokens[token] ?? null },
    stores: createMemoryStore().forUser,
  });
  return (req: Request) => Promise.resolve(app.fetch(req));
}

type Sitzung = { access_token: string } | null;

function fakeAuth(options: { sitzung?: Sitzung; tokenFuer?: Record<string, string> } = {}) {
  const tokenFuer = options.tokenFuer ?? { 'paula@musterkanzlei.test': 'tok-partner' };
  const auth = {
    getSession: vi.fn(async () => ({ data: { session: options.sitzung ?? null }, error: null })),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    signInWithPassword: vi.fn(async ({ email, password }: { email: string; password: string }) => {
      const token = tokenFuer[email];
      if (password === 'netzwerk') {
        return {
          data: { session: null, user: null },
          error: new AuthRetryableFetchError('Failed to fetch', 0),
        };
      }
      if (!token || password !== PASSWORT) {
        return {
          data: { session: null, user: null },
          error: new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'),
        };
      }
      return { data: { session: { access_token: token }, user: {} }, error: null };
    }),
    signOut: vi.fn(async () => ({ error: null })),
  };
  return auth as typeof auth & AuthClient;
}

const bereit = async (store: ReturnType<typeof createSupabaseSession>) =>
  vi.waitFor(() => expect(store.getSnapshot().status).toBe('bereit'));

const ABGELAUFEN = 'Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich erneut an.';

/** Der Rückruf, den die Sitzung bei `onAuthStateChange` angemeldet hat. */
function authEreignis(auth: ReturnType<typeof fakeAuth>) {
  const calls = auth.onAuthStateChange.mock.calls as unknown as Array<
    [(event: string, session: unknown) => void]
  >;
  return calls[0]![0];
}

describe('Supabase-Sitzung', () => {
  it('startet ohne gespeicherte Sitzung abgemeldet', async () => {
    const store = createSupabaseSession({ auth: fakeAuth(), fetch: apiMit({}) });
    expect(store.getSnapshot()).toMatchObject({ mode: 'supabase', status: 'laden', me: null });
    await bereit(store);
    expect(store.getSnapshot().me).toBeNull();
  });

  it('stellt eine gespeicherte Sitzung über /api/me wieder her', async () => {
    const store = createSupabaseSession({
      auth: fakeAuth({ sitzung: { access_token: 'tok-partner' } }),
      fetch: apiMit({ 'tok-partner': partner }),
    });
    await bereit(store);
    expect(store.getSnapshot()).toMatchObject({ token: 'tok-partner', me: { rolle: 'partner' } });
  });

  it('meldet sich mit E-Mail und Passwort an', async () => {
    const store = createSupabaseSession({
      auth: fakeAuth(),
      fetch: apiMit({ 'tok-partner': partner }),
    });
    await bereit(store);
    await store.getSnapshot().signIn!('paula@musterkanzlei.test', PASSWORT);
    expect(store.getSnapshot().me).toMatchObject({
      email: 'paula@musterkanzlei.test',
      rolle: 'partner',
    });
  });

  it('meldet ein falsches Passwort auf Deutsch', async () => {
    const store = createSupabaseSession({ auth: fakeAuth(), fetch: apiMit({}) });
    await bereit(store);
    await expect(store.getSnapshot().signIn!('paula@musterkanzlei.test', 'falsch')).rejects.toThrow(
      'E-Mail-Adresse oder Passwort ist falsch.',
    );
    expect(store.getSnapshot().me).toBeNull();
  });

  it('meldet ein nicht erreichbares Supabase auf Deutsch', async () => {
    const store = createSupabaseSession({ auth: fakeAuth(), fetch: apiMit({}) });
    await bereit(store);
    const fehler = await store.getSnapshot().signIn!('paula@musterkanzlei.test', 'netzwerk').catch(
      (e: Error) => e,
    );
    expect((fehler as Error).message).toMatch(/Supabase ist nicht erreichbar/);
    // Wie `npm run setup`: die installierte Supabase CLI, nicht `npx`.
    expect((fehler as Error).message).toContain('Starten Sie es mit: supabase start');
  });

  it('meldet ein Konto ohne gültige Rolle ab', async () => {
    const auth = fakeAuth();
    const store = createSupabaseSession({ auth, fetch: apiMit({ 'tok-partner': null }) });
    await bereit(store);
    await expect(store.getSnapshot().signIn!('paula@musterkanzlei.test', PASSWORT)).rejects.toThrow(
      'Ihr Konto hat keine gültige Rolle. Melden Sie sich mit einem der Demo-Konten an.',
    );
    expect(auth.signOut).toHaveBeenCalled();
    expect(store.getSnapshot()).toMatchObject({ me: null, token: null });
  });

  it('meldet eine nicht erreichbare API auf Deutsch', async () => {
    const store = createSupabaseSession({
      auth: fakeAuth(),
      fetch: () => Promise.reject(new TypeError('Failed to fetch')),
    });
    await bereit(store);
    await expect(store.getSnapshot().signIn!('paula@musterkanzlei.test', PASSWORT)).rejects.toThrow(
      /Die API ist nicht erreichbar/,
    );
  });

  it('signOut leert me und meldet bei Supabase ab', async () => {
    const auth = fakeAuth({ sitzung: { access_token: 'tok-partner' } });
    const store = createSupabaseSession({ auth, fetch: apiMit({ 'tok-partner': partner }) });
    await bereit(store);
    store.getSnapshot().signOut();
    expect(store.getSnapshot()).toMatchObject({ me: null, token: null });
    expect(auth.signOut).toHaveBeenCalled();
  });

  it('meldet bei 401 der API während der Sitzung ab, mit deutschem Hinweis', async () => {
    const auth = fakeAuth({ sitzung: { access_token: 'tok-partner' } });
    const tokens: Record<string, AuthUser | null> = { 'tok-partner': partner };
    const store = createSupabaseSession({ auth, fetch: apiMit(tokens) });
    await bereit(store);
    expect(store.getSnapshot().me).not.toBeNull();

    tokens['tok-partner'] = null; // Token serverseitig ungültig (z. B. abgelaufen)
    const { response } = await store.api.GET('/me');
    expect(response.status).toBe(401);
    expect(store.getSnapshot()).toMatchObject({ me: null, token: null, fehler: ABGELAUFEN });
    expect(auth.signOut).toHaveBeenCalled();
  });

  it('ignoriert eine 401 für ein altes Token nach der Erneuerung', async () => {
    const auth = fakeAuth({ sitzung: { access_token: 'tok-alt' } });
    const tokens: Record<string, AuthUser | null> = { 'tok-alt': partner, 'tok-neu': partner };
    const store = createSupabaseSession({ auth, fetch: apiMit(tokens) });
    await bereit(store);
    authEreignis(auth)('TOKEN_REFRESHED', { access_token: 'tok-neu' });
    tokens['tok-alt'] = null;
    await store.api.GET('/me', { headers: { Authorization: 'Bearer tok-alt' } });
    expect(store.getSnapshot()).toMatchObject({ token: 'tok-neu', fehler: null });
    expect(store.getSnapshot().me).not.toBeNull();
  });

  it('nennt fehlende Supabase-Einstellungen', async () => {
    const store = createSupabaseSession({ url: '', key: '', fetch: apiMit({}) });
    await bereit(store);
    expect(store.getSnapshot().fehler).toMatch(/VITE_SUPABASE_URL/);
    await expect(store.getSnapshot().signIn!('a@b.de', 'x')).rejects.toThrow(/npm run setup/);
  });
});

describe('Sitzung in der Oberfläche (Supabase-Modus)', () => {
  it('zeigt nach einer 401 der API die Anmeldung mit Hinweis statt eines Ladefehlers', async () => {
    const tokens: Record<string, AuthUser | null> = { 'tok-partner': partner };
    const store = createSupabaseSession({
      auth: fakeAuth({ sitzung: { access_token: 'tok-partner' } }),
      fetch: apiMit(tokens),
    });
    renderApp('/', store);
    await screen.findByRole('heading', { name: 'Mandatseingang – im Aufbau', level: 1 });

    tokens['tok-partner'] = null;
    await act(() => store.api.GET('/me'));
    expect(await screen.findByRole('alert')).toHaveTextContent(ABGELAUFEN);
    expect(screen.getByRole('heading', { name: 'Anmelden', level: 1 })).toBeInTheDocument();
    expect(screen.queryByText(/konnten nicht geladen werden/)).not.toBeInTheDocument();
  });

  it('leert den Abfrage-Speicher, wenn ein anderer Tab abmeldet (SIGNED_OUT)', async () => {
    const auth = fakeAuth({ sitzung: { access_token: 'tok-partner' } });
    const store = createSupabaseSession({ auth, fetch: apiMit({ 'tok-partner': partner }) });
    const { queryClient } = renderApp('/', store);
    await screen.findByText('API läuft');
    expect(queryClient.getQueryCache().findAll({ queryKey: ['health'] })).not.toHaveLength(0);

    act(() => authEreignis(auth)('SIGNED_OUT', null));
    expect(await screen.findByRole('heading', { name: 'Anmelden', level: 1 })).toBeInTheDocument();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });
});

describe('Anmelden-Seite (Supabase-Modus)', () => {
  it('zeigt das Formular, meldet Fehler und öffnet nach der Anmeldung die Startseite', async () => {
    const user = userEvent.setup();
    const store = createSupabaseSession({
      auth: fakeAuth(),
      fetch: apiMit({ 'tok-partner': partner }),
    });
    renderApp('/', store);
    await screen.findByRole('heading', { name: 'Anmelden', level: 1 });

    await user.click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(screen.getByText('Bitte geben Sie Ihre E-Mail-Adresse ein.')).toBeInTheDocument();
    expect(screen.getByText('Bitte geben Sie Ihr Passwort ein.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('E-Mail-Adresse'), 'paula@musterkanzlei.test');
    await user.type(screen.getByLabelText('Passwort'), 'falsch');
    await user.click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'E-Mail-Adresse oder Passwort ist falsch.',
    );

    await user.clear(screen.getByLabelText('Passwort'));
    await user.type(screen.getByLabelText('Passwort'), PASSWORT);
    await user.click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(
      await screen.findByRole('heading', { name: 'Mandatseingang – im Aufbau', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('paula@musterkanzlei.test')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Abmelden' }));
    expect(await screen.findByRole('heading', { name: 'Anmelden', level: 1 })).toBeInTheDocument();
  });
});
