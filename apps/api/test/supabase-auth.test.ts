import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseAuth } from '../src/auth/supabase.ts';
import { expectContract, makeApp, mara } from './helpers.ts';

// Ohne laufendes Supabase: An Port 9 hört niemand, jede Anfrage scheitert sofort.
const unerreichbar = createSupabaseAuth({
  url: 'http://127.0.0.1:9',
  publishableKey: 'sb_publishable_test',
});

/** Ein Token, das wie ein JWT aussieht. Die Signatur ist egal: Geprüft wird bei Supabase. */
function jwtForm(header: object, payload: object): string {
  const teil = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
  return `${teil(header)}.${teil(payload)}.c2lnbmF0dXI`;
}

afterEach(() => vi.restoreAllMocks());

describe('Supabase-Anmeldung, wenn Supabase nicht antwortet', () => {
  it('kein JWT: 401, ohne Supabase zu fragen', async () => {
    const { app } = makeApp({ auth: unerreichbar });
    const res = await app.request('/api/me', { headers: { authorization: 'Bearer kein-jwt' } });
    expect(res.status).toBe(401);
    await expectContract(res, 'getMe');
  });

  it('Supabase nicht erreichbar: 500 statt "nicht angemeldet"', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app } = makeApp({ auth: unerreichbar });
    const token = jwtForm(
      { alg: 'HS256', typ: 'JWT' },
      { sub: mara.id, exp: Math.floor(Date.now() / 1000) + 3600 },
    );
    const res = await app.request('/api/me', { headers: { authorization: `Bearer ${token}` } });
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ title: 'Interner Fehler', status: 500 });
    expect(log).toHaveBeenCalledOnce();
  });
});
