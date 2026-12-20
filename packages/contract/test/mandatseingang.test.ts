import { describe, expect, it } from 'vitest';
import { createContractValidator, spec } from '../src/index.ts';

const v = createContractValidator(spec);
const uuid = '3f2b8c1e-5d4a-4c8e-9b1a-2e7d6f5a4b3c';
const person = { id: uuid, name: 'Mara Mandantin', rolle: 'mandant' };
const text20 = 'x'.repeat(20);

const triage = {
  id: uuid,
  gueltig: true,
  fehler: [],
  rechtsgebiet: 'vergaberecht',
  dringlichkeit: 'hoch',
  fristen: [
    {
      beschreibung: 'Ende der Wartefrist',
      kurz: 'Wartefrist',
      datum: '2026-12-24',
      zitat: 'Am 14.12.',
      quelleId: 'p1',
    },
  ],
  offeneFragen: [],
  quellen: ['p1'],
  treffer: [
    {
      passageId: 'p1',
      titel: '§ 134 GWB',
      art: 'gesetz',
      dokument: 'GWB',
      auszug: 'Ein Vertrag darf erst …',
      rang: 1,
      methode: 'hybrid',
      gefundeneBegriffe: ['Information'],
      raenge: { bm25: 1, vektor: 1 },
    },
  ],
  pruefungen: {
    formatGueltig: true,
    zitate: { woertlich: 2, gesamt: 2 },
    quellen: { ausSuche: 3, gesamt: 3 },
  },
  modell: 'claude',
  herkunft: 'aufgezeichnet',
  aufgezeichnetAm: '2026-12-20T10:00:00Z',
  versuche: 1,
  erstelltAm: '2026-12-20T10:00:00Z',
};

describe('operations', () => {
  it('lists exactly the 10 operations', () => {
    expect(v.operations.map((o) => o.operationId).sort()).toEqual(
      [
        'createAnfrage',
        'createEntscheidung',
        'exportTraining',
        'getAnfrage',
        'getMe',
        'health',
        'listAnfragen',
        'listPersonen',
        'openAnfrage',
        'startTriage',
      ].sort(),
    );
  });
});

describe('AnfrageNeu', () => {
  const ok = { betreff: 'Kündigung', text: text20 };
  it('accepts a minimal body', () => {
    expect(v.validateRequestBody('createAnfrage', ok)).toEqual({ ok: true });
  });
  it('rejects a 19-char text', () => {
    expect(v.validateRequestBody('createAnfrage', { ...ok, text: 'x'.repeat(19) }).ok).toBe(false);
  });
  it('rejects a 10,001-char text and accepts 10,000', () => {
    expect(v.validateRequestBody('createAnfrage', { ...ok, text: 'x'.repeat(10001) }).ok).toBe(
      false,
    );
    expect(v.validateRequestBody('createAnfrage', { ...ok, text: 'x'.repeat(10000) }).ok).toBe(
      true,
    );
  });
  it('rejects an extra field', () => {
    expect(v.validateRequestBody('createAnfrage', { ...ok, status: 'angenommen' }).ok).toBe(false);
  });
});

describe('EntscheidungNeu', () => {
  it('accepts a known aktion', () => {
    expect(v.validateRequestBody('createEntscheidung', { aktion: 'annehmen' })).toEqual({
      ok: true,
    });
  });
  it('rejects an unknown aktion', () => {
    expect(v.validateRequestBody('createEntscheidung', { aktion: 'loeschen' }).ok).toBe(false);
  });
  it('rejects a begruendung over 1000 chars', () => {
    expect(
      v.validateRequestBody('createEntscheidung', {
        aktion: 'ablehnen',
        begruendung: 'x'.repeat(1001),
      }).ok,
    ).toBe(false);
  });
});

describe('Triage', () => {
  it('accepts a complete triage', () => {
    expect(v.validateResponse('startTriage', 200, triage)).toEqual({ ok: true });
  });
  it('rejects an unknown herkunft', () => {
    expect(v.validateResponse('startTriage', 200, { ...triage, herkunft: 'erfunden' }).ok).toBe(
      false,
    );
  });
  it('rejects a triage without pruefungen', () => {
    const ohne: Record<string, unknown> = { ...triage };
    delete ohne.pruefungen;
    expect(v.validateResponse('startTriage', 200, ohne).ok).toBe(false);
  });
  it('rejects an unknown Treffer art', () => {
    const falsch = { ...triage, treffer: [{ ...triage.treffer[0], art: 'Gesetz' }] };
    expect(v.validateResponse('startTriage', 200, falsch).ok).toBe(false);
  });
  it('rejects a Treffer excerpt over 300 chars', () => {
    const lang = { ...triage, treffer: [{ ...triage.treffer[0], auszug: 'x'.repeat(301) }] };
    expect(v.validateResponse('startTriage', 200, lang).ok).toBe(false);
  });
});

