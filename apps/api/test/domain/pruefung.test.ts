import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  MIN_ZITAT,
  normalize,
  pruefeTriage,
  vergleichstext,
  zaehlePruefungen,
  zitatPosition,
} from '../../src/domain/pruefung.ts';
import { triageAntwortSchema, type TriageAntwort } from '../../src/domain/triage-schema.ts';

const text = `Sehr geehrte Damen und Herren,

am 14.12.2026 haben wir per E-Mail die „Information“ erhalten – unser Angebot wird nicht
berücksichtigt. Als Grund nennt die Vergabestelle ein <b>unvollständiges</b> Preisblatt.`;

const ctx = { text, trefferIds: ['gwb-134', 'gwb-160', 'lf-vergabe-ruege'] };

type Frist = TriageAntwort['fristen'][number];
const frist = (over: Partial<Frist> = {}): Frist => ({
  beschreibung: 'Ende der Wartefrist',
  kurz: 'Wartefrist',
  datum: '2026-12-24',
  zitat: 'am 14.12.2026 haben wir per E-Mail',
  quelleId: 'gwb-134',
  ...over,
});
const antwort = (over: Partial<TriageAntwort> = {}): TriageAntwort => ({
  rechtsgebiet: 'vergaberecht',
  dringlichkeit: 'hoch',
  dringlichkeitGrund: 'Die Wartefrist endet in wenigen Tagen.',
  zusammenfassung: 'Die Bieterin wendet sich gegen die Nichtberücksichtigung ihres Angebots.',
  fristen: [frist()],
  offeneFragen: ['Wann wurde die E-Mail abgesendet?'],
  quellen: ['gwb-134', 'gwb-160'],
  ...over,
});

describe('normalize', () => {
  it('vereinheitlicht Anführungszeichen, Striche, Leerraum und Unicode-Form', () => {
    expect(normalize('  „Zitat“ ‚a‘ ”b” ’c’  ')).toBe(`"Zitat" 'a' "b" 'c'`);
    expect(normalize('A – B — C')).toBe('A - B - C');
    expect(normalize('eins\n\n zwei\t\u00a0drei')).toBe('eins zwei drei');
    expect(normalize('Gru\u0308ße')).toBe('Grüße');
  });
});

describe('zitatPosition (gemeinsame Regel für Prüfung und Markierung im Web)', () => {
  const t = vergleichstext(text);

  it('liefert die Position des ersten Vorkommens an Wortgrenzen in der Vergleichsform', () => {
    const z = vergleichstext('die „Information“\n erhalten');
    expect(zitatPosition(z, t)).toBe(t.indexOf('die "Information" erhalten'));
  });

  it('überspringt Vorkommen mitten in einem Wort und findet ein späteres an Wortgrenzen', () => {
    expect(zitatPosition('Rand', 'Randnotiz und Rand')).toBe(14);
    expect(zitatPosition('Rand', 'Randnotiz')).toBe(-1);
  });

  it('liefert -1, wenn das Zitat fehlt', () => {
    expect(zitatPosition('gibt es nicht', t)).toBe(-1);
  });

  it('die Mindestlänge ist 8 Zeichen', () => {
    expect(MIN_ZITAT).toBe(8);
  });
});

