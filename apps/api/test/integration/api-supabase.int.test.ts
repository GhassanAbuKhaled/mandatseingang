import { describe, expect, inject, it } from 'vitest';
import { createSupabaseAuth } from '../../src/auth/supabase.ts';
import { createApp } from '../../src/index.ts';
import { createSupabaseStores } from '../../src/store/supabase.ts';
import { expectContract, mara, paula, sven } from '../helpers.ts';
import { anonClient, supabaseEnv, tamper, TEST_USERS } from './supabase.ts';

// Dieselben Szenarien wie mit den Memory-Adaptern, jetzt mit echten Tokens gegen Supabase.
const { url, publishableKey } = supabaseEnv();
const app = createApp({
  auth: createSupabaseAuth({ url, publishableKey }),
  stores: createSupabaseStores({ url, publishableKey }),
});
const tokens = inject('supabaseTokens');

const tokenFor = {
  [mara.id]: tokens.mandant,
  [sven.id]: tokens.sachbearbeitung,
  [paula.id]: tokens.partner,
};
const bearer = (user: { id: string }) => ({ authorization: `Bearer ${tokenFor[user.id]}` });
describe('Anmeldung über Supabase', () => {
  it.each([mara, sven, paula])('/api/me liefert $name', async (user) => {
    const res = await app.request('/api/me', { headers: bearer(user) });
    expect(res.status).toBe(200);
    expect(await expectContract(res, 'getMe')).toEqual({
      id: user.id,
      email: user.email,
      name: user.name,
      rolle: user.role,
      // Firma aus `personen` (seed-users), nur für Mandant:innen.
      ...(user.role === 'mandant' && { unternehmen: 'Musterwerke GmbH' }),
    });
  });

  it.each([
    ['kein JWT', 'kein-jwt'],
    ['der Publishable Key', publishableKey],
  ])('Token ist %s: 401', async (_, token) => {
    const res = await app.request('/api/me', { headers: { authorization: `Bearer ${token}` } });
    expect(res.status).toBe(401);
    await expectContract(res, 'getMe');
  });

  it('Token mit selbst eingetragener Rolle (Signatur passt nicht mehr): 401', async () => {
    const gefaelscht = tamper(tokens.mandant, (claims) => {
      claims.app_metadata = { ...(claims.app_metadata as object), role: 'partner' };
    });
    const res = await app.request('/api/me', {
      headers: { authorization: `Bearer ${gefaelscht}` },
    });
    expect(res.status).toBe(401);
  });

  // Lokal signiert Supabase mit ES256 (getClaims prüft per JWKS). Ein HS256-Kopf schickt getClaims
  // stattdessen zur Prüfung an Supabase Auth (wie bei Projekten mit symmetrischem Schlüssel).
  it('Token mit HS256-Kopf wird bei Supabase Auth geprüft: gefälscht → 401', async () => {
    const [, payload, signature] = tokens.partner.split('.');
    const kopf = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const res = await app.request('/api/me', {
      headers: { authorization: `Bearer ${kopf}.${payload}.${signature}` },
    });
    expect(res.status).toBe(401);
  });

  // Die kid ist öffentlich (JWKS). Ein anderer alg passt nicht zum Schlüssel: getClaims wirft dann
  // keinen AuthError (Error „Invalid alg claim“ bzw. DOMException), die API muss trotzdem 401 sagen.
  it.each(['PS256', 'RS256'])('Token mit echter kid, aber alg %s: 401', async (alg) => {
    const [kopf, payload, signature] = tokens.partner.split('.');
    const { kid } = JSON.parse(Buffer.from(kopf!, 'base64url').toString('utf8')) as { kid: string };
    const falscherKopf = Buffer.from(JSON.stringify({ alg, kid, typ: 'JWT' })).toString(
      'base64url',
    );
    const res = await app.request('/api/me', {
      headers: { authorization: `Bearer ${falscherKopf}.${payload}.${signature}` },
    });
    expect(res.status).toBe(401);
    await expectContract(res, 'getMe');
  });

  it('Selbstregistrierung ist abgeschaltet', async () => {
    const { data, error } = await anonClient().auth.signUp({
      email: 'neu@musterkanzlei.test',
      password: 'Ein-langes-Passwort-2026',
    });
    expect(error?.code).toBe('signup_disabled');
    expect(data.user).toBeNull();
  });

  it.each(Object.keys(TEST_USERS) as (keyof typeof TEST_USERS)[])(
    'gültiges Token, aber %s: 401',
    async (name) => {
      const res = await app.request('/api/me', {
        headers: { authorization: `Bearer ${tokens[name]}` },
      });
      expect(res.status).toBe(401);
      await expectContract(res, 'getMe');
    },
  );
});
