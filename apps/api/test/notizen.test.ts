import { describe, expect, it } from 'vitest';
import type { Notiz } from '../src/index.ts';
import { bearer, expectContract, json, makeApp, mara, paula, sven } from './helpers.ts';

async function create(app: ReturnType<typeof makeApp>['app'], user: typeof mara, titel: string) {
  const res = await app.request('/api/notizen', json(user, { titel, inhalt: '' }));
  expect(res.status).toBe(201);
  return (await expectContract(res, 'createNotiz')) as Notiz;
}

describe('Notizen', () => {
  it('Mara legt eine Notiz an: 201, Besitzerin ist Mara', async () => {
    const { app } = makeApp();
    const res = await app.request('/api/notizen', json(mara, { titel: 'Erste', inhalt: 'Text' }));
    expect(res.status).toBe(201);
    const notiz = (await expectContract(res, 'createNotiz')) as Notiz;
    expect(notiz).toMatchObject({ besitzerId: mara.id, titel: 'Erste', inhalt: 'Text' });
  });

  it('Mara sieht nur ihre Notizen, Sven alle', async () => {
    const { app } = makeApp();
    await create(app, mara, 'von Mara');
    await create(app, sven, 'von Sven');

    const maras = await app.request('/api/notizen', { headers: bearer(mara) });
    const marasBody = (await expectContract(maras, 'listNotizen')) as { eintraege: Notiz[] };
    expect(marasBody.eintraege.map((n) => n.titel)).toEqual(['von Mara']);

    const svens = await app.request('/api/notizen', { headers: bearer(sven) });
    const svensBody = (await expectContract(svens, 'listNotizen')) as { eintraege: Notiz[] };
    expect(svensBody.eintraege.map((n) => n.titel).sort()).toEqual(['von Mara', 'von Sven']);
  });

  it('Sven darf nicht löschen (403), Paula schon (204), danach 404', async () => {
    const { app } = makeApp();
    const notiz = await create(app, mara, 'weg damit');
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

  it('lehnt einen Body mit besitzerId ab und speichert nichts', async () => {
    const { app, memory } = makeApp();
    const res = await app.request(
      '/api/notizen',
      json(mara, { titel: 'X', inhalt: '', besitzerId: sven.id }),
    );
    expect(res.status).toBe(400);
    await expectContract(res, 'createNotiz');
    expect(memory.state().notizen).toEqual([]);
  });

  it('lehnt einen leeren Titel ab', async () => {
    const { app } = makeApp();
    const res = await app.request('/api/notizen', json(mara, { titel: '', inhalt: '' }));
    expect(res.status).toBe(400);
  });
});

describe('Notizen: Rechte und Anmeldung beim Löschen und Anlegen', () => {
  it('Mara darf nicht löschen: 403, die Notiz bleibt', async () => {
    const { app, memory } = makeApp();
    const notiz = await create(app, mara, 'bleibt');
    const res = await app.request(`/api/notizen/${notiz.id}`, {
      method: 'DELETE',
      headers: bearer(mara),
    });
    expect(res.status).toBe(403);
    await expectContract(res, 'deleteNotiz');
    expect(memory.state().notizen).toHaveLength(1);
  });

  it('Löschen mit einer id, die keine UUID ist: 404 (der Vertrag kennt hier kein 400)', async () => {
    const { app } = makeApp();
    const res = await app.request('/api/notizen/kein-uuid', {
      method: 'DELETE',
      headers: bearer(paula),
    });
    expect(res.status).toBe(404);
    await expectContract(res, 'deleteNotiz');
  });

  it('ohne Anmeldung: Anlegen und Löschen geben 401', async () => {
    const { app, memory } = makeApp();
    const notiz = await create(app, mara, 'bleibt');

    const post = await app.request('/api/notizen', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ titel: 'X', inhalt: '' }),
    });
    expect(post.status).toBe(401);
    await expectContract(post, 'createNotiz');

    const del = await app.request(`/api/notizen/${notiz.id}`, { method: 'DELETE' });
    expect(del.status).toBe(401);
    await expectContract(del, 'deleteNotiz');
    expect(memory.state().notizen).toHaveLength(1);
  });
});
