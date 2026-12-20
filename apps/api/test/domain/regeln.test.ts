import { describe, expect, it } from 'vitest';
import {
  entschiedeneWerte,
  kiEinordnung,
  pruefeEntscheidung,
  REGEL_ABLEHNEN,
  REGEL_KORRIGIEREN,
  REGEL_WEITERLEITEN,
  STATUS_NACH_AKTION,
  wirksameEinordnung,
} from '../../src/domain/regeln.ts';
import type { EntscheidungRow, TriageRow } from '../../src/domain/types.ts';

const KANZLEI = ['sven', 'paula'];
const ctx = { kanzleiIds: KANZLEI };

const pruefungen = {
  formatGueltig: true,
  zitate: { woertlich: 0, gesamt: 0 },
  quellen: { ausSuche: 0, gesamt: 0 },
};
const gueltig = {
  id: 't',
  anfrageId: 'a',
  erstelltAm: '2026-12-20T08:00:00.000Z',
  gueltig: true,
  antwort: {
    rechtsgebiet: 'vergaberecht',
    dringlichkeit: 'mittel',
    dringlichkeitGrund: 'g',
    zusammenfassung: 'z',
    fristen: [],
    offeneFragen: [],
    quellen: [],
  },
  treffer: [],
  modell: 'm',
  herkunft: 'live',
  versuche: 1,
  pruefungen,
} satisfies TriageRow;
const ungueltig = {
  id: 't',
  anfrageId: 'a',
  erstelltAm: '2026-12-20T08:00:00.000Z',
  gueltig: false,
  fehler: ['x'],
  treffer: [],
  versuche: 2,
  pruefungen,
} satisfies TriageRow;

describe('pruefeEntscheidung', () => {
  it('annehmen braucht nichts', () => {
    expect(pruefeEntscheidung({ aktion: 'annehmen' }, ctx)).toBeNull();
  });
  it('korrigieren braucht Rechtsgebiet oder Dringlichkeit (eines genügt)', () => {
    expect(pruefeEntscheidung({ aktion: 'korrigieren' }, ctx)).toBe(REGEL_KORRIGIEREN);
    expect(pruefeEntscheidung({ aktion: 'korrigieren', begruendung: 'x' }, ctx)).toBe(
      REGEL_KORRIGIEREN,
    );
    expect(pruefeEntscheidung({ aktion: 'korrigieren', dringlichkeit: 'hoch' }, ctx)).toBeNull();
    expect(
      pruefeEntscheidung({ aktion: 'korrigieren', rechtsgebiet: 'sonstiges' }, ctx),
    ).toBeNull();
  });
  it('ablehnen braucht eine Begründung, die nicht nur aus Leerzeichen besteht', () => {
    expect(pruefeEntscheidung({ aktion: 'ablehnen' }, ctx)).toBe(REGEL_ABLEHNEN);
    expect(pruefeEntscheidung({ aktion: 'ablehnen', begruendung: ' \t\n' }, ctx)).toBe(
      REGEL_ABLEHNEN,
    );
    expect(pruefeEntscheidung({ aktion: 'ablehnen', begruendung: 'Kein Mandat' }, ctx)).toBeNull();
  });
  it('weiterleiten braucht eine Person der Kanzlei', () => {
    expect(pruefeEntscheidung({ aktion: 'weiterleiten' }, ctx)).toBe(REGEL_WEITERLEITEN);
    expect(pruefeEntscheidung({ aktion: 'weiterleiten', an: 'mara' }, ctx)).toBe(
      REGEL_WEITERLEITEN,
    );
    expect(pruefeEntscheidung({ aktion: 'weiterleiten', an: 'sven' }, ctx)).toBeNull();
  });
  it('Meldungen wörtlich', () => {
    expect([REGEL_KORRIGIEREN, REGEL_ABLEHNEN, REGEL_WEITERLEITEN]).toEqual([
      'Für „korrigieren“ fehlt Rechtsgebiet oder Dringlichkeit.',
      'Für „ablehnen“ ist eine Begründung nötig.',
      'Für „weiterleiten“ fehlt eine gültige Person aus der Kanzlei.',
    ]);
  });
});