describe('pruefeTriage', () => {
  it('eine gültige Antwort ergibt keine Fehler', () => {
    expect(pruefeTriage(antwort(), ctx)).toEqual([]);
  });

  it('ein Zitat mit anderem Leerraum und typografischen Anführungszeichen besteht', () => {
    const zitat = 'die "Information"   erhalten - unser Angebot wird nicht berücksichtigt.';
    expect(pruefeTriage(antwort({ fristen: [frist({ zitat })] }), ctx)).toEqual([]);
  });

  it('ein erfundenes Zitat ergibt den genauen Fehler', () => {
    const zitat = 'am 15.12.2026 haben wir per Post';
    expect(pruefeTriage(antwort({ fristen: [frist({ zitat })] }), ctx)).toEqual([
      'Zitat nicht im Anfragetext gefunden: "am 15.12.2026 haben wir per Post"',
    ]);
  });

  it('Zitate müssen wörtlich sein: andere Groß-/Kleinschreibung zählt nicht', () => {
    const fehler = pruefeTriage(
      antwort({ fristen: [frist({ zitat: 'Am 14.12.2026 haben wir' })] }),
      ctx,
    );
    expect(fehler).toEqual(['Zitat nicht im Anfragetext gefunden: "Am 14.12.2026 haben wir"']);
  });

  it('Zitate brauchen nach normalize mindestens 8 Zeichen', () => {
    for (const zitat of ['ab', 'e', ' \n ', 'Angebot', '  Angebot  ']) {
      expect(pruefeTriage(antwort({ fristen: [frist({ zitat })] }), ctx), zitat).toEqual([
        `Zitat zu kurz (mindestens 8 Zeichen): "${zitat}"`,
      ]);
    }
    expect(pruefeTriage(antwort({ fristen: [frist({ zitat: 'erhalten' })] }), ctx)).toEqual([]);
  });

  it('Zitate stehen an Wortgrenzen: Anfang und Ende nicht mitten in einem Wort', () => {
    for (const zitat of ['rücksichtigt. Als Grund', 'haben wir per E-Ma', 'nnt die Vergabestel']) {
      expect(pruefeTriage(antwort({ fristen: [frist({ zitat })] }), ctx), zitat).toEqual([
        `Zitat nicht im Anfragetext gefunden: "${zitat}"`,
      ]);
    }
    for (const zitat of ['„Information“ erhalten', 'nicht berücksichtigt.', 'Preisblatt.']) {
      expect(pruefeTriage(antwort({ fristen: [frist({ zitat })] }), ctx), zitat).toEqual([]);
    }
  });

  it('prüft Zitate gegen den bereinigten Text, wie ihn das Modell sah (‹ › statt < >)', () => {
    for (const zitat of [
      'ein ‹b›unvollständiges‹/b› Preisblatt',
      'ein <b>unvollständiges</b> Preisblatt',
    ]) {
      expect(pruefeTriage(antwort({ fristen: [frist({ zitat })] }), ctx)).toEqual([]);
    }
  });

  it('meldet Quellen, die nicht unter den Treffern sind – in quellen und in fristen[].quelleId', () => {
    expect(pruefeTriage(antwort({ quellen: ['xyz'] }), ctx)).toEqual([
      'Quelle nicht unter den gefundenen Passagen: xyz',
    ]);
    expect(pruefeTriage(antwort({ fristen: [frist({ quelleId: 'bgb-622' })] }), ctx)).toEqual([
      'Quelle nicht unter den gefundenen Passagen: bgb-622',
    ]);
  });

  it('meldet denselben Fehler nur einmal', () => {
    const a = antwort({ fristen: [frist({ quelleId: 'xyz' })], quellen: ['xyz'] });
    expect(pruefeTriage(a, ctx)).toEqual(['Quelle nicht unter den gefundenen Passagen: xyz']);
  });

  it('meldet Daten, die es im Kalender nicht gibt oder die nicht JJJJ-MM-TT sind', () => {
    for (const datum of ['2027-02-30', '2027-02-29', '2026-13-01', '24.12.2026', '2026-12-4']) {
      expect(pruefeTriage(antwort({ fristen: [frist({ datum })] }), ctx)).toEqual([
        `Ungültiges Datum: ${datum}`,
      ]);
    }
  });

  it('akzeptiert Schalttage, fehlendes Datum und fehlende Quelle', () => {
    expect(pruefeTriage(antwort({ fristen: [frist({ datum: '2028-02-29' })] }), ctx)).toEqual([]);
    expect(
      pruefeTriage(antwort({ fristen: [frist({ datum: null, quelleId: null })] }), ctx),
    ).toEqual([]);
  });
});

