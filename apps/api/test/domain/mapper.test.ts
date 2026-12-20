import { describe, expect, it } from 'vitest';
import { DEMO_PERSONEN } from '../../src/domain/personen.ts';
import {
  auszug,
  personenIndex,
  toAnfrageDetail,
  toAnfrageKurz,
  toEntscheidung,
  toFrist,
  toTreffer,
  toTriage,
  verlaufText,
} from '../../src/domain/mapper.ts';
import type { AnfrageRow, EntscheidungRow, TriageRow, VerlaufRow } from '../../src/domain/types.ts';
import { hit } from './fixtures.ts';

const personen = personenIndex(DEMO_PERSONEN);
const basis = { id: 'v', anfrageId: 'a', zeit: '2026-12-20T08:00:00.000Z', personId: null };

describe('auszug', () => {
  it('kurze Texte bleiben (Leerraum zusammengefasst)', () => {
    expect(auszug('  Ein  kurzer\n\nText. ')).toBe('Ein kurzer Text.');
  });
  it('lange Texte: höchstens 300 Zeichen, am Wortende gekürzt, mit …', () => {
    const text = 'Wort '.repeat(200);
    const a = auszug(text);
    expect(a.length).toBeLessThanOrEqual(300);
    expect(a.endsWith('Wort…')).toBe(true);
  });
  it('ohne Leerzeichen hart gekürzt', () => {
    expect(auszug('x'.repeat(400))).toHaveLength(300);
  });
});

describe('toTreffer', () => {
  it('übernimmt Rang, Methode, Begriffe; unbekannte Art ist ein Fehler', () => {
    const t = toTreffer({
      ...hit('gwb-134', 'gesetz', '§ 134 GWB', 'Text'),
      matchedTerms: ['zuschlag'],
    });
    expect(t).toMatchObject({
      passageId: 'gwb-134',
      art: 'gesetz',
      rang: 1,
      methode: 'bm25',
      gefundeneBegriffe: ['zuschlag'],
      raenge: { bm25: 1 },
    });
    expect(t).not.toHaveProperty('quelleUrl');
    expect(() => toTreffer(hit('x', 'Gesetz', 'X', 'Text'))).toThrow(/Unbekannte Art/);
  });
});

describe('verlaufText (Wortlaut wie im Entwurf, Bildschirm 2)', () => {
  it.each([
    [{ ...basis, art: 'eingegangen' as const }, 'Anfrage eingegangen'],
    [
      { ...basis, art: 'triage' as const, quellen: 4, gueltig: true },
      'KI-Triage erstellt · 4 Quellen gefunden, alle Prüfungen bestanden',
    ],
    [
      { ...basis, art: 'triage' as const, quellen: 1, gueltig: true },
      'KI-Triage erstellt · 1 Quelle gefunden, alle Prüfungen bestanden',
    ],
    [
      { ...basis, art: 'triage' as const, quellen: 0, gueltig: false },
      'KI-Triage erstellt · keine Quellen gefunden, KI-Vorschlag nicht verwendbar',
    ],
    [{ ...basis, art: 'geoeffnet' as const }, 'Geöffnet'],
    [
      { ...basis, art: 'entschieden' as const, aktion: 'annehmen' as const, an: null },
      'Angenommen',
    ],
    [
      { ...basis, art: 'entschieden' as const, aktion: 'korrigieren' as const, an: null },
      'Korrigiert und angenommen',
    ],
    [{ ...basis, art: 'entschieden' as const, aktion: 'ablehnen' as const, an: null }, 'Abgelehnt'],
    [
      {
        ...basis,
        art: 'entschieden' as const,
        aktion: 'weiterleiten' as const,
        an: '00000000-0000-4000-8000-000000000002',
      },
      'Weitergeleitet an Sven Sachbearbeiter',
    ],
  ])('%#: %s', (row, text) => {
    expect(verlaufText(row, personen)).toBe(text);
  });
});

const MARA = '00000000-0000-4000-8000-000000000001';
const SVEN = '00000000-0000-4000-8000-000000000002';
const PAULA = '00000000-0000-4000-8000-000000000003';