describe('AnfrageKurz / AnfrageDetail', () => {
  const kurz = {
    id: uuid,
    nummer: 'A-2026-0142',
    betreff: 'B',
    status: 'neu',
    erstelltAm: '2026-12-19T08:47:00Z',
  };
  it('accepts the Mandant view and the Kanzlei view', () => {
    expect(v.validateResponse('listAnfragen', 200, { eintraege: [kurz] })).toEqual({ ok: true });
    const voll = {
      ...kurz,
      mandant: person,
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'hoch',
      kiStatus: 'gueltig',
      fristen: triage.fristen,
    };
    expect(v.validateResponse('listAnfragen', 200, { eintraege: [voll] })).toEqual({ ok: true });
  });
  it('rejects a bad nummer', () => {
    expect(
      v.validateResponse('listAnfragen', 200, { eintraege: [{ ...kurz, nummer: 'X-1' }] }).ok,
    ).toBe(false);
  });
  it('accepts a Detail with triage and verlauf', () => {
    const detail = {
      ...kurz,
      text: text20,
      mandant: person,
      triage,
      entscheidungen: [],
      verlauf: [
        { zeit: '2026-12-19T08:47:00Z', art: 'eingegangen', text: 'Anfrage eingegangen', person },
      ],
    };
    expect(v.validateResponse('getAnfrage', 200, detail)).toEqual({ ok: true });
    expect(v.validateResponse('openAnfrage', 200, detail)).toEqual({ ok: true });
  });
});

describe('Weitere Antworten', () => {
  it('describes the export as ndjson text', () => {
    expect(v.validateResponse('exportTraining', 200, '{"a":1}\n')).toEqual({ ok: true });
  });
  it('accepts a Personenliste', () => {
    expect(v.validateResponse('listPersonen', 200, { eintraege: [person] })).toEqual({ ok: true });
  });
  it('describes the error statuses of the brief', () => {
    const problem = { type: 'about:blank', title: 'x', status: 409 };
    for (const [id, status] of [
      ['createAnfrage', 413],
      ['startTriage', 409],
      ['createEntscheidung', 409],
      ['listAnfragen', 400],
      ['getAnfrage', 404],
      ['openAnfrage', 403],
      ['listPersonen', 403],
      ['exportTraining', 403],
    ] as const) {
      expect(v.validateResponse(id, status, { ...problem, status }), `${id} ${status}`).toEqual({
        ok: true,
      });
    }
  });
});

describe('Grenzen der Eingaben', () => {
  const ok = { betreff: 'Kündigung', text: text20 };
  it('betreff: 2 Zeichen abgelehnt, 3 und 200 angenommen, 201 abgelehnt', () => {
    const mit = (betreff: string) => v.validateRequestBody('createAnfrage', { ...ok, betreff }).ok;
    expect(mit('ab')).toBe(false);
    expect(mit('abc')).toBe(true);
    expect(mit('x'.repeat(200))).toBe(true);
    expect(mit('x'.repeat(201))).toBe(false);
  });
  it('unternehmen: 200 Zeichen angenommen, 201 abgelehnt', () => {
    const mit = (unternehmen: string) =>
      v.validateRequestBody('createAnfrage', { ...ok, unternehmen }).ok;
    expect(mit('x'.repeat(200))).toBe(true);
    expect(mit('x'.repeat(201))).toBe(false);
  });
  it('EntscheidungNeu: `an` muss eine uuid sein', () => {
    expect(
      v.validateRequestBody('createEntscheidung', { aktion: 'weiterleiten', an: uuid }).ok,
    ).toBe(true);
    expect(
      v.validateRequestBody('createEntscheidung', { aktion: 'weiterleiten', an: 'sven' }).ok,
    ).toBe(false);
  });
  it('EntscheidungNeu: ein zusätzliches Feld wird abgelehnt', () => {
    expect(
      v.validateRequestBody('createEntscheidung', { aktion: 'annehmen', entschiedenVon: uuid }).ok,
    ).toBe(false);
  });
});

