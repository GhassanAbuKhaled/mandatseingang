// Füllt das lokale Supabase mit den sieben Beispielen aus dem Entwurf – über die echte API
// (`createApp` mit den Supabase-Adaptern) und in derselben Reihenfolge wie die Browser-Demo
// (`apps/api/src/domain/seed.ts`): jede Anfrage als ihre Absender:in mit echtem Token, die Triage
// über den KI-Dienst, Öffnen und Entscheiden als Sven und Paula. Danach setzt das Skript die Zeiten
// auf die Zeiten des Seeds (Eingang, Öffnen, Entscheidung).
// Aufruf: npm run seed:beispiele (nach scripts/seed-users.mjs). Überspringt, wenn es Anfragen gibt.
// Der geheime Schlüssel (.env.admin.local) dient nur dem Nachsehen und dem Rückdatieren.
import { resolve } from 'node:path';
import { Bm25Retriever } from '@plattform/ai';
import { loadPassages } from '@plattform/ai/node';
import { createClient } from '@supabase/supabase-js';
import { createAiProvider } from '../apps/api/src/ai.ts';
import { KI_DIENST } from '../apps/api/src/auth/ki-dienst.ts';
import { createSupabaseAuth } from '../apps/api/src/auth/supabase.ts';
import { loadConfig, type Config } from '../apps/api/src/config.ts';
import { AUFNAHMEN } from '../apps/api/src/domain/aufnahmen.ts';
import { DEMO_ANMELDUNGEN } from '../apps/api/src/domain/personen.ts';
import { SEED_AKTIONEN, seedBeispiele, type SeedAnfrage } from '../apps/api/src/domain/seed.ts';
import { DEMO_STICHTAG, heuteAus, kalendertag } from '../apps/api/src/domain/stichtag.ts';
import { createApp } from '../apps/api/src/index.ts';
import {
  createSupabaseKiDienst,
  createSupabaseStores,
  kiDienstAnmeldung,
} from '../apps/api/src/store/supabase.ts';

/** Wie in scripts/seed-users.mjs. Nur für das lokale Supabase. */
const DEMO_PASSWORT = 'Demo-Passwort-2026';
const WISSEN = resolve(import.meta.dirname, '../wissen');
const OHNE_SITZUNG = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

function abbrechen(text: string): never {
  console.error(`✗ ${text}`);
  process.exit(1);
}

let config: Config;
try {
  config = loadConfig(process.env);
} catch (error) {
  abbrechen(error instanceof Error ? error.message : String(error));
}
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!secretKey)
  abbrechen('SUPABASE_SECRET_KEY fehlt (.env.admin.local, schreibt `npm run setup`).');
if (!['127.0.0.1', 'localhost'].includes(new URL(config.supabaseUrl).hostname)) {
  abbrechen(
    `SUPABASE_URL zeigt auf ${new URL(config.supabaseUrl).hostname}. Beispiele mit öffentlichem Demo-Passwort nur im lokalen Supabase.`,
  );
}
const kiDienstPasswort = config.kiDienstPasswort;
if (!kiDienstPasswort) abbrechen('KI_DIENST_PASSWORT fehlt in .env.local (`npm run setup`).');

const admin = createClient(config.supabaseUrl, secretKey, { auth: OHNE_SITZUNG });
const vorhanden = await admin.from('anfragen').select('*', { count: 'exact', head: true });
if (vorhanden.error) abbrechen(`Anfragen nicht lesbar: ${vorhanden.error.message}`);
if ((vorhanden.count ?? 0) > 0) {
  console.log(
    `Beispiele übersprungen: Es gibt schon ${vorhanden.count} Anfragen. Neu: \`npm run setup\` (setzt die lokale Datenbank zurück).`,
  );
  process.exit(0);
}

// KI wie konfiguriert, Standard: aufgezeichnete Antworten (Rückfall: Testmodus). Kostenpflichtige
// Anbieter nutzt der Seed nie: Er läuft bei jedem Setup, und die Beispiele sollen gleich bleiben.
const liveAnbieter = config.aiProvider === 'claude' || config.aiProvider === 'openai-compatible';
const anbieter = !process.env.AI_PROVIDER?.trim() || liveAnbieter ? 'recorded' : config.aiProvider;
if (liveAnbieter) {
  console.log(
    `Hinweis: Der Seed nutzt aufgezeichnete Antworten statt AI_PROVIDER=${config.aiProvider}.`,
  );
}
const heute = config.stichtag ? heuteAus(config.stichtag) : () => DEMO_STICHTAG;
const options = { url: config.supabaseUrl, publishableKey: config.supabasePublishableKey };
const app = createApp({
  auth: createSupabaseAuth(options),
  stores: createSupabaseStores(options),
  kiDienst: createSupabaseKiDienst(
    options,
    kiDienstAnmeldung(options, KI_DIENST.email, kiDienstPasswort),
  ),
  ai: createAiProvider({ ...config, aiProvider: anbieter }, AUFNAHMEN, heute),
  retriever: new Bm25Retriever(await loadPassages(WISSEN)),
  heute,
});