const pruefungen = {
  formatGueltig: true,
  zitate: { woertlich: 1, gesamt: 1 },
  quellen: { ausSuche: 1, gesamt: 1 },
};
const frist = {
  beschreibung: 'Rüge vor Ablauf der Wartefrist',
  kurz: 'Wartefrist',
  datum: '2026-12-29',
  zitat: 'Zuschlag an Mitbewerber',
  quelleId: 'gwb-134',
};
const triageGueltig: TriageRow = {
  id: 'b',
  anfrageId: 'a',
  erstelltAm: '2026-12-20T08:00:00.000Z',
  gueltig: true,
  antwort: {
    rechtsgebiet: 'vergaberecht',
    dringlichkeit: 'mittel',
    dringlichkeitGrund: 'Wartefrist läuft',
    zusammenfassung: 'Vorabinformation erhalten',
    fristen: [frist],
    offeneFragen: ['Welches Los?'],
    quellen: ['gwb-134'],
  },
  treffer: [hit('gwb-134', 'gesetz', '§ 134 GWB', 'Text')],
  modell: 'regeln',
  herkunft: 'regelbasiert',
  versuche: 1,
  pruefungen,
};
const triageUngueltig: TriageRow = {
  id: 'b2',
  anfrageId: 'a',
  erstelltAm: '2026-12-20T08:00:00.000Z',
  gueltig: false,
  fehler: ['Anbieter nicht erreichbar: aus'],
  treffer: [],
  versuche: 2,
  pruefungen: { ...pruefungen, formatGueltig: false },
};
const anfrage: AnfrageRow = {
  id: 'a',
  nummer: 'A-2026-0142',
  mandantId: MARA,
  betreff: 'Vorabinformation',
  text: 'Wir haben eine Vorabinformation erhalten.',
  unternehmen: 'Musterwerke GmbH',
  status: 'weitergeleitet',
  zugewiesenAn: SVEN,
  geoeffnetVon: PAULA,
  erstelltAm: '2026-12-19T07:47:00.000Z',
};
const entscheidung: EntscheidungRow = {
  id: 'e',
  anfrageId: 'a',
  aktion: 'weiterleiten',
  rechtsgebiet: 'vergaberecht',
  dringlichkeit: 'hoch',
  begruendung: null,
  an: SVEN,
  entschiedenVon: PAULA,
  vorher: { rechtsgebiet: 'vergaberecht', dringlichkeit: 'mittel' },
  erstelltAm: '2026-12-20T09:00:00.000Z',
};
const verlauf: VerlaufRow[] = [
  { ...basis, personId: MARA, art: 'eingegangen' },
  { ...basis, art: 'triage', quellen: 1, gueltig: true },
];

describe('toFrist', () => {
  it('übernimmt alle Felder', () => {
    expect(toFrist(frist)).toEqual(frist);
  });
  it('datum und quelleId null → Feld fehlt', () => {
    const f = toFrist({ ...frist, datum: null, quelleId: null });
    expect(f).toEqual({ beschreibung: frist.beschreibung, kurz: frist.kurz, zitat: frist.zitat });
    expect(f).not.toHaveProperty('datum');
    expect(f).not.toHaveProperty('quelleId');
  });
});

describe('toTriage', () => {
  it('gültig: Antwortfelder flach, Fristen gemappt, leere Fehlerliste', () => {
    expect(toTriage(triageGueltig)).toMatchObject({
      gueltig: true,
      fehler: [],
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'mittel',
      fristen: [frist],
      quellen: ['gwb-134'],
      modell: 'regeln',
      herkunft: 'regelbasiert',
    });
  });
  it('ungültig: Fehler, leere Listen, keine Einordnung; Modell und Herkunft mit Rückfallwerten', () => {
    const t = toTriage(triageUngueltig);
    expect(t).toMatchObject({
      gueltig: false,
      fehler: ['Anbieter nicht erreichbar: aus'],
      fristen: [],
      offeneFragen: [],
      quellen: [],
      modell: 'unbekannt',
      herkunft: 'live',
      versuche: 2,
    });
    for (const feld of ['rechtsgebiet', 'dringlichkeit', 'zusammenfassung', 'dringlichkeitGrund'])
      expect(t).not.toHaveProperty(feld);
    expect(
      toTriage({ ...triageUngueltig, modell: 'claude', herkunft: 'aufgezeichnet' }),
    ).toMatchObject({ modell: 'claude', herkunft: 'aufgezeichnet' });
  });
});

