import { afterAll, describe, expect, inject, it } from 'vitest';
import { createSupabaseAuth } from '../../src/auth/supabase.ts';
import { createApp, type Notiz } from '../../src/index.ts';
import { createSupabaseStores } from '../../src/store/supabase.ts';
import { expectContract, mara, paula, sven } from '../helpers.ts';
import { adminClient, anonClient, supabaseEnv, tamper, TEST_USERS } from './supabase.ts';

// Dieselben Szenarien wie mit den Memory-Adaptern, jetzt mit echten Tokens gegen Supabase.
const { url, publishableKey } = supabaseEnv();
const app = createApp({
  auth: createSupabaseAuth({ url, publishableKey }),
  stores: createSupabaseStores({ url, publishableKey }),
});
const tokens = inject('supabaseTokens');
const admin = adminClient();

const tokenFor = {
  [mara.id]: tokens.mandant,
  [sven.id]: tokens.sachbearbeitung,
  [paula.id]: tokens.partner,
};
const bearer = (user: { id: string }) => ({ authorization: `Bearer ${tokenFor[user.id]}` });
const angelegt: string[] = [];

afterAll(async () => {
  if (angelegt.length > 0) await admin.from('notizen').delete().in('id', angelegt);
});

async function create(user: typeof mara, titel: string, inhalt = '') {
  const res = await app.request('/api/notizen', {
    method: 'POST',
    headers: { ...bearer(user), 'content-type': 'application/json' },
    body: JSON.stringify({ titel, inhalt }),
  });
  expect(res.status).toBe(201);
  const notiz = (await expectContract(res, 'createNotiz')) as Notiz;
  angelegt.push(notiz.id);
  return notiz;
}

async function list(user: typeof mara) {
  const res = await app.request('/api/notizen', { headers: bearer(user) });
  expect(res.status).toBe(200);
  return ((await expectContract(res, 'listNotizen')) as { eintraege: Notiz[] }).eintraege;
}

describe('Anmeldung über Supabase', () => {
  it.each([mara, sven, paula])('/api/me liefert $name', async (user) => {
    const res = await app.request('/api/me', { headers: bearer(user) });
    expect(res.status).toBe(200);
    expect(await expectContract(res, 'getMe')).toEqual({
      id: user.id,
      email: user.email,
      name: user.name,
      rolle: user.role,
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
      email: 'neu@demo.local',
      password: 'Ein-langes-Passwort-2026',
    });
    expect(error?.code).toBe('signup_disabled');
    expect(data.user).toBeNull();
  });

  it.each(Object.keys(TEST_USERS) as (keyof typeof TEST_USERS)[])(
    'gültiges Token, aber %s: 401',
    async (name) => {
      const res = await app.request('/api/notizen', {
        headers: { authorization: `Bearer ${tokens[name]}` },
      });
      expect(res.status).toBe(401);
      await expectContract(res, 'listNotizen');
    },
  );
});

describe('Notizen über Supabase', () => {
  it('Mara legt eine Notiz an: 201, Besitzerin ist Mara', async () => {
    const notiz = await create(mara, 'API: Erste', 'Text');
    expect(notiz).toMatchObject({ besitzerId: mara.id, titel: 'API: Erste', inhalt: 'Text' });
    expect(notiz.erstelltAm).toBe(new Date(notiz.erstelltAm).toISOString());
  });

  it('lehnt einen Body mit besitzerId ab und speichert nichts', async () => {
    const titel = `API: fremder Besitzer ${crypto.randomUUID()}`;
    const res = await app.request('/api/notizen', {
      method: 'POST',
      headers: { ...bearer(mara), 'content-type': 'application/json' },
      body: JSON.stringify({ titel, inhalt: '', besitzerId: sven.id }),
    });
    expect(res.status).toBe(400);
    await expectContract(res, 'createNotiz');
    const { data } = await admin.from('notizen').select('id').eq('titel', titel);
    expect(data).toEqual([]);
  });

  it('Mara sieht nur ihre Notizen, Sven alle, neueste zuerst', async () => {
    const vonMara = await create(mara, 'API: von Mara');
    const vonSven = await create(sven, 'API: von Sven');

    const maras = await list(mara);
    expect(maras.map((n) => n.id)).toContain(vonMara.id);
    expect(maras.every((n) => n.besitzerId === mara.id)).toBe(true);

    const svens = await list(sven);
    const ids = svens.map((n) => n.id);
    expect(ids).toEqual(expect.arrayContaining([vonMara.id, vonSven.id]));
    expect(ids.indexOf(vonSven.id)).toBeLessThan(ids.indexOf(vonMara.id));
    const zeiten = svens.map((n) => n.erstelltAm);
    expect(zeiten).toEqual([...zeiten].sort().reverse());
  });

  it('Sven darf nicht löschen (403), Paula schon (204), danach 404', async () => {
    const notiz = await create(mara, 'API: weg damit');
    const url = `/api/notizen/${notiz.id}`;

    const forbidden = await app.request(url, { method: 'DELETE', headers: bearer(sven) });
    expect(forbidden.status).toBe(403);
    await expectContract(forbidden, 'deleteNotiz');

    const deleted = await app.request(url, { method: 'DELETE', headers: bearer(paula) });
    expect(deleted.status).toBe(204);
    await expectContract(deleted, 'deleteNotiz');

    const again = await app.request(url, { method: 'DELETE', headers: bearer(paula) });
    expect(again.status).toBe(404);
    await expectContract(again, 'deleteNotiz');
  });

  it('Mara darf nicht löschen: 403', async () => {
    const notiz = await create(mara, 'API: bleibt');
    const res = await app.request(`/api/notizen/${notiz.id}`, {
      method: 'DELETE',
      headers: bearer(mara),
    });
    expect(res.status).toBe(403);
    await expectContract(res, 'deleteNotiz');
  });

  it('DELETE mit einer id, die keine UUID ist: 404', async () => {
    const res = await app.request('/api/notizen/keine-uuid', {
      method: 'DELETE',
      headers: bearer(paula),
    });
    expect(res.status).toBe(404);
    await expectContract(res, 'deleteNotiz');
  });
});

describe('Zweite Schicht: RLS hinter dem Supabase-Store', () => {
  const stores = createSupabaseStores({ url, publishableKey });

  it('auch mit alle=true liefert der Store Mara nur ihre Notizen', async () => {
    const eigene = await create(mara, 'API: für Mara sichtbar');
    const fremde = await create(sven, 'API: nur für Sven sichtbar');
    const notizen = await stores(mara, tokens.mandant).notizen.list({
      alle: true,
      besitzerId: mara.id,
    });
    const ids = notizen.map((n) => n.id);
    expect(ids).toContain(eigene.id);
    expect(ids).not.toContain(fremde.id);
    expect(notizen.every((n) => n.besitzerId === mara.id)).toBe(true);
  });

  it('der Store kann für Mara keine Notiz mit Sven als Besitzer anlegen', async () => {
    const titel = `API: gefälscht ${crypto.randomUUID()}`;
    await expect(
      stores(mara, tokens.mandant).notizen.create(sven.id, { titel, inhalt: '' }),
    ).rejects.toThrow(/row-level security/);
    const { data } = await admin.from('notizen').select('id').eq('titel', titel);
    expect(data).toEqual([]);
  });
});
