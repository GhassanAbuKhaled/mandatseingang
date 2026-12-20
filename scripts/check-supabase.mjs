// Vorprüfung für `npm run dev`: Ist die Konfiguration gültig und läuft Supabase unter SUPABASE_URL?
// Sonst Meldung und Exit-Code 1.
// (`tsx watch` selbst beendet sich nach einem Startfehler nicht, daher vorher prüfen.)
import { loadConfig } from '../apps/api/src/config.ts';
import { checkSupabase } from '../apps/api/src/supabase-check.ts';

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
