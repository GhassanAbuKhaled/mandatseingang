import { MockProvider } from '@plattform/ai';
import { describe, expect, it } from 'vitest';
import { createDemoAuth, DEMO_USERS } from '../src/index.ts';
import type { AuthUser } from '@plattform/auth';
import { bearer, erika, expectContract, jonas, makeApp, mara, paula, sven } from './helpers.ts';

describe('Anmeldung', () => {
  it('ohne Header: 401', async () => {
    const { app } = makeApp();
    const res = await app.request('/api/me');
    expect(res.status).toBe(401);
    await expectContract(res, 'getMe');
  });

  it('unbekanntes Token: 401', async () => {
    const { app } = makeApp();
    const res = await app.request('/api/me', {
      headers: { authorization: 'Bearer demo:unknown' },
    });
    expect(res.status).toBe(401);
    await expectContract(res, 'getMe');
  });

  it('ohne Bearer-Schema: 401', async () => {
    const { app } = makeApp();
    const res = await app.request('/api/me', { headers: { authorization: `demo:${mara.id}` } });
    expect(res.status).toBe(401);
  });

  it('Benutzer mit ungültiger Rolle: 401', async () => {
    const broken = { ...mara, role: 'chef' } as unknown as AuthUser;
    const { app } = makeApp({ auth: createDemoAuth([broken]) });
    const res = await app.request('/api/me', { headers: bearer(broken) });
    expect(res.status).toBe(401);
  });

  it('/api/health braucht kein Token', async () => {
    const { app } = makeApp();
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    expect(await expectContract(res, 'health')).toEqual({ status: 'ok', ki: 'keine' });
  });

  it('/api/health nennt die KI', async () => {
    const { app } = makeApp({ ai: new MockProvider(() => ({})) });
    const res = await app.request('/api/health');
    expect(await expectContract(res, 'health')).toEqual({ status: 'ok', ki: 'mock' });
  });

  it.each([
    [mara, 'Musterwerke GmbH'],
    [sven, undefined],
    [paula, undefined],
    [erika, 'Beispiel Logistik AG'],
    [jonas, undefined],
  ])('/api/me liefert $name (Unternehmen nur für Mandant:innen mit Firma)', async (user, firma) => {
    const { app } = makeApp();
    const res = await app.request('/api/me', { headers: bearer(user) });
    expect(res.status).toBe(200);
    expect(await expectContract(res, 'getMe')).toEqual({
      id: user.id,
      email: user.email,
      name: user.name,
      rolle: user.role,
      ...(firma && { unternehmen: firma }),
    });
  });

  it('kennt genau die drei Demo-Benutzer', () => {
    expect(DEMO_USERS.map((u) => u.role)).toEqual(['mandant', 'sachbearbeitung', 'partner']);
  });
});

describe('Rollenprüfung an zentraler Stelle', () => {
  const fremderAnbieter = (user: unknown) => ({
    authenticate: () => Promise.resolve(user as AuthUser),
  });

  it.each([
    ['Rolle admin', { id: mara.id, email: mara.email, name: mara.name, role: 'admin' }],
    ['keine Rolle', { id: mara.id, email: mara.email, name: mara.name }],
  ])('Anbieter liefert einen Benutzer mit %s: 401', async (_name, user) => {
    const { app } = makeApp({ auth: fremderAnbieter(user) });
    const res = await app.request('/api/me', { headers: { authorization: 'Bearer irgendwas' } });
    expect(res.status).toBe(401);
    await expectContract(res, 'getMe');
  });
});
