// Legt die drei Demo-Benutzer im lokalen Supabase an oder bringt sie auf den Sollstand.
// Mehrfach ausführbar. Aufruf: node --env-file=.env.local --env-file=.env.admin.local scripts/seed-users.mjs
import { createClient } from '@supabase/supabase-js';
import { DEMO_USERS } from '../apps/api/src/auth/demo-users.ts';

/** Nur für das lokale Supabase. */
const DEMO_PASSWORT = 'Demo-Passwort-2026';

const url = process.env.SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !secretKey) {
  console.error(
    'SUPABASE_URL und SUPABASE_SECRET_KEY fehlen. Aufruf: node --env-file=.env.local --env-file=.env.admin.local scripts/seed-users.mjs',
  );
  process.exit(1);
}

let hostname;
try {
  hostname = new URL(url).hostname;
} catch {
  console.error(`SUPABASE_URL ist keine gültige Adresse: ${url}`);
  process.exit(1);
}

// Das Demo-Passwort steht im Repository: Gegen ein anderes als das lokale Supabase nie ausführen.
if (!['127.0.0.1', 'localhost'].includes(hostname)) {
  console.error(
    `Abgebrochen: SUPABASE_URL zeigt auf ${hostname}. Die Demo-Benutzer mit öffentlichem Passwort dürfen nur im lokalen Supabase (127.0.0.1 oder localhost) angelegt werden.`,
  );
  process.exit(1);
}

// Der geheime Schlüssel bleibt in diesem Skript: Er umgeht RLS und gehört nie in API oder Browser.
const admin = createClient(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
}).auth.admin;

for (const user of DEMO_USERS) {
  const attributes = {
    email: user.email,
    password: DEMO_PASSWORT,
    email_confirm: true,
    app_metadata: { role: user.role },
    user_metadata: { name: user.name },
  };

  const existing = await admin.getUserById(user.id);
  if (existing.error && existing.error.status !== 404) fail(user, existing.error);

  const { error } = existing.data.user
    ? await admin.updateUserById(user.id, attributes)
    : await admin.createUser({ id: user.id, ...attributes });
  if (error) fail(user, error);

  console.log(`${existing.data.user ? 'aktualisiert' : 'angelegt'}: ${user.email} (${user.role})`);
}

function fail(user, error) {
  console.error(`Demo-Benutzer ${user.email} konnte nicht angelegt werden: ${error.message}`);
  process.exit(1);
}