describe('Status und Einordnung', () => {
  it('Status nach der Aktion', () => {
    expect(STATUS_NACH_AKTION).toEqual({
      annehmen: 'angenommen',
      korrigieren: 'angenommen',
      ablehnen: 'abgelehnt',
      weiterleiten: 'weitergeleitet',
    });
  });

  it('KI-Einordnung nur aus einer gültigen Triage', () => {
    expect(kiEinordnung(gueltig)).toEqual({
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'mittel',
    });
    expect(kiEinordnung(ungueltig)).toEqual({ rechtsgebiet: null, dringlichkeit: null });
    expect(kiEinordnung(null)).toEqual({ rechtsgebiet: null, dringlichkeit: null });
  });

  it('entschiedene Werte: Angaben der Person, fehlende aus dem Vorschlag; ablehnen nur Angaben', () => {
    const vorher = kiEinordnung(gueltig);
    expect(entschiedeneWerte({ aktion: 'annehmen' }, vorher)).toEqual(vorher);
    expect(entschiedeneWerte({ aktion: 'korrigieren', dringlichkeit: 'hoch' }, vorher)).toEqual({
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'hoch',
    });
    expect(entschiedeneWerte({ aktion: 'ablehnen', begruendung: 'x' }, vorher)).toEqual({
      rechtsgebiet: null,
      dringlichkeit: null,
    });
  });

  it('weiterleiten: ohne Angaben der Vorschlag, mit Angaben diese (je Feld)', () => {
    const vorher = kiEinordnung(gueltig);
    expect(entschiedeneWerte({ aktion: 'weiterleiten', an: 'sven' }, vorher)).toEqual(vorher);
    expect(
      entschiedeneWerte(
        { aktion: 'weiterleiten', an: 'sven', rechtsgebiet: 'gesellschaftsrecht' },
        vorher,
      ),
    ).toEqual({ rechtsgebiet: 'gesellschaftsrecht', dringlichkeit: 'mittel' });
    expect(
      entschiedeneWerte(
        { aktion: 'weiterleiten', an: 'sven', rechtsgebiet: 'arbeitsrecht', dringlichkeit: 'hoch' },
        kiEinordnung(ungueltig),
      ),
    ).toEqual({ rechtsgebiet: 'arbeitsrecht', dringlichkeit: 'hoch' });
  });

  it('ablehnen mit ausdrücklichen Werten: genau diese, fehlende bleiben leer (kein Vorschlag)', () => {
    const vorher = kiEinordnung(gueltig);
    expect(
      entschiedeneWerte(
        {
          aktion: 'ablehnen',
          begruendung: 'x',
          rechtsgebiet: 'sonstiges',
          dringlichkeit: 'niedrig',
        },
        vorher,
      ),
    ).toEqual({ rechtsgebiet: 'sonstiges', dringlichkeit: 'niedrig' });
    expect(
      entschiedeneWerte({ aktion: 'ablehnen', begruendung: 'x', dringlichkeit: 'hoch' }, vorher),
    ).toEqual({ rechtsgebiet: null, dringlichkeit: 'hoch' });
  });

  it('wirksame Einordnung: je Feld Entscheidung vor gültigem KI-Vorschlag', () => {
    const entscheidung = {
      rechtsgebiet: null,
      dringlichkeit: 'hoch',
    } as Pick<EntscheidungRow, 'rechtsgebiet' | 'dringlichkeit'> as EntscheidungRow;
    expect(wirksameEinordnung(gueltig, entscheidung)).toEqual({
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'hoch',
    });
    expect(wirksameEinordnung(ungueltig, null)).toEqual({
      rechtsgebiet: null,
      dringlichkeit: null,
    });
  });
});
