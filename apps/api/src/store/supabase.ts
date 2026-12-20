import type { SupabaseOptions } from '../auth/supabase.ts';
import type { StoreFactory } from '../deps.ts';

/**
 * Noch ohne Fachtabellen. Die Produkt-Tasks legen hier pro Anfrage einen Client mit dem JWT des
 * Benutzers an (`createClient(url, publishableKey, { global: { headers: { Authorization } } })`),
 * damit Postgres dessen Rolle und `auth.uid()` sieht und RLS immer greift. Der geheime
 * Schlüssel kommt hier nie vor.
 */
export function createSupabaseStores(opts: SupabaseOptions): StoreFactory {
  void opts; // wird mit den Fachtabellen gebraucht
  return () => ({});
}
