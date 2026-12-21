import { MockProvider, ProviderError, type AiProvider, type Retriever } from '@plattform/ai';
import { can } from '@plattform/auth';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockRegeln } from '../src/domain/mock-regeln.ts';
import { DEMO_STICHTAG } from '../src/domain/stichtag.ts';
import {
  anlegen,
  beispiel,
  bearer,
  detail,
  erika,
  expectContract,
  get,
  jonas,
  json,
  kontaktformular,
  liste,
  makeApp,
  makeTriageApp,
  mara,
  paula,
  post,
  sven,
  type Triage,
} from './helpers.ts';

afterEach(() => vi.restoreAllMocks());

const personMara = { id: mara.id, name: mara.name, rolle: 'mandant' };
const personSven = { id: sven.id, name: sven.name, rolle: 'sachbearbeitung' };
const personPaula = { id: paula.id, name: paula.name, rolle: 'partner' };

/** Anbieter, der immer mit einem Anbieterfehler ausfällt (wie Claude bei Zeitüberschreitung). */
const ausgefallen: AiProvider = {
  name: 'claude',
  generate: () => Promise.reject(new ProviderError('Zeitüberschreitung')),
};

describe('createAnfrage', () => {
  it('Mara stellt Beispiel 1: 201, Ansicht der Mandantin ohne KI-Felder, Status neu', async () => {
    const { app } = await makeTriageApp();
    const res = await post(app, mara, '/anfragen', beispiel('vorabinformation'));
    expect(res.status).toBe(201);
    const body = (await expectContract(res, 'createAnfrage')) as Record<string, unknown>;
    expect(body).toMatchObject({
      nummer: 'A-2026-0136',
      betreff: 'Vorabinformation erhalten – Zuschlag an Mitbewerber',
      unternehmen: 'Musterwerke GmbH',
      status: 'neu',
      erstelltAm: '2026-12-20T08:30:00.000Z',
      mandant: personMara,
    });
    expect(Object.keys(body).sort()).toEqual([
      'betreff',
      'erstelltAm',
      'id',
      'mandant',
      'nummer',
      'status',
      'text',
      'unternehmen',
    ]);
  });

  it('Sven sieht eine gültige Triage mit Treffern und den Verlauf; der Status bleibt neu', async () => {
    const { app } = await makeTriageApp();
    const angelegt = await anlegen(app, mara, beispiel('vorabinformation'));
    const d = await detail(app, sven, angelegt.id);
    expect(d.status).toBe('neu');
    const triage = d.triage!;
    expect(triage).toMatchObject({
      gueltig: true,
      fehler: [],
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'mittel',
      herkunft: 'regelbasiert',
      modell: 'regelbasiert',
      versuche: 1,
      pruefungen: { formatGueltig: true },
    });
    expect(triage.treffer.length).toBeGreaterThanOrEqual(1);
    expect(triage.treffer.map((t) => t.rang)).toEqual(triage.treffer.map((_, i) => i + 1));
    expect(triage.quellen.every((q) => triage.treffer.some((t) => t.passageId === q))).toBe(true);
    // Die KI liefert `quelleId: null`; der Vertrag kennt das Feld nur als optional.
    expect(triage.fristen.length).toBeGreaterThan(0);
    for (const frist of triage.fristen) expect(frist).not.toHaveProperty('quelleId');
    expect(d.entscheidungen).toEqual([]);
    expect(d.verlauf).toEqual([
      { zeit: d.erstelltAm, art: 'eingegangen', text: 'Anfrage eingegangen', person: personMara },
      {
        zeit: d.erstelltAm,
        art: 'triage',
        text: `KI-Triage erstellt · ${triage.treffer.length} Quellen gefunden, alle Prüfungen bestanden`,
      },
    ]);
    expect(d).not.toHaveProperty('geoeffnetVon');
  });

  it('speichert getrimmt; ein leeres Unternehmen fällt weg', async () => {
    const { app } = await makeTriageApp();
    const angelegt = await anlegen(app, mara, {
      betreff: '  Frage zum Vertrag  ',
      text: '\n  Wir haben eine Frage zu unserem Liefervertrag mit einem Zulieferer.  \n',
      unternehmen: '   ',
    });
    expect(angelegt.betreff).toBe('Frage zum Vertrag');
    expect(angelegt.text).toBe(
      'Wir haben eine Frage zu unserem Liefervertrag mit einem Zulieferer.',
    );
    expect(angelegt).not.toHaveProperty('unternehmen');
  });

  it.each([
    ['Text nur aus Leerzeichen (25 Zeichen)', { betreff: 'Frage', text: ' \n\t'.repeat(8) + ' ' }],
    ['Text mit 19 Zeichen ohne Rand', { betreff: 'Frage', text: `   ${'x'.repeat(19)}   ` }],
    ['Betreff mit 2 Zeichen ohne Rand', { betreff: '   ab   ', text: 'x'.repeat(25) }],
  ])('%s: 400', async (_name, body) => {
    const { app } = await makeTriageApp();
    const res = await post(app, mara, '/anfragen', body);
    expect(res.status).toBe(400);
    const problem = (await expectContract(res, 'createAnfrage')) as { title: string };
    expect(problem.title).toBe('Ungültige Anfrage');
    expect(await liste(app, sven)).toEqual([]);
  });

  it.each([
    ['19 Zeichen', 'x'.repeat(19)],
    ['10.001 Zeichen', 'x'.repeat(10_001)],
  ])('Text mit %s: 400 (Vertrag)', async (_name, text) => {
    const { app } = await makeTriageApp();
    const res = await post(app, mara, '/anfragen', { betreff: 'Frage', text });
    expect(res.status).toBe(400);
    await expectContract(res, 'createAnfrage');
  });

  it('Body über 100 KB: 413', async () => {
    const { app } = await makeTriageApp();
    const res = await post(app, mara, '/anfragen', {
      betreff: 'Frage',
      text: 'a'.repeat(101 * 1024),
    });
    expect(res.status).toBe(413);
    await expectContract(res, 'createAnfrage');
  });

  it.each([sven, paula])('$name darf keine Anfrage stellen: 403', async (user) => {
    const { app } = await makeTriageApp();
    const res = await post(app, user, '/anfragen', beispiel('vorabinformation'));
    expect(res.status).toBe(403);
    await expectContract(res, 'createAnfrage');
  });

  it('ohne Anmeldung: 401', async () => {
    const { app } = await makeTriageApp();
    const res = await app.request('/api/anfragen', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(beispiel('vorabinformation')),
    });
    expect(res.status).toBe(401);
    await expectContract(res, 'createAnfrage');
  });

  it('Nummern fortlaufend ab 0136; das Jahr ist das Eingangsjahr in Berlin', async () => {
    const { app, uhr } = await makeTriageApp();
    uhr.stelle('2026-12-31T22:30:00Z'); // 23:30 Uhr in Berlin
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    uhr.stelle('2026-12-31T23:30:00Z'); // 00:30 Uhr am 01.01.2027 in Berlin
    const b = await anlegen(app, erika, beispiel('datenpanne'));
    expect([a.nummer, b.nummer]).toEqual(['A-2026-0136', 'A-2027-0137']);
  });
});

