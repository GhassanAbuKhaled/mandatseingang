// Vorprüfung für `npm run dev`: Gibt es .env.local, ist die Konfiguration gültig und läuft Supabase
// unter SUPABASE_URL? Sonst Meldung und Exit-Code 1.
// (`tsx watch` selbst beendet sich nach einem Startfehler nicht, daher vorher prüfen.)
// Aufruf mit `--env-file-if-exists=.env.local`, damit Node ohne die Datei nicht vor dieser Meldung abbricht.
import { existsSync } from 'node:fs';
import { loadConfig } from '../apps/api/src/config.ts';
import { checkSupabase } from '../apps/api/src/supabase-check.ts';

if (!existsSync('.env.local')) {
  console.error(
    'Zuerst `npm run setup` ausführen: .env.local fehlt (das Setup schreibt sie und startet Supabase).',
  );
  process.exit(1);
}

let config;
try {
  config = loadConfig(process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
const result = await checkSupabase(config.supabaseUrl);
if (!result.ok) {
  console.error(result.message);
  process.exit(1);
}