describe('toEntscheidung', () => {
  it('mit allen Angaben: Personen aufgelöst, vorher wie gespeichert', () => {
    expect(
      toEntscheidung({ ...entscheidung, begruendung: 'Partnerin zuständig' }, personen),
    ).toEqual({
      id: 'e',
      aktion: 'weiterleiten',
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'hoch',
      begruendung: 'Partnerin zuständig',
      an: { id: SVEN, name: 'Sven Sachbearbeiter', rolle: 'sachbearbeitung' },
      entschiedenVon: { id: PAULA, name: 'Paula Partnerin', rolle: 'partner' },
      vorher: { rechtsgebiet: 'vergaberecht', dringlichkeit: 'mittel' },
      erstelltAm: '2026-12-20T09:00:00.000Z',
    });
  });
  it('null → Feld fehlt (Einordnung, Begründung, an, vorher)', () => {
    const e = toEntscheidung(
      {
        ...entscheidung,
        aktion: 'ablehnen',
        rechtsgebiet: null,
        dringlichkeit: null,
        begruendung: null,
        an: null,
        vorher: { rechtsgebiet: null, dringlichkeit: null },
      },
      personen,
    );
    for (const feld of ['rechtsgebiet', 'dringlichkeit', 'begruendung', 'an'])
      expect(e).not.toHaveProperty(feld);
    expect(e.vorher).toEqual({});
  });
});

describe('toAnfrageKurz und toAnfrageDetail: Mandantin und Kanzlei', () => {
  const MANDANT_KURZ = ['betreff', 'erstelltAm', 'id', 'nummer', 'status', 'unternehmen'];

  it('Mandantin (Kurz): nur die sechs gemeinsamen Felder, auch wenn Triage und Entscheidung da sind', () => {
    const z = toAnfrageKurz(anfrage, triageGueltig, entscheidung, personen, 'mandant');
    expect(Object.keys(z).sort()).toEqual(MANDANT_KURZ);
  });

  it('Kanzlei (Kurz): Mandantin, wirksame Einordnung, KI-Status, Fristen, Personen', () => {
    expect(toAnfrageKurz(anfrage, triageGueltig, entscheidung, personen, 'kanzlei')).toEqual({
      id: 'a',
      nummer: 'A-2026-0142',
      betreff: 'Vorabinformation',
      status: 'weitergeleitet',
      erstelltAm: '2026-12-19T07:47:00.000Z',
      unternehmen: 'Musterwerke GmbH',
      mandant: { id: MARA, name: 'Mara Mandantin', rolle: 'mandant' },
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'hoch',
      kiStatus: 'gueltig',
      fristen: [frist],
      geoeffnetVon: { id: PAULA, name: 'Paula Partnerin', rolle: 'partner' },
      zugewiesenAn: { id: SVEN, name: 'Sven Sachbearbeiter', rolle: 'sachbearbeitung' },
    });
  });

  it('Kanzlei (Kurz) ohne gültige Triage: keine Einordnung, Fristen leer, KI-Status ungueltig/fehlt', () => {
    const offen = { ...anfrage, status: 'neu' as const, zugewiesenAn: null, geoeffnetVon: null };
    const ungueltig = toAnfrageKurz(offen, triageUngueltig, null, personen, 'kanzlei');
    expect(ungueltig).toMatchObject({ kiStatus: 'ungueltig', fristen: [] });
    expect(ungueltig).not.toHaveProperty('rechtsgebiet');
    expect(ungueltig).not.toHaveProperty('geoeffnetVon');
    expect(toAnfrageKurz(offen, null, null, personen, 'kanzlei')).toMatchObject({
      kiStatus: 'fehlt',
      fristen: [],
    });
  });

  it('Mandantin (Detail): dazu nur Text und sie selbst – keine Triage, Entscheidungen, Verlauf, Kanzlei-Personen', () => {
    const d = toAnfrageDetail(anfrage, triageGueltig, [entscheidung], verlauf, personen, 'mandant');
    expect(Object.keys(d).sort()).toEqual([...MANDANT_KURZ, 'mandant', 'text'].sort());
    expect(d.mandant).toEqual({ id: MARA, name: 'Mara Mandantin', rolle: 'mandant' });
  });

  it('Kanzlei (Detail): Triage, Entscheidungen, Verlauf mit Texten, Personen', () => {
    const d = toAnfrageDetail(anfrage, triageGueltig, [entscheidung], verlauf, personen, 'kanzlei');
    expect(d.triage).toMatchObject({ id: 'b', gueltig: true });
    expect(d.entscheidungen?.map((e) => e.aktion)).toEqual(['weiterleiten']);
    expect(d.verlauf?.map((v) => v.text)).toEqual([
      'Anfrage eingegangen',
      'KI-Triage erstellt · 1 Quelle gefunden, alle Prüfungen bestanden',
    ]);
    expect(d).toMatchObject({
      geoeffnetVon: { id: PAULA },
      zugewiesenAn: { id: SVEN },
    });
    expect(toAnfrageDetail(anfrage, null, [], [], personen, 'kanzlei')).not.toHaveProperty(
      'triage',
    );
  });
});