describe('KI-Ausfall verliert keine Anfrage', () => {
  it('Anbieter fällt aus: 201, Sven sieht gueltig false mit „Anbieter nicht erreichbar“, Status neu', async () => {
    const { app } = await makeTriageApp({ ai: ausgefallen });
    const angelegt = await anlegen(app, mara, beispiel('vorabinformation'));
    expect(angelegt.status).toBe('neu');

    const d = await detail(app, sven, angelegt.id);
    expect(d.status).toBe('neu');
    const triage = d.triage!;
    expect(triage).toMatchObject({
      gueltig: false,
      fehler: ['Anbieter nicht erreichbar: Zeitüberschreitung'],
      versuche: 2,
      modell: 'claude',
      herkunft: 'live',
      fristen: [],
      offeneFragen: [],
      quellen: [],
      pruefungen: { formatGueltig: false },
    });
    expect(triage.treffer.length).toBeGreaterThan(0);
    for (const feld of ['rechtsgebiet', 'dringlichkeit', 'zusammenfassung', 'dringlichkeitGrund'])
      expect(triage).not.toHaveProperty(feld);
    expect(d.verlauf?.at(-1)).toMatchObject({
      art: 'triage',
      text: `KI-Triage erstellt · ${triage.treffer.length} Quellen gefunden, KI-Vorschlag nicht verwendbar`,
    });

    const [zeile] = await liste(app, sven);
    expect(zeile).toMatchObject({ id: angelegt.id, kiStatus: 'ungueltig', fristen: [] });
    expect(zeile).not.toHaveProperty('rechtsgebiet');
    expect(zeile).not.toHaveProperty('dringlichkeit');
  });

  it('Fehler außerhalb des Anbieters (Suche fällt aus): 201, keine Triage, protokolliert', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const kaputt: Retriever = {
      method: 'bm25',
      retrieve: () => Promise.reject(new Error('Index kaputt')),
    };
    const { app } = await makeTriageApp({ retriever: kaputt });
    const angelegt = await anlegen(app, mara, beispiel('vorabinformation'));
    expect(log).toHaveBeenCalledOnce();

    const d = await detail(app, sven, angelegt.id);
    expect(d.status).toBe('neu');
    expect(d).not.toHaveProperty('triage');
    expect(d.verlauf?.map((v) => v.art)).toEqual(['eingegangen']);
    expect((await liste(app, sven))[0]).toMatchObject({ kiStatus: 'fehlt', fristen: [] });
  });

  it('ohne eingerichtete KI: 201 ohne Triage', async () => {
    const { app } = makeApp();
    const angelegt = await anlegen(app, mara, beispiel('vorabinformation'));
    expect(await detail(app, sven, angelegt.id)).not.toHaveProperty('triage');
  });
});

