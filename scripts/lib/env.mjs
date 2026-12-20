// Reine Hilfsfunktionen für scripts/setup.mjs (ohne Seiteneffekte, damit sie testbar sind).

/**
 * Liest die Ausgabe von `supabase status -o env`: Zeilen `NAME="Wert"`. Anführungszeichen werden
 * entfernt; Leerzeilen, Kommentare und Zeilen ohne `=` werden übersprungen.
 * @param {string} text
 * @returns {Record<string, string>}
 */
export function parseStatusEnv(text) {
  /** @type {Record<string, string>} */
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (!match) continue;
    const raw = (match[2] ?? '').trim();
    values[match[1] ?? ''] = /^"(.*)"$/.exec(raw)?.[1] ?? raw;
  }
  return values;
}

/** Schlüssel, die `buildEnvLocal` selbst aus dem Supabase-Status setzt. */
const MANAGED_KEYS = [
  'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
];

/**
 * Geheime Supabase-Schlüssel (umgehen RLS). Sie gehören nur in `.env.admin.local`; `buildEnvLocal`
 * entfernt sie aus einer alten `.env.local`, denn diese Datei lädt der API-Prozess.
 */
const SECRET_KEYS = ['SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];

/** @param {string} line */
const keyOf = (line) => /^\s*([A-Za-z_][A-Za-z0-9_]*)=/.exec(line)?.[1];

/**
 * Warnung für `npm run setup`, wenn der bisherige Inhalt von `.env.local` geheime Schlüssel
 * enthielt (die `buildEnvLocal` entfernt); sonst `null`. Nennt nur die Namen, nie die Werte.
 * @param {string} existing
 * @returns {string | null}
 */
export function secretKeyWarning(existing) {
  const found = SECRET_KEYS.filter((key) =>
    existing.split(/\r?\n/).some((line) => keyOf(line) === key),
  );
  if (found.length === 0) return null;
  return `.env.local enthielt ${found.join(', ')}. Der Eintrag wurde entfernt: Der geheime Schlüssel steht nur in .env.admin.local, die API lädt ihn nicht.`;
}

/**
 * Baut den Inhalt von `.env.local` (API und Web) aus dem Status des lokalen Supabase.
 * Der geheime Schlüssel steht bewusst nicht darin: Der API-Prozess lädt diese Datei.
 * Zeilen `NAME=Wert` des bisherigen Inhalts (`existing`) mit anderen Schlüsseln, z. B.
 * `ANTHROPIC_API_KEY` oder `AI_PROVIDER`, bleiben erhalten; geheime Schlüssel
 * (`SUPABASE_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) werden entfernt.
 * @param {Record<string, string>} status
 * @param {string} [existing]
 * @returns {string}
 */
export function buildEnvLocal(status, existing = '') {
  const missing = ['API_URL', 'PUBLISHABLE_KEY'].filter((name) => !status[name]);
  if (missing.length > 0) {
    throw new Error(`Im Status von Supabase fehlen: ${missing.join(', ')}`);
  }
  const url = status.API_URL;
  const publishableKey = status.PUBLISHABLE_KEY;
  const kept = existing.split(/\r?\n/).filter((line) => {
    const name = keyOf(line);
    return name !== undefined && !MANAGED_KEYS.includes(name) && !SECRET_KEYS.includes(name);
  });
  const hasProvider = kept.some((line) => /^\s*AI_PROVIDER=/.test(line));
  return [
    '# Lokal, nicht einchecken. Erzeugt von `npm run setup` aus `supabase status -o env`.',
    '# Achtung: `npm run setup` setzt die lokale Datenbank zurück (`supabase db reset`).',
    '# Eigene Einträge (z. B. ANTHROPIC_API_KEY, AI_PROVIDER) bleiben beim erneuten Setup erhalten.',
    `SUPABASE_URL=${url}`,
    `SUPABASE_PUBLISHABLE_KEY=${publishableKey}`,
    `VITE_SUPABASE_URL=${url}`,
    `VITE_SUPABASE_PUBLISHABLE_KEY=${publishableKey}`,
    ...(hasProvider ? [] : ['AI_PROVIDER=mock']),
    ...kept,
    '',
  ].join('\n');
}

/**
 * Baut den Inhalt von `.env.admin.local`: nur der geheime Schlüssel (umgeht RLS). Ihn laden nur
 * `scripts/seed-users.mjs` und die Integrationstests, nie die API.
 * @param {Record<string, string>} status
 * @returns {string}
 */
export function buildEnvAdmin(status) {
  if (!status.SECRET_KEY) throw new Error('Im Status von Supabase fehlt: SECRET_KEY');
  return [
    '# Lokal, nicht einchecken. Geheimer Schlüssel nur für Seed-Skript und Integrationstests.',
    `SUPABASE_SECRET_KEY=${status.SECRET_KEY}`,
    '',
  ].join('\n');
}
