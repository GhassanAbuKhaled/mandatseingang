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
    { beschreibung: 'Ende der Wartefrist', kurz: 'Wartefrist', datum: '2026-12-24', zitat: 'Am 14.12.', quelleId: 'p1' },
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
    expect(v.validateRequestBody('createAnfrage', { ...ok, text: 'x'.repeat(10001) }).ok).toBe(false);
    expect(v.validateRequestBody('createAnfrage', { ...ok, text: 'x'.repeat(10000) }).ok).toBe(true);
  });
  it('rejects an extra field', () => {
    expect(v.validateRequestBody('createAnfrage', { ...ok, status: 'angenommen' }).ok).toBe(false);
  });
});

describe('EntscheidungNeu', () => {
  it('accepts a known aktion', () => {
    expect(v.validateRequestBody('createEntscheidung', { aktion: 'annehmen' })).toEqual({ ok: true });
  });
  it('rejects an unknown aktion', () => {
    expect(v.validateRequestBody('createEntscheidung', { aktion: 'loeschen' }).ok).toBe(false);
  });
  it('rejects a begruendung over 1000 chars', () => {
    expect(
      v.validateRequestBody('createEntscheidung', { aktion: 'ablehnen', begruendung: 'x'.repeat(1001) }).ok,
    ).toBe(false);
  });
});

describe('Triage', () => {
  it('accepts a complete triage', () => {
    expect(v.validateResponse('startTriage', 200, triage)).toEqual({ ok: true });
  });
  it('rejects an unknown herkunft', () => {
    expect(v.validateResponse('startTriage', 200, { ...triage, herkunft: 'erfunden' }).ok).toBe(false);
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
  const kurz = { id: uuid, nummer: 'A-2026-0142', betreff: 'B', status: 'neu', erstelltAm: '2026-12-19T08:47:00Z' };
  it('accepts the Mandant view and the Kanzlei view', () => {
    expect(v.validateResponse('listAnfragen', 200, { eintraege: [kurz] })).toEqual({ ok: true });
    const voll = { ...kurz, mandant: person, rechtsgebiet: 'vergaberecht', dringlichkeit: 'hoch', kiStatus: 'gueltig', fristen: triage.fristen };
    expect(v.validateResponse('listAnfragen', 200, { eintraege: [voll] })).toEqual({ ok: true });
  });
  it('rejects a bad nummer', () => {
    expect(v.validateResponse('listAnfragen', 200, { eintraege: [{ ...kurz, nummer: 'X-1' }] }).ok).toBe(false);
  });
  it('accepts a Detail with triage and verlauf', () => {
    const detail = {
      ...kurz,
      text: text20,
      mandant: person,
      triage,
      entscheidungen: [],
      verlauf: [{ zeit: '2026-12-19T08:47:00Z', art: 'eingegangen', text: 'Anfrage eingegangen', person }],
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
      expect(v.validateResponse(id, status, { ...problem, status }), `${id} ${status}`).toEqual({ ok: true });
    }
  });
});