describe('Triage beim Anlegen schreibt nur der KI-Dienst', () => {
  it('ohne KI-Dienst: 201, keine Triage – Maras eigener Speicher darf keine schreiben', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app } = await makeTriageApp({ kiDienst: undefined });
    const angelegt = await anlegen(app, mara, beispiel('vorabinformation'));
    const d = await detail(app, sven, angelegt.id);
    expect(d).not.toHaveProperty('triage');
    expect(d.verlauf?.map((v) => v.art)).toEqual(['eingegangen']);
    expect(log).not.toHaveBeenCalled();
  });

  it('mit KI-Dienst: die Triage gehört zur neuen Anfrage, ohne Person im Verlauf', async () => {
    const { app } = await makeTriageApp();
    const angelegt = await anlegen(app, mara, beispiel('vorabinformation'));
    const d = await detail(app, sven, angelegt.id);
    expect(d.triage).toMatchObject({ gueltig: true, rechtsgebiet: 'vergaberecht' });
    expect(d.verlauf?.map((v) => [v.art, v.person?.name ?? null])).toEqual([
      ['eingegangen', mara.name],
      ['triage', null],
    ]);
  });
});

describe('listAnfragen', () => {
  /** Fünf Anfragen: hoch, mittel (neuer), mittel (älter), niedrig, ohne Einordnung (neueste). */
  async function eingang() {
    const mock = new MockProvider(mockRegeln(DEMO_STICHTAG));
    const launisch: AiProvider = {
      name: 'mock',
      generate: (req) =>
        req.user.includes('ohne KI-Vorschlag')
          ? Promise.reject(new ProviderError('aus'))
          : mock.generate(req),
    };
    const { app, uhr } = await makeTriageApp({ ai: launisch });
    const neu = async (user: { id: string }, zeit: string, body: Parameters<typeof anlegen>[2]) => {
      uhr.stelle(zeit);
      return anlegen(app, user, body);
    };
    const kuendigung = await neu(jonas, '2026-12-16T11:02:00+01:00', beispiel('kuendigung'));
    const datenpanne = await neu(erika, '2026-12-18T16:40:00+01:00', beispiel('datenpanne'));
    const rueckruf = await neu(kontaktformular, '2026-12-19T07:58:00+01:00', beispiel('rueckruf'));
    const vorab = await neu(mara, '2026-12-19T08:47:00+01:00', beispiel('vorabinformation'));
    const ohne = await neu(mara, '2026-12-20T09:00:00+01:00', {
      betreff: 'Nachtrag',
      text: 'Ein Nachtrag zu unserer Anfrage, ohne KI-Vorschlag bitte.',
    });
    return { app, uhr, kuendigung, datenpanne, rueckruf, vorab, ohne };
  }

  it('Kanzlei: alle mit Einordnung, nach Dringlichkeit, dann neueste zuerst', async () => {
    const e = await eingang();
    const zeilen = await liste(e.app, sven);
    expect(zeilen.map((z) => [z.betreff, z.dringlichkeit ?? null])).toEqual([
      ['Datenpanne im Kundenportal', 'hoch'],
      ['Vorabinformation erhalten – Zuschlag an Mitbewerber', 'mittel'],
      ['Kündigung zum 31.01.2027 erhalten', 'mittel'],
      ['Bitte um Rückruf', 'niedrig'],
      ['Nachtrag', null],
    ]);
    expect(zeilen[0]).toMatchObject({
      nummer: 'A-2026-0137',
      status: 'neu',
      unternehmen: 'Beispiel Logistik AG',
      mandant: { id: erika.id, name: 'Erika Mustermann', rolle: 'mandant' },
      rechtsgebiet: 'datenschutzrecht',
      kiStatus: 'gueltig',
    });
    expect(zeilen[0]!.fristen!.length).toBeGreaterThan(0);
    expect(zeilen[0]!.fristen![0]).not.toHaveProperty('quelleId');
    expect(zeilen[4]).toMatchObject({ kiStatus: 'ungueltig', fristen: [] });
    expect(zeilen[0]).not.toHaveProperty('geoeffnetVon');
  });

  it('Mara: nur die eigenen, ohne Einordnung, neueste zuerst (nicht nach Dringlichkeit)', async () => {
    const e = await eingang();
    const zeilen = await liste(e.app, mara);
    expect(zeilen.map((z) => z.id)).toEqual([e.ohne.id, e.vorab.id]);
    expect(Object.keys(zeilen[1]!).sort()).toEqual([
      'betreff',
      'erstelltAm',
      'id',
      'nummer',
      'status',
      'unternehmen',
    ]);
    expect(Object.keys(zeilen[0]!).sort()).toEqual([
      'betreff',
      'erstelltAm',
      'id',
      'nummer',
      'status',
    ]);
  });

  it('filtert nach Status, Rechtsgebiet und Dringlichkeit (wirksame Einordnung)', async () => {
    const e = await eingang();
    await post(e.app, sven, `/anfragen/${e.vorab.id}/oeffnen`);
    const ids = async (query: string) => (await liste(e.app, paula, query)).map((z) => z.id);
    expect(await ids('?dringlichkeit=hoch')).toEqual([e.datenpanne.id]);
    expect(await ids('?rechtsgebiet=arbeitsrecht')).toEqual([e.kuendigung.id]);
    expect(await ids('?status=in_pruefung')).toEqual([e.vorab.id]);
    expect(await ids('?status=neu&dringlichkeit=mittel')).toEqual([e.kuendigung.id]);
    expect((await liste(e.app, mara, '?status=neu')).map((z) => z.id)).toEqual([e.ohne.id]);
  });

  it.each(['?status=offen', '?dringlichkeit=HOCH', '?rechtsgebiet=mietrecht'])(
    'unbekannter Filterwert %s: 400',
    async (query) => {
      const { app } = await makeTriageApp();
      const res = await get(app, sven, `/anfragen${query}`);
      expect(res.status).toBe(400);
      expect(await expectContract(res, 'listAnfragen')).toMatchObject({
        title: 'Ungültige Anfrage',
      });
    },
  );

  it.each(['?rechtsgebiet=vergaberecht', '?dringlichkeit=hoch'])(
    'Mara filtert nach Einordnung (%s): 403, sonst ließe sie sich erraten',
    async (query) => {
      const e = await eingang();
      const res = await get(e.app, mara, `/anfragen${query}`);
      expect(res.status).toBe(403);
      await expectContract(res, 'listAnfragen');
    },
  );

  it('ohne Anmeldung: 401', async () => {
    const { app } = await makeTriageApp();
    const res = await app.request('/api/anfragen');
    expect(res.status).toBe(401);
    await expectContract(res, 'listAnfragen');
  });
});

