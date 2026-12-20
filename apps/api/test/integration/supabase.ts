import { createClient } from '@supabase/supabase-js';

/** Wie in scripts/seed-users.mjs. Nur für das lokale Supabase. */
export const DEMO_PASSWORT = 'Demo-Passwort-2026';

/** Testbenutzer, die global-setup.ts für einen Lauf anlegt und danach wieder löscht. */
export const TEST_USERS = {
  // Hat sich selbst eine Rolle in user_metadata geschrieben (darf jeder Benutzer): zählt nicht.
  ohneRolle: {
    id: '00000000-0000-4000-8000-0000000000f1',
    email: 'ohne-rolle@musterkanzlei.test',
    appMetadata: {},
    userMetadata: { name: 'Ohne Rolle', role: 'partner' },
  },
  unbekannteRolle: {
    id: '00000000-0000-4000-8000-0000000000f2',
    email: 'unbekannte-rolle@musterkanzlei.test',
    appMetadata: { role: 'chef' },
    userMetadata: { name: 'Unbekannte Rolle' },
  },
  // Technischer Benutzer wie `ki-dienst@musterkanzlei.test` (Rolle `ki_dienst`): darf nur Triagen
  // einfügen; die API lehnt sein Token ab (keine Rolle der App).
  kiDienst: {
    id: '00000000-0000-4000-8000-0000000000f3',
    email: 'ki-dienst-test@musterkanzlei.test',
    appMetadata: { role: 'ki_dienst' },
    userMetadata: { name: 'KI-Dienst (Test)' },
  },
} as const;

export type TokenName = 'mandant' | 'sachbearbeitung' | 'partner' | keyof typeof TEST_USERS;

declare module 'vitest' {
  export interface ProvidedContext {
    /** Access Tokens (JWT) aus einer echten Anmeldung, je Benutzer. */
    supabaseTokens: Record<TokenName, string>;
  }
}

export function supabaseEnv() {
  const url = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !publishableKey || !secretKey) {
    throw new Error(
      'Die Integrationstests brauchen SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY und SUPABASE_SECRET_KEY ' +
        'in `.env.local` und `.env.admin.local` (beide schreibt `npm run setup`). Starten Sie Supabase mit `supabase start` und übernehmen Sie die Werte ' +
        'aus `supabase status -o env` (API_URL, PUBLISHABLE_KEY, SECRET_KEY).',
    );
  }
  return { url, publishableKey, secretKey };
}

const ohneSitzung = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

/** Direkter Tabellenzugriff mit der Sitzung eines Benutzers: RLS greift. */
export function userClient(token: string) {
  const { url, publishableKey } = supabaseEnv();
  return createClient(url, publishableKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: ohneSitzung,
  });
}

/** Ohne Anmeldung (Rolle `anon`). */
export function anonClient() {
  const { url, publishableKey } = supabaseEnv();
  return createClient(url, publishableKey, { auth: ohneSitzung });
}

/** Mit dem geheimen Schlüssel: umgeht RLS. Nur zum Vorbereiten und Aufräumen in Tests. */
export function adminClient() {
  const { url, secretKey } = supabaseEnv();
  return createClient(url, secretKey, { auth: ohneSitzung });
}

export async function signIn(email: string): Promise<string> {
  const { data, error } = await anonClient().auth.signInWithPassword({
    email,
    password: DEMO_PASSWORT,
  });
  if (error || !data.session) {
    throw new Error(
      `Anmeldung als ${email} fehlgeschlagen (${error?.message ?? 'keine Sitzung'}). ` +
        'Legen Sie die Demo-Benutzer an: `node --env-file=.env.local --env-file=.env.admin.local scripts/seed-users.mjs`.',
    );
  }
  return data.session.access_token;
}

/** Ändert die Payload eines JWT, ohne neu zu signieren (für Fälschungstests). */
export function tamper(token: string, change: (payload: Record<string, unknown>) => void): string {
  const [header, payload, signature] = token.split('.');
  const claims = JSON.parse(Buffer.from(payload!, 'base64url').toString('utf8')) as Record<
    string,
    unknown
  >;
  change(claims);
  return [header, Buffer.from(JSON.stringify(claims)).toString('base64url'), signature].join('.');
}