describe('zaehlePruefungen', () => {
  it('ohne gültiges Antwortformat: alles 0', () => {
    expect(zaehlePruefungen(null, ctx)).toEqual({
      formatGueltig: false,
      zitate: { woertlich: 0, gesamt: 0 },
      quellen: { ausSuche: 0, gesamt: 0 },
    });
  });

  it('zu kurze Zitate und Wortfragmente zählen nicht als wörtlich', () => {
    const a = antwort({
      fristen: [
        frist({ zitat: 'ab' }),
        frist({ zitat: 'erhalten' }),
        frist({ zitat: 'rücksichtigt' }),
      ],
    });
    expect(zaehlePruefungen(a, ctx).zitate).toEqual({ woertlich: 1, gesamt: 3 });
  });

  it('zählt wörtliche Zitate und Quellen aus der Suche (Quellen ohne Doppelte)', () => {
    const a = antwort({
      fristen: [
        frist(),
        frist({ zitat: 'erfunden', quelleId: 'gwb-160' }),
        frist({ quelleId: null }),
      ],
      quellen: ['gwb-134', 'xyz'],
    });
    expect(zaehlePruefungen(a, ctx)).toEqual({
      formatGueltig: true,
      zitate: { woertlich: 2, gesamt: 3 },
      quellen: { ausSuche: 2, gesamt: 3 },
    });
  });
});

describe('triageAntwortSchema', () => {
  it('akzeptiert eine vollständige Antwort', () => {
    expect(triageAntwortSchema.safeParse(antwort()).success).toBe(true);
  });

  it('nullable statt optional: datum und quelleId müssen vorhanden sein', () => {
    const ohneQuelle: Partial<Frist> = frist();
    delete ohneQuelle.quelleId;
    expect(triageAntwortSchema.safeParse(antwort({ fristen: [ohneQuelle as Frist] })).success).toBe(
      false,
    );
    const json = z.toJSONSchema(triageAntwortSchema) as unknown as {
      required: string[];
      properties: {
        fristen: { items: { required: string[]; properties: Record<string, unknown> } };
      };
    };
    expect(json.required).toEqual([
      'rechtsgebiet',
      'dringlichkeit',
      'dringlichkeitGrund',
      'zusammenfassung',
      'fristen',
      'offeneFragen',
      'quellen',
    ]);
    expect(json.properties.fristen.items.required).toEqual([
      'beschreibung',
      'kurz',
      'datum',
      'zitat',
      'quelleId',
    ]);
    expect(json.properties.fristen.items.properties.datum).toMatchObject({
      anyOf: [{ type: 'string', format: 'date' }, { type: 'null' }],
    });
  });

  it('begrenzt Längen und Anzahl', () => {
    const ungueltig: Partial<TriageAntwort>[] = [
      { fristen: [frist({ kurz: '' })] },
      { fristen: [frist({ kurz: 'x'.repeat(41) })] },
      { fristen: Array.from({ length: 6 }, () => frist()) },
      { offeneFragen: ['1', '2', '3', '4', '5', '6'] },
      { quellen: ['a', 'b', 'c', 'd', 'e', 'f'] },
      { dringlichkeitGrund: '' },
      { dringlichkeitGrund: 'x'.repeat(301) },
      { zusammenfassung: 'x'.repeat(601) },
      { rechtsgebiet: 'mietrecht' as TriageAntwort['rechtsgebiet'] },
    ];
    for (const over of ungueltig) {
      expect(triageAntwortSchema.safeParse(antwort(over)).success, JSON.stringify(over)).toBe(
        false,
      );
    }
    expect(
      triageAntwortSchema.safeParse(antwort({ fristen: [frist({ kurz: 'x'.repeat(40) })] }))
        .success,
    ).toBe(true);
  });
});