describe('getAnfrage', () => {
  it('Mara: fremde Anfrage (für Sven sichtbar) → 404', async () => {
    const { app } = await makeTriageApp();
    const fremd = await anlegen(app, erika, beispiel('datenpanne'));
    await detail(app, sven, fremd.id);
    const res = await get(app, mara, `/anfragen/${fremd.id}`);
    expect(res.status).toBe(404);
    await expectContract(res, 'getAnfrage');
  });

  it('Mara: eigene Anfrage ohne KI-Felder', async () => {
    const { app } = await makeTriageApp();
    const eigen = await anlegen(app, mara, beispiel('vorabinformation'));
    const d = await detail(app, mara, eigen.id);
    expect(Object.keys(d).sort()).toEqual([
      'betreff',
      'erstelltAm',
      'id',
      'mandant',
      'nummer',
      'status',
      'text',
      'unternehmen',
    ]);
  });

  it.each(['00000000-0000-4000-8000-00000000dead', 'keine-uuid'])(
    'unbekannte Kennung %s: 404',
    async (id) => {
      const { app } = await makeTriageApp();
      const res = await get(app, sven, `/anfragen/${id}`);
      expect(res.status).toBe(404);
      await expectContract(res, 'getAnfrage');
    },
  );

  it('ohne Anmeldung: 401', async () => {
    const { app } = await makeTriageApp();
    const res = await app.request('/api/anfragen/00000000-0000-4000-8000-00000000dead');
    expect(res.status).toBe(401);
    await expectContract(res, 'getAnfrage');
  });
});

