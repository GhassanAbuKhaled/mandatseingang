// Lokaler Server: der einzige Einstieg mit Node-APIs. Start über `npm run dev`
// (tsx watch --env-file=.env.local).
import { resolve } from 'node:path';
import { serve } from '@hono/node-server';
import { Bm25Retriever, type Passage } from '@plattform/ai';
import { loadPassages } from '@plattform/ai/node';
import { createAiProvider } from './ai.ts';
import { createApp } from './app.ts';
import { KI_DIENST } from './auth/ki-dienst.ts';
import { createSupabaseAuth } from './auth/supabase.ts';
import { loadConfig, type Config } from './config.ts';
import { AUFNAHMEN } from './domain/aufnahmen.ts';
import { heuteAus } from './domain/stichtag.ts';
import { listenFehlerMeldung } from './server-fehler.ts';
import {
  createSupabaseKiDienst,
  createSupabaseStores,
  kiDienstAnmeldung,
} from './store/supabase.ts';
import { checkSupabase } from './supabase-check.ts';

/** Wissensbasis der Triage (Phase A: BM25; `loadPassages` lässt Dokumentation wie QUELLEN.md aus). */
const WISSEN = resolve(import.meta.dirname, '../../../wissen');

function start() {
  let config: Config;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }

  return Promise.all([checkSupabase(config.supabaseUrl), loadPassages(WISSEN)]).then(
    ([supabase, passagen]) => {
      if (!supabase.ok) {
        console.error(supabase.message);
        process.exit(1);
      }
      lauschen(config, passagen);
    },
  );
}

function lauschen(config: Config, passagen: Passage[]) {
  const options = { url: config.supabaseUrl, publishableKey: config.supabasePublishableKey };
  // „Heute“ der Triage: Mit STICHTAG (lokal 2026-12-20) passen Fristen, Beispiele und
  // Aufzeichnungen zusammen; die Zeitstempel bleiben echte Zeit (Datenbank).
  const heute = heuteAus(config.stichtag);
  if (!config.kiDienstPasswort) {
    console.warn(
      'KI_DIENST_PASSWORT fehlt: Neue Anfragen bekommen keine Triage beim Anlegen (die Kanzlei kann sie starten). `npm run setup` erzeugt es.',
    );
  }
  const app = createApp({
    auth: createSupabaseAuth(options),
    stores: createSupabaseStores(options),
    // Triage beim Anlegen über den technischen Benutzer ki-dienst, nie mit dem geheimen Schlüssel.
    ...(config.kiDienstPasswort && {
      kiDienst: createSupabaseKiDienst(
        options,
        kiDienstAnmeldung(options, KI_DIENST.email, config.kiDienstPasswort),
      ),
    }),
    ai: createAiProvider(config, AUFNAHMEN, heute),
    retriever: new Bm25Retriever(passagen),
    heute,
    corsOrigin: config.corsOrigin,
  });
  // Nur 127.0.0.1: Die lokale Entwicklungs-API soll nicht im LAN erreichbar sein.
  const server = serve(
    { fetch: app.fetch, port: config.port, hostname: '127.0.0.1' },
    ({ port }) => {
      console.log(`API läuft auf http://127.0.0.1:${port}`);
    },
  );
  server.on('error', (error) => {
    console.error(listenFehlerMeldung(error, config.port));
    process.exit(1);
  });
}

await start();
