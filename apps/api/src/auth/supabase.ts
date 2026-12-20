import { isRole } from '@plattform/auth';
import { createClient, isAuthRetryableFetchError } from '@supabase/supabase-js';
import type { AuthProvider } from '../deps.ts';

export interface SupabaseOptions {
  url: string;
  publishableKey: string;
}

/**
 * Anmeldung über Supabase Auth. `getClaims` prüft die Signatur des Access Tokens: lokal über die
 * öffentlichen Schlüssel (JWKS) oder, bei symmetrisch signierten Tokens, per Anfrage an Supabase Auth.
 * Die Rolle kommt nur aus `app_metadata` (setzt nur der Server), nie aus `user_metadata`.
 */
export function createSupabaseAuth(opts: SupabaseOptions): AuthProvider {
  const client = createClient(opts.url, opts.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  return {
    async authenticate(bearerToken) {
      if (!bearerToken) return null;
      // Bei manipulierten Köpfen wirft getClaims statt eines AuthError z. B. einen TypeError (alg
      // fehlt oder ist keine Zeichenkette), Error("Invalid alg claim") oder eine DOMException aus
      // crypto.subtle (alg passt nicht zum Schlüssel): ein ungültiges Token, kein Serverfehler.
      const result = await client.auth.getClaims(bearerToken).catch((thrown: unknown) => {
        if (isAuthRetryableFetchError(thrown)) throw thrown;
        return null;
      });
      if (!result) return null;
      const { data, error } = result;
      // Supabase nicht erreichbar ist kein "nicht angemeldet": als Fehler (500) weitergeben.
      if (isAuthRetryableFetchError(error)) throw error;
      if (error || !data) return null;

      const { sub, email, app_metadata, user_metadata } = data.claims;
      const role: unknown = app_metadata?.role;
      const name: unknown = user_metadata?.name;
      if (typeof sub !== 'string' || typeof email !== 'string' || !isRole(role)) return null;
      return { id: sub, email, name: typeof name === 'string' && name ? name : email, role };
    },
  };
}