describe('openAnfrage', () => {
  it.each([mara, sven, paula])(
    '$name: folgt der Rechte-Matrix (anfrage:oeffnen), sonst 403 und der Status bleibt neu',
    async (user) => {
      const { app } = await makeTriageApp();
      const a = await anlegen(app, mara, beispiel('vorabinformation'));
      const darf = can(user, 'anfrage:oeffnen');
      const res = await post(app, user, `/anfragen/${a.id}/oeffnen`);
      expect(res.status).toBe(darf ? 200 : 403);
      await expectContract(res, 'openAnfrage');
      expect((await detail(app, sven, a.id)).status).toBe(darf ? 'in_pruefung' : 'neu');
    },
  );

  it('Sven öffnet: in_pruefung, geoeffnetVon Sven, ein Verlaufseintrag; zweites Öffnen ändert nichts', async () => {
    const { app, uhr } = await makeTriageApp();
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    uhr.stelle('2026-12-20T10:12:00+01:00');
    const res = await post(app, sven, `/anfragen/${a.id}/oeffnen`);
    expect(res.status).toBe(200);
    const d = (await expectContract(res, 'openAnfrage')) as Awaited<ReturnType<typeof detail>>;
    expect(d).toMatchObject({ status: 'in_pruefung', geoeffnetVon: personSven });
    expect(d.triage?.gueltig).toBe(true);
    expect(d.verlauf?.at(-1)).toEqual({
      zeit: '2026-12-20T09:12:00.000Z',
      art: 'geoeffnet',
      text: 'Geöffnet',
      person: personSven,
    });

    uhr.stelle('2026-12-20T10:30:00+01:00');
    const nochmal = (await expectContract(
      await post(app, sven, `/anfragen/${a.id}/oeffnen`),
      'openAnfrage',
    )) as typeof d;
    expect(nochmal.verlauf).toEqual(d.verlauf);
    expect((await liste(app, mara))[0]).toMatchObject({ status: 'in_pruefung' });
  });

  it('Paula öffnet danach: ein Eintrag mehr, geoeffnetVon bleibt Sven', async () => {
    const { app } = await makeTriageApp();
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    await post(app, sven, `/anfragen/${a.id}/oeffnen`);
    const res = await post(app, paula, `/anfragen/${a.id}/oeffnen`);
    const d = (await expectContract(res, 'openAnfrage')) as Awaited<ReturnType<typeof detail>>;
    expect(d.geoeffnetVon).toEqual(personSven);
    expect(d.verlauf?.filter((v) => v.art === 'geoeffnet').map((v) => v.person)).toEqual([
      personSven,
      personPaula,
    ]);
    expect((await liste(app, paula))[0]).toMatchObject({ geoeffnetVon: personSven });
  });

  it('entschiedene Anfrage bleibt unverändert (200, kein neuer Eintrag)', async () => {
    const { app } = await makeTriageApp();
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    await post(app, sven, `/anfragen/${a.id}/entscheidungen`, { aktion: 'annehmen' });
    const vorher = await detail(app, paula, a.id);
    const res = await post(app, paula, `/anfragen/${a.id}/oeffnen`);
    expect(res.status).toBe(200);
    expect(await expectContract(res, 'openAnfrage')).toEqual(vorher);
    expect(vorher.status).toBe('angenommen');
  });

  it('Mara: 403 (auch für die eigene Anfrage), der Status bleibt neu', async () => {
    const { app } = await makeTriageApp();
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    const res = await post(app, mara, `/anfragen/${a.id}/oeffnen`);
    expect(res.status).toBe(403);
    await expectContract(res, 'openAnfrage');
    expect((await detail(app, sven, a.id)).status).toBe('neu');
  });

  it('unbekannte Kennung: 404; ohne Anmeldung: 401', async () => {
    const { app } = await makeTriageApp();
    const res = await post(app, sven, '/anfragen/00000000-0000-4000-8000-00000000dead/oeffnen');
    expect(res.status).toBe(404);
    await expectContract(res, 'openAnfrage');
    const anonym = await app.request('/api/anfragen/00000000-0000-4000-8000-00000000dead/oeffnen', {
      method: 'POST',
    });
    expect(anonym.status).toBe(401);
    await expectContract(anonym, 'openAnfrage');
  });
});

