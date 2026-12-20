import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseAuth } from '../src/auth/supabase.ts';
import { expectContract, makeApp, mara } from './helpers.ts';

// Ohne laufendes Supabase: An Port 9 hört niemand, jede Anfrage scheitert sofort.
const unerreichbar = createSupabaseAuth({
  url: 'http://127.0.0.1:9',
  publishableKey: 'sb_publishable_test',
});

/** Ein Token, das wie ein JWT aussieht. Die Signatur ist egal: Geprüft wird bei Supabase. */
function jwtForm(header: unknown, payload: object): string {
  const teil = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
  return `${teil(header)}.${teil(payload)}.c2lnbmF0dXI`;
}

const gueltigBis = () => Math.floor(Date.now() / 1000) + 3600;

afterEach(() => vi.restoreAllMocks());

describe('Supabase-Anmeldung, wenn Supabase nicht antwortet', () => {
  it('kein JWT: 401, ohne Supabase zu fragen', async () => {
    const { app } = makeApp({ auth: unerreichbar });
    const res = await app.request('/api/me', { headers: { authorization: 'Bearer kein-jwt' } });
    expect(res.status).toBe(401);
    await expectContract(res, 'getMe');
  });

  // getClaims wirft bei solchen Köpfen keinen AuthError, sondern TypeError: Das ist kein Serverfehler.
  it.each([
    ['Kopf null', null],
    ['alg ist keine Zeichenkette', { alg: 1, typ: 'JWT' }],
  ])('manipuliertes Token (%s): 401, nichts geloggt', async (_, header) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app } = makeApp({ auth: unerreichbar });
    const token = jwtForm(header, { sub: mara.id, exp: gueltigBis() });
    const res = await app.request('/api/me', { headers: { authorization: `Bearer ${token}` } });
    expect(res.status).toBe(401);
    await expectContract(res, 'getMe');
    expect(log).not.toHaveBeenCalled();
  });

  it('Supabase nicht erreichbar: 500 statt "nicht angemeldet"', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app } = makeApp({ auth: unerreichbar });
    const token = jwtForm({ alg: 'HS256', typ: 'JWT' }, { sub: mara.id, exp: gueltigBis() });
    const res = await app.request('/api/me', { headers: { authorization: `Bearer ${token}` } });
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ title: 'Interner Fehler', status: 500 });
    expect(log).toHaveBeenCalledOnce();
  });
});
