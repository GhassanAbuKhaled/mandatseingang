export type SupabaseCheck = { ok: true } | { ok: false; message: string };

const TIMEOUT_MS = 3000;

/** Prüft, ob Supabase unter `url` antwortet (GET /auth/v1/health, 3 Sekunden). */
export async function checkSupabase(
  url: string,
  fetchFn: typeof fetch = fetch,
): Promise<SupabaseCheck> {
  const message = `Supabase läuft nicht unter ${url}. Starten Sie es mit: npx supabase start`;
  try {
    const res = await fetchFn(`${url.replace(/\/+$/, '')}/auth/v1/health`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res.ok ? { ok: true } : { ok: false, message };
  } catch {
    return { ok: false, message };
  }
}
