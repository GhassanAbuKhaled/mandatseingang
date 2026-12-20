// Richtet alles für die lokale Entwicklung ein. Aufruf: npm run setup
// Mehrfach ausführbar. ACHTUNG: setzt die lokale Datenbank zurück (`supabase db reset`).
// Zeigt bei einem Fehler, was zu tun ist.
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { buildEnvAdmin, buildEnvLocal, parseStatusEnv, secretKeyWarning } from './lib/env.mjs';

const ok = (text) => console.log(`✓ ${text}`);

function fail(text, hint) {
  console.error(`✗ ${text}`);
  if (hint) console.error(`  ${hint}`);
  process.exit(1);
}

/** Führt einen Befehl aus; die Ausgabe erscheint nur, wenn er scheitert (oder `show` gesetzt ist). */
function run(command, args, { show = false } = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: show ? ['ignore', 'inherit', 'inherit'] : ['ignore', 'pipe', 'pipe'],
  });
  return result;
}

function runOrFail(label, command, args, hint, options) {
  const result = run(command, args, options);
  if (result.status !== 0) {
    if (!options?.show) process.stderr.write(`${result.stdout ?? ''}${result.stderr ?? ''}`);
    fail(`${label} ist fehlgeschlagen.`, hint);
  }
  return result;
}

// 1. Voraussetzungen: alles prüfen, dann alle Probleme auf einmal melden.
const problems = [];
// 24.2: `import.meta.main` (Skripte) gibt es erst ab dieser Version.
const [nodeMajor = 0, nodeMinor = 0] = process.versions.node.split('.').map(Number);
if (nodeMajor < 24 || (nodeMajor === 24 && nodeMinor < 2)) {
  problems.push([
    `Node ${process.versions.node} ist zu alt (benötigt: 24.2 oder neuer).`,
    'Installieren Sie Node 24 (https://nodejs.org) oder wechseln Sie mit `nvm install 24`.',
  ]);
}
if (run('docker', ['info']).status !== 0) {
  problems.push([
    'Docker läuft nicht (oder ist nicht installiert).',
    'Starten Sie Docker Desktop und führen Sie `npm run setup` erneut aus.',
  ]);
}
if (run('supabase', ['--version']).status !== 0) {
  problems.push([
    'Die Supabase CLI wurde nicht gefunden.',
    'Installieren Sie sie, z. B. mit `brew install supabase/tap/supabase` (weitere Wege: https://supabase.com/docs/guides/cli).',
  ]);
}
if (problems.length > 0) {
  for (const [text, hint] of problems) console.error(`✗ ${text}\n  ${hint}`);
  process.exit(1);
}
ok('Node, Docker und Supabase CLI gefunden');

// 2. Abhängigkeiten und lokales Supabase.
runOrFail('`npm install`', 'npm', ['install'], 'Prüfen Sie die Netzwerkverbindung.');
runOrFail(
  '`supabase start`',
  'supabase',
  ['start'],
  'Läuft ein anderes Supabase auf denselben Ports (55431 bis 55434)? Beenden Sie es mit `supabase stop`.',
);
ok('Supabase lokal gestartet');

// 3. Zugangsdaten für das lokale Supabase in .env.local (API, Web) und .env.admin.local (geheimer Schlüssel nur für
// Seed und Tests); beide nicht eingecheckt.
const status = runOrFail('`supabase status`', 'supabase', ['status', '-o', 'env'], undefined);
const statusValues = parseStatusEnv(status.stdout);
// Beide Dateien nur für den Besitzer lesbar (0600), auch wenn sie schon existierten. Eigene Einträge
// in .env.local (z. B. ANTHROPIC_API_KEY) bleiben erhalten, geheime Supabase-Schlüssel nicht.
function writePrivate(file, content) {
  writeFileSync(file, content, { mode: 0o600 });
  chmodSync(file, 0o600);
}
const existingLocal = existsSync('.env.local') ? readFileSync('.env.local', 'utf8') : '';
writePrivate('.env.local', buildEnvLocal(statusValues, existingLocal));
const warning = secretKeyWarning(existingLocal);
if (warning) console.warn(`⚠ ${warning}`);
writePrivate('.env.admin.local', buildEnvAdmin(statusValues));

// 4. Datenbank neu aufbauen, Benutzer anlegen und die sieben Beispiele über die echte API einspielen.
console.log(
  'Hinweis: Setup setzt die lokale Datenbank zurück (`supabase db reset`); lokale Daten gehen verloren.',
);
runOrFail(
  '`supabase db reset`',
  'supabase',
  ['db', 'reset'],
  'Starten Sie es mit `supabase stop` und `npm run setup` neu.',
);
runOrFail(
  'Das Anlegen der Demo-Benutzer',
  process.execPath,
  ['--env-file=.env.local', '--env-file=.env.admin.local', 'scripts/seed-users.mjs'],
  undefined,
);
ok('Migrationen eingespielt, Benutzer und KI-Dienst angelegt');
runOrFail(
  'Das Einspielen der Beispiele',
  process.execPath,
  [
    '--import',
    'tsx',
    '--env-file=.env.local',
    '--env-file=.env.admin.local',
    'scripts/seed-beispiele.ts',
  ],
  'Einzeln wiederholen: `npm run seed:beispiele` (nach `supabase db reset` und scripts/seed-users.mjs).',
  { show: true },
);
ok('.env.local geschrieben (mit Stichtag und zufälligem Passwort des KI-Dienstes)');
ok('.env.admin.local geschrieben (geheimer Schlüssel, nur für Seed und Tests)');

console.log(`
Demo-Logins: mara · sven · paula
  E-Mail: <name>@musterkanzlei.test, Passwort: Demo-Passwort-2026 (nur lokal)

Als Nächstes:
  npm run dev
  → Web http://localhost:5173
  → API http://127.0.0.1:3000`);
