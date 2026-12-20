import { describe, expect, it } from 'vitest';
import { expectContract, get, makeApp, mara, paula, sven } from './helpers.ts';

describe('listPersonen', () => {
  it('Paula: nur die Personen der Kanzlei (Sven und Paula), ohne Mandant:innen', async () => {
    const { app } = makeApp();
    const res = await get(app, paula, '/personen');
    expect(res.status).toBe(200);
    expect(await expectContract(res, 'listPersonen')).toEqual({
      eintraege: [
        { id: sven.id, name: 'Sven Sachbearbeiter', rolle: 'sachbearbeitung' },
        { id: paula.id, name: 'Paula Partnerin', rolle: 'partner' },
      ],
    });
  });

  it.each([mara, sven])('$name: 403', async (user) => {
    const { app } = makeApp();
    const res = await get(app, user, '/personen');
    expect(res.status).toBe(403);
    await expectContract(res, 'listPersonen');
  });

  it('ohne Anmeldung: 401', async () => {
    const { app } = makeApp();
    const res = await app.request('/api/personen');
    expect(res.status).toBe(401);
    await expectContract(res, 'listPersonen');
  });
});
