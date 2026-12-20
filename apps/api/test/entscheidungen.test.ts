import { ProviderError, type AiProvider } from '@plattform/ai';
import { describe, expect, it } from 'vitest';
import {
  anlegen,
  beispiel,
  detail,
  expectContract,
  liste,
  makeTriageApp,
  mara,
  paula,
  post,
  sven,
  type AnfrageDetail,
} from './helpers.ts';

const personSven = { id: sven.id, name: sven.name, rolle: 'sachbearbeitung' };
const personPaula = { id: paula.id, name: paula.name, rolle: 'partner' };
const BEREITS = 'Diese Anfrage ist bereits entschieden.';

/** Eine Anfrage von Mara (Beispiel 1, KI: Vergaberecht / mittel). */
async function mitAnfrage(overrides: Parameters<typeof makeTriageApp>[0] = {}) {
  const { app, uhr } = await makeTriageApp(overrides);
  const anfrage = await anlegen(app, mara, beispiel('vorabinformation'));
  const entscheiden = (user: { id: string }, body: unknown) =>
    post(app, user, `/anfragen/${anfrage.id}/entscheidungen`, body);
  return { app, uhr, anfrage, entscheiden };
}

async function erfolgreich(res: Response): Promise<AnfrageDetail> {
  expect(res.status, await res.clone().text()).toBe(201);
  return (await expectContract(res, 'createEntscheidung')) as AnfrageDetail;
}

describe('Regeln je Aktion (400 mit der Regel als detail)', () => {
  it.each([
    [
      'korrigieren ohne Werte',
      { aktion: 'korrigieren', begruendung: 'passt nicht' },
      'Für „korrigieren“ fehlt Rechtsgebiet oder Dringlichkeit.',
    ],
    [
      'ablehnen ohne Begründung',
      { aktion: 'ablehnen' },
      'Für „ablehnen“ ist eine Begründung nötig.',
    ],
    [
      'ablehnen mit Leerzeichen',
      { aktion: 'ablehnen', begruendung: '   \n ' },
      'Für „ablehnen“ ist eine Begründung nötig.',
    ],
    [
      'weiterleiten ohne Person',
      { aktion: 'weiterleiten' },
      'Für „weiterleiten“ fehlt eine gültige Person aus der Kanzlei.',
    ],
    [
      'weiterleiten an die Mandantin',
      { aktion: 'weiterleiten', an: mara.id },
      'Für „weiterleiten“ fehlt eine gültige Person aus der Kanzlei.',
    ],
    [
      'weiterleiten an Unbekannt',
      { aktion: 'weiterleiten', an: '00000000-0000-4000-8000-00000000beef' },
      'Für „weiterleiten“ fehlt eine gültige Person aus der Kanzlei.',
    ],
  ])('%s', async (_name, body, meldung) => {
    const { app, anfrage, entscheiden } = await mitAnfrage();
    const res = await entscheiden(paula, body);
    expect(res.status).toBe(400);
    expect(await expectContract(res, 'createEntscheidung')).toEqual({
      type: 'about:blank',
      title: 'Ungültige Anfrage',
      status: 400,
      detail: meldung,
    });
    expect((await detail(app, paula, anfrage.id)).status).toBe('neu');
  });

  it('unbekannte Aktion oder zusätzliches Feld: 400 (Vertrag)', async () => {
    const { entscheiden } = await mitAnfrage();
    for (const body of [{ aktion: 'loeschen' }, { aktion: 'annehmen', entschiedenVon: mara.id }]) {
      const res = await entscheiden(paula, body);
      expect(res.status).toBe(400);
      await expectContract(res, 'createEntscheidung');
    }
  });
});

describe('Rechte', () => {
  it('Sven darf nicht weiterleiten: 403 (vor jeder Prüfung)', async () => {
    const { app, anfrage, entscheiden } = await mitAnfrage();
    const res = await entscheiden(sven, { aktion: 'weiterleiten', an: sven.id });
    expect(res.status).toBe(403);
    await expectContract(res, 'createEntscheidung');
    expect((await detail(app, sven, anfrage.id)).entscheidungen).toEqual([]);
  });

  it('Mara darf nicht entscheiden: 403, auch nicht über die eigene Anfrage', async () => {
    const { app, anfrage, entscheiden } = await mitAnfrage();
    const res = await entscheiden(mara, { aktion: 'annehmen' });
    expect(res.status).toBe(403);
    await expectContract(res, 'createEntscheidung');
    expect((await detail(app, sven, anfrage.id)).status).toBe('neu');
  });

  it('unbekannte Anfrage: 404; ohne Anmeldung: 401', async () => {
    const { app } = await mitAnfrage();
    const res = await post(
      app,
      sven,
      '/anfragen/00000000-0000-4000-8000-00000000dead/entscheidungen',
      {
        aktion: 'annehmen',
      },
    );
    expect(res.status).toBe(404);
    await expectContract(res, 'createEntscheidung');
    const anonym = await app.request(
      '/api/anfragen/00000000-0000-4000-8000-00000000dead/entscheidungen',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ aktion: 'annehmen' }),
      },
    );
    expect(anonym.status).toBe(401);
    await expectContract(anonym, 'createEntscheidung');
  });
});

