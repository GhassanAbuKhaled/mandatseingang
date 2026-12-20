import type { TestProject } from 'vitest/node';
import { DEMO_USERS } from '../../src/auth/demo-users.ts';
import {
  adminClient,
  DEMO_PASSWORT,
  signIn,
  supabaseEnv,
  TEST_USERS,
  type TokenName,
} from './supabase.ts';

// Läuft einmal vor allen Integrationstests: prüft, ob Supabase läuft, legt die Testbenutzer an und
// meldet alle Benutzer einmal an (die Anmeldung ist lokal auf 30 pro 5 Minuten begrenzt).
export default async function setup(project: TestProject) {
  const { url, publishableKey } = supabaseEnv();
  await assertReachable(url, publishableKey);

  const admin = adminClient();
  const removeTestUsers = async () => {
    for (const user of Object.values(TEST_USERS)) {
      const { error } = await admin.auth.admin.deleteUser(user.id);
      if (error && error.status !== 404) throw error;
    }
  };

  await removeTestUsers();
  try {
    for (const user of Object.values(TEST_USERS)) {
      const { error } = await admin.auth.admin.createUser({
        id: user.id,
        email: user.email,
        password: DEMO_PASSWORT,
        email_confirm: true,
        app_metadata: user.appMetadata,
        user_metadata: user.userMetadata,
      });
      if (error) throw new Error(`Testbenutzer ${user.email}: ${error.message}`);
    }

    const tokens: Partial<Record<TokenName, string>> = {};
    for (const user of DEMO_USERS) tokens[user.role] = await signIn(user.email);
    for (const [name, user] of Object.entries(TEST_USERS)) {
      tokens[name as keyof typeof TEST_USERS] = await signIn(user.email);
    }
    project.provide('supabaseTokens', tokens as Record<TokenName, string>);
  } catch (error) {
    // Scheitert die Vorbereitung, gibt es kein Teardown: Testbenutzer hier schon entfernen.
    await removeTestUsers();
    throw error;
  }

  return removeTestUsers;
}

async function assertReachable(url: string, publishableKey: string) {
  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: publishableKey },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) return;
  } catch {
    // unten mit Hinweis melden
  }
  throw new Error(
    `Supabase ist unter ${url} nicht erreichbar. Starten Sie es mit \`supabase start\`, ` +
      'dann `supabase db reset` und `node --env-file=.env.local --env-file=.env.admin.local scripts/seed-users.mjs`.',
  );
}