describe('Grenzen der Antworten', () => {
  const frist = triage.fristen[0]!;
  it('Frist.kurz: 0 und 41 Zeichen abgelehnt, 1 und 40 angenommen', () => {
    const mit = (kurz: string) =>
      v.validateResponse('startTriage', 200, { ...triage, fristen: [{ ...frist, kurz }] }).ok;
    expect(mit('')).toBe(false);
    expect(mit('x')).toBe(true);
    expect(mit('x'.repeat(40))).toBe(true);
    expect(mit('x'.repeat(41))).toBe(false);
  });
  it('Treffer.quelleUrl muss eine URI sein', () => {
    const mit = (quelleUrl: string) =>
      v.validateResponse('startTriage', 200, {
        ...triage,
        treffer: [{ ...triage.treffer[0], quelleUrl }],
      }).ok;
    expect(mit('https://www.gesetze-im-internet.de/gwb/__134.html')).toBe(true);
    expect(mit('keine Adresse')).toBe(false);
  });
  it('Person: unbekannte Rolle abgelehnt', () => {
    expect(
      v.validateResponse('listPersonen', 200, { eintraege: [{ ...person, rolle: 'admin' }] }).ok,
    ).toBe(false);
  });
  it('AnfrageKurz: unbekannter kiStatus abgelehnt', () => {
    const kurz = {
      id: uuid,
      nummer: 'A-2026-0136',
      betreff: 'B',
      status: 'neu',
      erstelltAm: '2026-12-19T08:47:00Z',
    };
    expect(
      v.validateResponse('listAnfragen', 200, { eintraege: [{ ...kurz, kiStatus: 'gueltig' }] }).ok,
    ).toBe(true);
    expect(
      v.validateResponse('listAnfragen', 200, { eintraege: [{ ...kurz, kiStatus: 'kaputt' }] }).ok,
    ).toBe(false);
  });
  it('Me.unternehmen: 200 Zeichen angenommen, 201 abgelehnt', () => {
    const me = { id: uuid, email: 'mara@musterkanzlei.test', name: 'Mara', rolle: 'mandant' };
    expect(v.validateResponse('getMe', 200, { ...me, unternehmen: 'x'.repeat(200) }).ok).toBe(true);
    expect(v.validateResponse('getMe', 200, { ...me, unternehmen: 'x'.repeat(201) }).ok).toBe(
      false,
    );
  });
  it('ein nicht beschriebener Status schlägt fehl', () => {
    const problem = { type: 'about:blank', title: 'x', status: 403 };
    expect(v.validateResponse('getAnfrage', 403, problem).ok).toBe(false);
    expect(v.validateResponse('createAnfrage', 409, { ...problem, status: 409 }).ok).toBe(false);
    expect(v.validateResponse('health', 500, { ...problem, status: 500 }).ok).toBe(false);
  });
  it('beschreibt 403 für listAnfragen (Klassifikations-Filter der Mandant:in) und 503 für startTriage', () => {
    const problem = { type: 'about:blank', title: 'x' };
    expect(v.validateResponse('listAnfragen', 403, { ...problem, status: 403 })).toEqual({
      ok: true,
    });
    expect(v.validateResponse('startTriage', 503, { ...problem, status: 503 })).toEqual({
      ok: true,
    });
  });
});

describe('Beschreibungen', () => {
  type Op = { description?: string; responses: Record<string, { description?: string }> };
  const paths = spec.paths as unknown as Record<string, Record<string, Op>>;
  it('getAnfrage erklärt 404 (nicht 403) für fremde Anfragen', () => {
    expect(paths['/anfragen/{id}']!.get!.responses['404']).toBeDefined();
    expect(paths['/anfragen/{id}']!.get!.description).toMatch(/404/);
  });
  it('createAnfrage beschreibt die Triage beim Anlegen', () => {
    expect(paths['/anfragen']!.post!.description).toMatch(/Anlegen/);
    expect(paths['/anfragen']!.post!.description).not.toMatch(/getrennt/);
  });
  it('Triage.pruefungen hat eine Beschreibung', () => {
    const schemas = (
      spec.components as unknown as {
        schemas: Record<string, { properties: Record<string, { description?: string }> }>;
      }
    ).schemas;
    expect(schemas.Triage!.properties.pruefungen!.description).toBeTruthy();
  });
});
