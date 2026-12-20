// Lokaler Server: der einzige Einstieg mit Node-APIs. Start über `npm run dev`
// (tsx watch --env-file=.env.local).
import { serve } from '@hono/node-server';
import { createAiProvider } from './ai.ts';
import { createApp } from './app.ts';
import { createSupabaseAuth } from './auth/supabase.ts';
import { loadConfig } from './config.ts';
import { listenFehlerMeldung } from './server-fehler.ts';
import { createSupabaseStores } from './store/supabase.ts';
import { checkSupabase } from './supabase-check.ts';

function start() {
  let config;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }

  return checkSupabase(config.supabaseUrl).then((supabase) => {
    if (!supabase.ok) {
      console.error(supabase.message);
      process.exit(1);
    }
    const options = { url: config.supabaseUrl, publishableKey: config.supabasePublishableKey };
    const app = createApp({
      auth: createSupabaseAuth(options),
      stores: createSupabaseStores(options),
      ai: createAiProvider(config),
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
  });
}

await start();
