// Legt im lokalen Supabase die Benutzer an oder bringt sie auf den Sollstand: die drei
// Demo-Benutzer, die Absender:innen der Beispiele, ihre Zeilen in `personen` und den technischen
// Benutzer `ki-dienst` (Rolle ki_dienst, Passwort aus KI_DIENST_PASSWORT).
// Mehrfach ausführbar. Aufruf: node --env-file=.env.local --env-file=.env.admin.local scripts/seed-users.mjs
import { createClient } from '@supabase/supabase-js';
import { KI_DIENST } from '../apps/api/src/auth/ki-dienst.ts';
import { DEMO_ANMELDUNGEN, DEMO_PERSONEN } from '../apps/api/src/domain/personen.ts';

/** Nur für das lokale Supabase. */
const DEMO_PASSWORT = 'Demo-Passwort-2026';

const url = process.env.SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const kiDienstPasswort = process.env.KI_DIENST_PASSWORT?.trim();
if (!url || !secretKey) {
  console.error(
    'SUPABASE_URL und SUPABASE_SECRET_KEY fehlen. Aufruf: node --env-file=.env.local --env-file=.env.admin.local scripts/seed-users.mjs',
  );
  process.exit(1);
}
if (!kiDienstPasswort) {
  console.error(
    'KI_DIENST_PASSWORT fehlt in .env.local. `npm run setup` erzeugt es (zufällig, nur lokal).',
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
const supabase = createClient(url, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const admin = supabase.auth.admin;

/** Benutzer anlegen oder aktualisieren (gleiche Kennung, gleiche E-Mail). */
async function sollstand({ id, email, role, name }, password) {
  const attributes = {
    email,
    password,
    email_confirm: true,
    app_metadata: { role },
    user_metadata: { name },
  };
  const existing = await admin.getUserById(id);
  if (existing.error && existing.error.status !== 404) fail(email, existing.error);
  const { error } = existing.data.user
    ? await admin.updateUserById(id, attributes)
    : await admin.createUser({ id, ...attributes });
  if (error) fail(email, error);
  console.log(`${existing.data.user ? 'aktualisiert' : 'angelegt'}: ${email} (${role})`);
}

// Demo-Benutzer (Rollenwechsler) und Absender:innen der Beispiele (stellen beim Seed ihre Anfragen).
for (const user of DEMO_ANMELDUNGEN) await sollstand(user, DEMO_PASSWORT);
await sollstand(KI_DIENST, kiDienstPasswort);

// Personen der App mit Firma; der KI-Dienst ist keine Person und steht nicht darin. Direkt nach
// `supabase db reset` lädt PostgREST noch sein Schema (PGRST002): kurz warten und erneut versuchen.
const personen = DEMO_PERSONEN.map(({ id, name, rolle, unternehmen }) => ({
  id,
  name,
  rolle,
  unternehmen,
}));
let { error } = await supabase.from('personen').upsert(personen);
for (let versuch = 1; error?.code === 'PGRST002' && versuch <= 10; versuch++) {
  await new Promise((r) => setTimeout(r, 1000));
  ({ error } = await supabase.from('personen').upsert(personen));
}
if (error) {
  console.error(`Personen konnten nicht gespeichert werden: ${error.message}`);
  process.exit(1);
}
console.log(`personen: ${DEMO_PERSONEN.length} Einträge auf dem Sollstand`);

function fail(email, error) {
  console.error(`Benutzer ${email} konnte nicht angelegt werden: ${error.message}`);
  process.exit(1);
}