describe('startTriage', () => {
  it('Sven startet die Triage neu: 200, gespeichert, Status unverändert', async () => {
    const { app } = await makeTriageApp();
    const a = await anlegen(app, mara, beispiel('datenpanne'));
    const res = await post(app, sven, `/anfragen/${a.id}/triage`);
    expect(res.status).toBe(200);
    const triage = (await expectContract(res, 'startTriage')) as Triage;
    expect(triage).toMatchObject({
      gueltig: true,
      rechtsgebiet: 'datenschutzrecht',
      dringlichkeit: 'hoch',
    });
    const d = await detail(app, sven, a.id);
    expect(d.status).toBe('neu');
    expect(d.triage?.id).toBe(triage.id);
    expect(d.verlauf?.map((v) => v.art)).toEqual(['eingegangen', 'triage', 'triage']);
  });

  it('ersetzt einen ungültigen Vorschlag, wenn die KI wieder antwortet', async () => {
    let aus = true;
    const mock = new MockProvider(mockRegeln(DEMO_STICHTAG));
    const ai: AiProvider = {
      name: 'mock',
      generate: (req) => (aus ? Promise.reject(new ProviderError('aus')) : mock.generate(req)),
    };
    const { app } = await makeTriageApp({ ai });
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    expect((await liste(app, sven))[0]?.kiStatus).toBe('ungueltig');
    aus = false;
    await expectContract(await post(app, paula, `/anfragen/${a.id}/triage`), 'startTriage');
    expect((await liste(app, sven))[0]).toMatchObject({
      kiStatus: 'gueltig',
      rechtsgebiet: 'vergaberecht',
    });
  });

  it('Mara: 403', async () => {
    const { app } = await makeTriageApp();
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    const res = await post(app, mara, `/anfragen/${a.id}/triage`);
    expect(res.status).toBe(403);
    await expectContract(res, 'startTriage');
  });

  it('entschiedene Anfrage: 409', async () => {
    const { app } = await makeTriageApp();
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    await post(app, sven, `/anfragen/${a.id}/entscheidungen`, { aktion: 'annehmen' });
    const res = await post(app, sven, `/anfragen/${a.id}/triage`);
    expect(res.status).toBe(409);
    expect(await expectContract(res, 'startTriage')).toMatchObject({
      detail: 'Diese Anfrage ist bereits entschieden.',
    });
  });

  it('Entscheidung, während die KI noch rechnet: 409, keine Triage nach der Entscheidung', async () => {
    const mock = new MockProvider(mockRegeln(DEMO_STICHTAG));
    let sperre: Promise<void> | null = null;
    let freigeben = () => {};
    let gestartet = () => {};
    const laeuft = new Promise<void>((r) => (gestartet = r));
    const ai: AiProvider = {
      name: 'mock',
      generate: async (req) => {
        if (sperre) {
          gestartet();
          await sperre;
        }
        return mock.generate(req);
      },
    };
    const { app, memory } = await makeTriageApp({ ai });
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    sperre = new Promise<void>((r) => (freigeben = r));
    const neustart = post(app, sven, `/anfragen/${a.id}/triage`);
    await laeuft;
    const entscheidung = await post(app, paula, `/anfragen/${a.id}/entscheidungen`, {
      aktion: 'annehmen',
    });
    expect(entscheidung.status).toBe(201);
    freigeben();
    const res = await neustart;
    expect(res.status).toBe(409);
    expect(await expectContract(res, 'startTriage')).toMatchObject({
      detail: 'Diese Anfrage ist bereits entschieden.',
    });
    expect(memory.state().triagen).toHaveLength(1);
    expect((await detail(app, sven, a.id)).verlauf?.map((v) => v.art)).toEqual([
      'eingegangen',
      'triage',
      'entschieden',
    ]);
  });

  it('ohne eingerichtete KI: 503', async () => {
    const { app } = makeApp();
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    const res = await post(app, sven, `/anfragen/${a.id}/triage`);
    expect(res.status).toBe(503);
    await expectContract(res, 'startTriage');
  });

  it('ohne KI-Dienst (Schreibweg der Triage): 503, die Kanzlei schreibt nicht selbst', async () => {
    const { app, memory } = await makeTriageApp({ kiDienst: undefined });
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    const res = await post(app, sven, `/anfragen/${a.id}/triage`);
    expect(res.status).toBe(503);
    expect(await expectContract(res, 'startTriage')).toMatchObject({
      detail: 'Für die Triage fehlen KI-Anbieter, Wissensbasis oder KI-Dienst.',
    });
    expect(memory.state().triagen).toEqual([]);
  });

  it('Neustart über den KI-Dienst: Antwort = gespeicherte Triage, kein Personenbezug im Verlauf', async () => {
    const { app } = await makeTriageApp();
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    const res = await post(app, sven, `/anfragen/${a.id}/triage`);
    expect(res.status).toBe(200);
    const triage = await expectContract(res, 'startTriage');
    const d = await detail(app, sven, a.id);
    expect(d.triage).toEqual(triage);
    expect(d.verlauf?.at(-1)).toMatchObject({ art: 'triage' });
    expect(d.verlauf?.at(-1)).not.toHaveProperty('person');
  });

  it('unbekannte Kennung: 404; ohne Anmeldung: 401', async () => {
    const { app } = await makeTriageApp();
    const res = await post(app, sven, '/anfragen/00000000-0000-4000-8000-00000000dead/triage');
    expect(res.status).toBe(404);
    await expectContract(res, 'startTriage');
    const anonym = await app.request('/api/anfragen/00000000-0000-4000-8000-00000000dead/triage', {
      method: 'POST',
    });
    expect(anonym.status).toBe(401);
    await expectContract(anonym, 'startTriage');
  });
});