// Echte Anmeldung je Person (einmal), wie im Browser.
const anmeldung = createClient(options.url, options.publishableKey, { auth: OHNE_SITZUNG }).auth;
const tokens = new Map<string, string>();
async function token(personId: string): Promise<string> {
  const bekannt = tokens.get(personId);
  if (bekannt) return bekannt;
  const person = DEMO_ANMELDUNGEN.find((p) => p.id === personId);
  if (!person) throw new Error(`Seed: unbekannte Person ${personId}.`);
  const { data, error } = await anmeldung.signInWithPassword({
    email: person.email,
    password: DEMO_PASSWORT,
  });
  if (error || !data.session) {
    throw new Error(
      `Anmeldung als ${person.email} fehlgeschlagen (${error?.message ?? 'keine Sitzung'}). Zuerst scripts/seed-users.mjs ausführen.`,
    );
  }
  tokens.set(personId, data.session.access_token);
  return data.session.access_token;
}

let angelegt: SeedAnfrage[];
try {
  angelegt = await seedBeispiele({ fetch: (req) => app.fetch(req), token });
} catch (error) {
  abbrechen(error instanceof Error ? error.message : String(error));
}

// Zeiten wie in der Demo: Die Datenbank stempelt beim Seed die echte Zeit, gemeint sind die Zeiten
// des Seeds. Die Nummer trägt das Jahr des Eingangs (Europe/Berlin).
async function setze(was: string, anfrage: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await anfrage;
  if (error) abbrechen(`Rückdatieren (${was}) fehlgeschlagen: ${error.message}`);
}
for (const a of angelegt) {
  const nummer = `A-${kalendertag(new Date(a.eingang)).slice(0, 4)}-${a.nummer.split('-')[2]}`;
  await setze(
    a.nummer,
    admin.from('anfragen').update({ erstellt_am: a.eingang, nummer }).eq('id', a.id),
  );
  await setze(
    `${a.nummer} Triage`,
    admin.from('triagen').update({ erstellt_am: a.eingang }).eq('anfrage_id', a.id),
  );
  await setze(
    `${a.nummer} Verlauf`,
    admin
      .from('verlauf')
      .update({ zeit: a.eingang })
      .eq('anfrage_id', a.id)
      .in('art', ['eingegangen', 'triage']),
  );
}
for (const aktion of SEED_AKTIONEN) {
  const id = angelegt.find((a) => a.schluessel === aktion.schluessel)?.id;
  if (!id) abbrechen(`Seed: unbekanntes Beispiel „${aktion.schluessel}“.`);
  if (aktion.art === 'oeffnen') {
    await setze(
      `${aktion.schluessel} geöffnet`,
      admin
        .from('verlauf')
        .update({ zeit: aktion.zeit })
        .eq('anfrage_id', id)
        .eq('art', 'geoeffnet')
        .eq('person_id', aktion.personId),
    );
  } else {
    await setze(
      `${aktion.schluessel} Entscheidung`,
      admin.from('entscheidungen').update({ erstellt_am: aktion.zeit }).eq('anfrage_id', id),
    );
    await setze(
      `${aktion.schluessel} entschieden`,
      admin
        .from('verlauf')
        .update({ zeit: aktion.zeit })
        .eq('anfrage_id', id)
        .eq('art', 'entschieden'),
    );
  }
}

const { data: stand, error } = await admin
  .from('anfragen')
  .select('nummer, status, betreff')
  .order('nummer');
if (error) abbrechen(`Ergebnis nicht lesbar: ${error.message}`);
console.log(
  `✓ ${stand.length} Beispiele angelegt (KI: ${anbieter}, Stichtag ${kalendertag(heute())}):`,
);
for (const a of stand) console.log(`  ${a.nummer}  ${String(a.status).padEnd(14)}  ${a.betreff}`);
