import { describe, expect, it } from 'vitest';
import { DEMO_PERSONEN } from '../../src/domain/personen.ts';
import { auszug, personenIndex, toTreffer, verlaufText } from '../../src/domain/mapper.ts';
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
