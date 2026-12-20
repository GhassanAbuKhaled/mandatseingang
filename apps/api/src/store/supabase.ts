import { createClient, type PostgrestError } from '@supabase/supabase-js';
import type { SupabaseOptions } from '../auth/supabase.ts';
import type { Notiz, NotizStore, StoreFactory } from '../deps.ts';

interface NotizRow {
  id: string;
  besitzer_id: string;
  titel: string;
  inhalt: string;
  erstellt_am: string;
}

const SPALTEN = 'id, besitzer_id, titel, inhalt, erstellt_am';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Zeitstempel im selben Format wie der Memory-Store (`toISOString`, UTC mit Millisekunden).
const toNotiz = (row: NotizRow): Notiz => ({
  id: row.id,
  besitzerId: row.besitzer_id,
  titel: row.titel,
  inhalt: row.inhalt,
  erstelltAm: new Date(row.erstellt_am).toISOString(),
});

const fehler = (operation: string, error: PostgrestError) =>
  new Error(`notizen.${operation} fehlgeschlagen: ${error.message}`, { cause: error });

/**
 * Ein Client pro Anfrage mit dem JWT des Benutzers: Postgres sieht dessen Rolle und `auth.uid()`,
 * RLS greift also immer. Der geheime Schlüssel kommt hier nie vor.
 */
export function createSupabaseStores(opts: SupabaseOptions): StoreFactory {
  return (_user, token) => {
    const db = createClient(opts.url, opts.publishableKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    const notizen: NotizStore = {
      async list({ alle, besitzerId }) {
        let query = db.from('notizen').select(SPALTEN);
        if (!alle) query = query.eq('besitzer_id', besitzerId);
        const { data, error } = await query
          .order('erstellt_am', { ascending: false })
          .overrideTypes<NotizRow[], { merge: false }>();
        if (error) throw fehler('list', error);
        return data.map(toNotiz);
      },
      async create(besitzerId, input) {
        const { data, error } = await db
          .from('notizen')
          .insert({ besitzer_id: besitzerId, titel: input.titel, inhalt: input.inhalt })
          .select(SPALTEN)
          .single()
          .overrideTypes<NotizRow, { merge: false }>();
        if (error) throw fehler('create', error);
        return toNotiz(data);
      },
      async remove(id) {
        // Wie im Memory-Store: Eine id, die keine UUID ist, gibt es nicht (statt Postgres-Fehler).
        if (!UUID.test(id)) return false;
        const { data, error } = await db.from('notizen').delete().eq('id', id).select('id');
        if (error) throw fehler('remove', error);
        return data.length > 0;
      },
    };

    return { notizen };
  };
}
