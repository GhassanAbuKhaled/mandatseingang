import { describe, expect, it } from 'vitest';
import {
  jsonPfadZu,
  messungJson,
  messungMarkdown,
  standBerlin,
  type EvalReport,
  type Messung,
} from '../src/index.ts';

const bericht = (method: string, hitAtK: number, mrr: number, k = 3): EvalReport => ({
  method,
  k,
  hitAtK,
  mrr,
  cases: [],
});

describe('standBerlin', () => {
  it('nimmt den Kalendertag in Europe/Berlin (Winter- und Sommerzeit)', () => {
    expect(standBerlin(new Date('2026-12-20T09:00:00+01:00'))).toBe('2026-12-20');
    expect(standBerlin(new Date('2026-12-20T23:30:00Z'))).toBe('2026-12-21');
    expect(standBerlin(new Date('2026-06-30T22:30:00Z'))).toBe('2026-07-01');
    expect(standBerlin(new Date('2026-06-30T21:30:00Z'))).toBe('2026-06-30');
  });
});

describe('messungJson', () => {
  it('schreibt Stand, Anzahl Fälle und Passagen, k und nur die gemessenen Verfahren', () => {
    const messung = messungJson({
      zeit: new Date('2026-12-20T13:00:00Z'),
      faelle: 20,
      passagen: 37,
      berichte: [bericht('bm25', 0.85, 0.7583333333333333)],
    });
    expect(messung).toEqual({
      stand: '2026-12-20',
      faelle: 20,
      passagen: 37,
      k: 3,
      ergebnisse: [{ methode: 'bm25', hitAt3: 0.85, mrr: 0.7583333333333333 }],
    } satisfies Messung);
  });

  it('übernimmt mehrere Verfahren in der gemessenen Reihenfolge', () => {
    const messung = messungJson({
      zeit: new Date('2026-12-20T13:00:00Z'),
      faelle: 2,
      passagen: 3,
      berichte: [bericht('bm25', 0.5, 0.5), bericht('hybrid', 1, 0.75)],
    });
    expect(messung.ergebnisse.map((e) => e.methode)).toEqual(['bm25', 'hybrid']);
  });

  it('lehnt Berichte mit anderem k ab, weil das Feld hitAt3 heißt', () => {
    expect(() =>
      messungJson({
        zeit: new Date(),
        faelle: 1,
        passagen: 1,
        berichte: [bericht('bm25', 1, 1, 5)],
      }),
    ).toThrow('Die Messung erwartet k = 3, nicht 5 (bm25).');
  });
});

describe('messungMarkdown', () => {
  it('bleibt bei der bisherigen Tabelle (Datum, Modell, Verfahren, Hit@3, MRR)', () => {
    const messung: Messung = {
      stand: '2026-12-20',
      faelle: 20,
      passagen: 37,
      k: 3,
      ergebnisse: [{ methode: 'bm25', hitAt3: 0.85, mrr: 0.7583333333333333 }],
    };
    expect(messungMarkdown(messung)).toBe(
      [
        '# Messung der Suche',
        '',
        'Gemessen mit `npm run eval:suche` auf 20 Anfragen.',
        '',
        '| Datum | Modell | Verfahren | Hit@3 | MRR |',
        '| --- | --- | --- | --- | --- |',
        '| 2026-12-20 | – (kein Modell) | bm25 | 0,85 | 0,76 |',
        '',
      ].join('\n'),
    );
  });
});

describe('jsonPfadZu', () => {
  it('legt die JSON-Datei neben die Markdown-Datei', () => {
    expect(jsonPfadZu('docs/messung-suche.md')).toBe('docs/messung-suche.json');
    expect(jsonPfadZu('/tmp/x/messung.MD')).toBe('/tmp/x/messung.json');
    expect(jsonPfadZu('messung')).toBe('messung.json');
  });
});