describe('Mara probiert Kanzlei-Wege', () => {
  it('nie Triage, Entscheidungen oder Verlauf in ihren Antworten', async () => {
    const { app } = await makeTriageApp();
    const eigen = await anlegen(app, mara, beispiel('vorabinformation'));
    await post(app, sven, `/anfragen/${eigen.id}/oeffnen`);
    await post(app, paula, `/anfragen/${eigen.id}/entscheidungen`, {
      aktion: 'korrigieren',
      dringlichkeit: 'hoch',
    });
    const texte = [
      await (await get(app, mara, '/anfragen')).text(),
      await (await get(app, mara, `/anfragen/${eigen.id}`)).text(),
      await (await app.request('/api/anfragen', json(mara, beispiel('vorabinformation')))).text(),
    ];
    for (const text of texte) {
      expect(text).not.toMatch(
        /triage|entscheidung|verlauf|rechtsgebiet|dringlichkeit|kiStatus|fristen|geoeffnetVon|zugewiesenAn|Sven|Paula/i,
      );
    }
    const eigenesDetail = JSON.parse(texte[1]!) as { status: string };
    expect(eigenesDetail.status).toBe('angenommen');
  });

  it('Token einer Beispiel-Mandantin sieht nur deren Anfrage', async () => {
    const { app } = await makeTriageApp();
    await anlegen(app, mara, beispiel('vorabinformation'));
    const fremd = await anlegen(app, erika, beispiel('datenpanne'));
    const res = await app.request('/api/anfragen', { headers: bearer(erika) });
    const { eintraege } = (await expectContract(res, 'listAnfragen')) as {
      eintraege: { id: string }[];
    };
    expect(eintraege.map((e) => e.id)).toEqual([fremd.id]);
  });
});
