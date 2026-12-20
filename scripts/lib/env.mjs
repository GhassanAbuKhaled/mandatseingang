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

/**
 * Baut den Inhalt von `.env.local` aus dem Status des lokalen Supabase.
 * @param {Record<string, string>} status
 * @returns {string}
 */
export function buildEnvLocal(status) {
  const missing = ['API_URL', 'PUBLISHABLE_KEY', 'SECRET_KEY'].filter((name) => !status[name]);
  if (missing.length > 0) {
    throw new Error(`Im Status von Supabase fehlen: ${missing.join(', ')}`);
  }
  const url = status.API_URL;
  const publishableKey = status.PUBLISHABLE_KEY;
  return [
    '# Lokal, nicht einchecken. Erzeugt von `npm run setup` aus `supabase status -o env`.',
    `SUPABASE_URL=${url}`,
    `SUPABASE_PUBLISHABLE_KEY=${publishableKey}`,
    `SUPABASE_SECRET_KEY=${status.SECRET_KEY}`,
    `VITE_SUPABASE_URL=${url}`,
    `VITE_SUPABASE_PUBLISHABLE_KEY=${publishableKey}`,
    'AI_PROVIDER=mock',
    '',
  ].join('\n');
}