describe('Entscheidungen', () => {
  it('Paula leitet an Sven weiter: weitergeleitet, zugewiesenAn Sven, Verlauf', async () => {
    const { app, uhr, anfrage, entscheiden } = await mitAnfrage();
    uhr.stelle('2026-12-20T11:00:00+01:00');
    const d = await erfolgreich(await entscheiden(paula, { aktion: 'weiterleiten', an: sven.id }));
    expect(d).toMatchObject({ status: 'weitergeleitet', zugewiesenAn: personSven });
    expect(d.entscheidungen).toEqual([
      {
        id: expect.any(String),
        aktion: 'weiterleiten',
        rechtsgebiet: 'vergaberecht',
        dringlichkeit: 'mittel',
        an: personSven,
        entschiedenVon: personPaula,
        vorher: { rechtsgebiet: 'vergaberecht', dringlichkeit: 'mittel' },
        erstelltAm: '2026-12-20T10:00:00.000Z',
      },
    ]);
    expect(d.verlauf?.at(-1)).toEqual({
      zeit: '2026-12-20T10:00:00.000Z',
      art: 'entschieden',
      text: 'Weitergeleitet an Sven Sachbearbeiter',
      person: personPaula,
    });
    expect((await liste(app, sven))[0]).toMatchObject({
      status: 'weitergeleitet',
      zugewiesenAn: personSven,
    });
    expect((await liste(app, mara))[0]).toEqual({
      id: anfrage.id,
      nummer: anfrage.nummer,
      betreff: anfrage.betreff,
      status: 'weitergeleitet',
      erstelltAm: anfrage.erstelltAm,
      unternehmen: 'Musterwerke GmbH',
    });
  });

  it('annehmen übernimmt den KI-Vorschlag; vorher hält die Triage-Werte', async () => {
    const { entscheiden } = await mitAnfrage();
    const d = await erfolgreich(await entscheiden(sven, { aktion: 'annehmen' }));
    expect(d.status).toBe('angenommen');
    expect(d.entscheidungen?.[0]).toMatchObject({
      aktion: 'annehmen',
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'mittel',
      vorher: { rechtsgebiet: 'vergaberecht', dringlichkeit: 'mittel' },
      entschiedenVon: personSven,
    });
    expect(d.entscheidungen?.[0]).not.toHaveProperty('begruendung');
    expect(d.verlauf?.at(-1)).toMatchObject({ text: 'Angenommen', person: personSven });
  });

  it('korrigieren nur der Dringlichkeit: angenommen, Rechtsgebiet bleibt, Liste zeigt die korrigierten Werte', async () => {
    const { app, entscheiden } = await mitAnfrage();
    const d = await erfolgreich(
      await entscheiden(sven, {
        aktion: 'korrigieren',
        dringlichkeit: 'hoch',
        begruendung: 'Wartefrist läuft',
      }),
    );
    expect(d.status).toBe('angenommen');
    expect(d.entscheidungen?.[0]).toMatchObject({
      aktion: 'korrigieren',
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'hoch',
      begruendung: 'Wartefrist läuft',
      vorher: { rechtsgebiet: 'vergaberecht', dringlichkeit: 'mittel' },
    });
    expect(d.triage?.dringlichkeit).toBe('mittel');
    expect(d.verlauf?.at(-1)).toMatchObject({ text: 'Korrigiert und angenommen' });
    expect((await liste(app, sven))[0]).toMatchObject({
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'hoch',
    });
    expect((await liste(app, sven, '?dringlichkeit=hoch')).length).toBe(1);
    expect((await liste(app, sven, '?dringlichkeit=mittel')).length).toBe(0);
  });

  it('ablehnen mit Begründung: abgelehnt', async () => {
    const { entscheiden } = await mitAnfrage();
    const d = await erfolgreich(
      await entscheiden(sven, { aktion: 'ablehnen', begruendung: 'Kein Mandat in diesem Bereich' }),
    );
    expect(d.status).toBe('abgelehnt');
    expect(d.entscheidungen?.[0]).toMatchObject({
      aktion: 'ablehnen',
      begruendung: 'Kein Mandat in diesem Bereich',
    });
    expect(d.verlauf?.at(-1)).toMatchObject({ text: 'Abgelehnt', person: personSven });
  });

  it('auch aus in_pruefung (nach dem Öffnen) erlaubt', async () => {
    const { app, anfrage, entscheiden } = await mitAnfrage();
    await post(app, sven, `/anfragen/${anfrage.id}/oeffnen`);
    const d = await erfolgreich(await entscheiden(sven, { aktion: 'annehmen' }));
    expect(d).toMatchObject({ status: 'angenommen', geoeffnetVon: personSven });
  });

  it('ohne gültigen KI-Vorschlag: vorher leer, annehmen ohne Werte bleibt ohne Einordnung', async () => {
    const ausgefallen: AiProvider = {
      name: 'claude',
      generate: () => Promise.reject(new ProviderError('aus')),
    };
    const { app, entscheiden } = await mitAnfrage({ ai: ausgefallen });
    const d = await erfolgreich(await entscheiden(sven, { aktion: 'annehmen' }));
    expect(d.entscheidungen?.[0]?.vorher).toEqual({});
    expect(d.entscheidungen?.[0]).not.toHaveProperty('rechtsgebiet');
    const [zeile] = await liste(app, sven);
    expect(zeile).not.toHaveProperty('rechtsgebiet');

    const zweite = await mitAnfrage({ ai: ausgefallen });
    const korrigiert = await erfolgreich(
      await zweite.entscheiden(sven, { aktion: 'korrigieren', rechtsgebiet: 'vergaberecht' }),
    );
    expect(korrigiert.entscheidungen?.[0]).toMatchObject({
      rechtsgebiet: 'vergaberecht',
      vorher: {},
    });
    expect(korrigiert.entscheidungen?.[0]).not.toHaveProperty('dringlichkeit');
  });
});

