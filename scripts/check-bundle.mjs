// Prüft ein gebautes Bundle auf Geheimnisse und auf Server-Code. Aufruf: node scripts/check-bundle.mjs <Verzeichnis>
// Exit 1 mit „Datei: Muster“ je Fund, sonst 0. Läuft in der CI nach `npm run build:demo` (Job `check`).
// Bewusst keine Treffer auf das bloße Literal `sb_secret_`: supabase-js enthält es für die Formatprüfung
// des Schlüssels. Gesucht wird nach echten Schlüsselwerten.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Muster mit Name für die Ausgabe. */
const MUSTER = [
  ['sb_secret_[A-Za-z0-9_-]{20,}', /sb_secret_[A-Za-z0-9_-]{20,}/],
  ['sk-ant-[A-Za-z0-9_-]{20,}', /sk-ant-[A-Za-z0-9_-]{20,}/],
  ['-----BEGIN', /-----BEGIN/],
  ['"role":"service_role"', /["']?role["']?\s*:\s*["']service_role["']/],
  // Server-Code gehört nicht in den Browser: Anthropic-SDK und OpenAI-kompatibler Anbieter.
  ['api.anthropic.com (Anthropic-SDK im Bundle)', /api\.anthropic\.com/],
  ['chat/completions (OpenAI-kompatibler Anbieter im Bundle)', /chat\/completions/],
];

/** Alle JWT-förmigen Zeichenketten, deren Nutzlast die Rolle service_role enthält. */
function serviceRoleJwt(text) {
  for (const m of text.matchAll(/eyJ[A-Za-z0-9_-]{5,}\.(eyJ[A-Za-z0-9_-]{5,})\.[A-Za-z0-9_-]*/g)) {
    try {
      const nutzlast = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'));
      if (nutzlast?.role === 'service_role') return true;
    } catch {
      // keine gültige Nutzlast: kein JWT
    }
  }
  return false;
}

function dateien(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((eintrag) => {
    const pfad = join(dir, eintrag.name);
    return eintrag.isDirectory() ? dateien(pfad) : [pfad];
  });
}

/**
 * @param {string} dir
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ datei: string, muster: string }[]}
 */
export function pruefeBundle(dir, env = process.env) {
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`Verzeichnis nicht gefunden: ${dir}`);
  }
  const alle = dateien(dir);
  if (alle.length === 0) throw new Error(`Verzeichnis ist leer: ${dir}`);
  // Den echten Wert nie ausgeben, nur den Namen der Variable.
  const geheimnisse = ['SUPABASE_SECRET_KEY', 'ANTHROPIC_API_KEY', 'KI_DIENST_PASSWORT']
    .map((name) => [name, env[name]])
    .filter(([, wert]) => typeof wert === 'string' && wert.length >= 8);
  const funde = [];
  for (const pfad of alle) {
    const text = readFileSync(pfad, 'latin1');
    const datei = relative(dir, pfad);
    for (const [name, regex] of MUSTER) if (regex.test(text)) funde.push({ datei, muster: name });
    if (serviceRoleJwt(text)) funde.push({ datei, muster: 'JWT mit role service_role' });
    for (const [name, wert] of geheimnisse) {
      if (text.includes(wert)) funde.push({ datei, muster: `Wert von ${name}` });
    }
  }
  return funde;
}

if (import.meta.main) {
  const dir = process.argv[2];
  if (!dir) {
    console.error('Aufruf: node scripts/check-bundle.mjs <Verzeichnis>');
    process.exit(1);
  }
  try {
    const funde = pruefeBundle(dir);
    if (funde.length > 0) {
      for (const { datei, muster } of funde) console.error(`✗ ${datei}: ${muster}`);
      console.error(`Bundle-Prüfung fehlgeschlagen: ${funde.length} Fund(e) in ${dir}.`);
      process.exit(1);
    }
    console.log(`✓ Bundle sauber: keine Geheimnisse und kein Server-Code in ${dir}.`);
  } catch (error) {
    console.error(`✗ ${error.message}`);
    process.exit(1);
  }
}
