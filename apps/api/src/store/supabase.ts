import type { SupabaseOptions } from '../auth/supabase.ts';
import type { Store, StoreFactory } from '../deps.ts';

/** Bis Task 18: jede Methode meldet, dass die Fachtabellen noch fehlen. */
const folgt = (methode: string) => (): never => {
  throw new Error(
    `Supabase-Speicher: ${methode} folgt mit den Fachtabellen (Task 18). Bis dahin nur Demo-Modus.`,
  );
};

/**
 * Domänen-Speicher auf Supabase (noch ohne Fachtabellen, siehe Task 18). Dort entsteht pro Anfrage
 * ein Client mit dem JWT des Benutzers (`createClient(url, publishableKey, { global: { headers: {
 * Authorization } } })`), damit Postgres dessen Rolle und `auth.uid()` sieht und RLS immer greift.
 * Der geheime Schlüssel kommt hier nie vor. Zeitstempel setzt die Datenbank (`now()`).
 */
export function createSupabaseStores(opts: SupabaseOptions): StoreFactory {
  // Die Verbindungsdaten braucht erst der Client in Task 18; geprüft werden sie schon jetzt.
  if (!opts.url || !opts.publishableKey) {
    throw new Error('Supabase-Speicher: URL und Publishable Key fehlen.');
  }
  const store: Store = {
    anfragen: {
      list: folgt('anfragen.list'),
      get: folgt('anfragen.get'),
      create: folgt('anfragen.create'),
      oeffnen: folgt('anfragen.oeffnen'),
    },
    triagen: { current: folgt('triagen.current'), save: folgt('triagen.save') },
    entscheidungen: {
      list: folgt('entscheidungen.list'),
      create: folgt('entscheidungen.create'),
      listAll: folgt('entscheidungen.listAll'),
    },
    verlauf: { list: folgt('verlauf.list') },
    personen: {
      list: folgt('personen.list'),
      // Ohne Profiltabelle kein Unternehmen: /api/me antwortet wie vor Task 17 (Login bleibt nutzbar).
      get: async () => null,
    },
  };
  return () => store;
}