describe('Jede Entscheidung ist endgültig', () => {
  it('zweite Entscheidung: 409 mit genauer Meldung, die erste bleibt', async () => {
    const { app, anfrage, entscheiden } = await mitAnfrage();
    await erfolgreich(await entscheiden(sven, { aktion: 'annehmen' }));
    const res = await entscheiden(paula, { aktion: 'ablehnen', begruendung: 'doch nicht' });
    expect(res.status).toBe(409);
    expect(await expectContract(res, 'createEntscheidung')).toEqual({
      type: 'about:blank',
      title: 'Konflikt',
      status: 409,
      detail: BEREITS,
    });
    const d = await detail(app, paula, anfrage.id);
    expect(d.status).toBe('angenommen');
    expect(d.entscheidungen?.map((e) => e.aktion)).toEqual(['annehmen']);
  });

  it('zwei gleichzeitige Entscheidungen (Doppelklick, zwei Tabs): eine 201, eine 409', async () => {
    const { app, anfrage, entscheiden } = await mitAnfrage();
    const antworten = await Promise.all([
      entscheiden(sven, { aktion: 'annehmen' }),
      entscheiden(paula, { aktion: 'ablehnen', begruendung: 'Kein Mandat' }),
    ]);
    expect(antworten.map((r) => r.status).sort()).toEqual([201, 409]);
    for (const res of antworten) await expectContract(res, 'createEntscheidung');
    const konflikt = antworten.find((r) => r.status === 409)!;
    expect(await konflikt.json()).toMatchObject({ detail: BEREITS });
    const d = await detail(app, paula, anfrage.id);
    expect(d.entscheidungen).toHaveLength(1);
    expect(d.verlauf?.filter((v) => v.art === 'entschieden')).toHaveLength(1);
  });

  it('Mara sieht nur den Status, keine Entscheidung', async () => {
    const { app, anfrage, entscheiden } = await mitAnfrage();
    await erfolgreich(await entscheiden(paula, { aktion: 'weiterleiten', an: sven.id }));
    const d = await detail(app, mara, anfrage.id);
    expect(d.status).toBe('weitergeleitet');
    expect(d).not.toHaveProperty('entscheidungen');
    expect(d).not.toHaveProperty('zugewiesenAn');
  });
});
