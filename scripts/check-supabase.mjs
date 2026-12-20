// Vorprüfung für `npm run dev`: Läuft Supabase unter SUPABASE_URL? Sonst Meldung und Exit-Code 1.
// (`tsx watch` selbst beendet sich nach einem Startfehler nicht, daher vorher prüfen.)
import { checkSupabase } from '../apps/api/src/supabase-check.ts';

const url = process.env.SUPABASE_URL;
if (!url) {
  console.error('SUPABASE_URL fehlt. Führen Sie `npm run setup` aus (schreibt .env.local).');
  process.exit(1);
}
const result = await checkSupabase(url);
if (!result.ok) {
  console.error(result.message);
  process.exit(1);
}
