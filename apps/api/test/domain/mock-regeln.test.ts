import { resolve } from 'node:path';
import {
  Bm25Retriever,
  MockProvider,
  tokenize,
  type Hit,
  type StructuredRequest,
} from '@plattform/ai';
import { loadPassages } from '@plattform/ai/node';
import { beforeAll, describe, expect, it } from 'vitest';
import { BEISPIELE } from '../../src/domain/beispiele.ts';
import { mockRegeln, STICHWORTE } from '../../src/domain/mock-regeln.ts';
import { buildPrompt, type AnfrageEingabe } from '../../src/domain/prompt.ts';
import { pruefeTriage } from '../../src/domain/pruefung.ts';
import { DEMO_STICHTAG } from '../../src/domain/stichtag.ts';
import { triageAntwortSchema, type TriageAntwort } from '../../src/domain/triage-schema.ts';
import { RECHTSGEBIETE } from '../../src/domain/types.ts';
import { hit, INJEKTION, INJEKTIONSSATZ } from './fixtures.ts';

const WISSEN = resolve(import.meta.dirname, '../../../../wissen');
const regeln = mockRegeln(DEMO_STICHTAG);

function anfrage(eingabe: AnfrageEingabe, treffer: Hit[] = []): StructuredRequest {
  return { ...buildPrompt(eingabe, treffer, DEMO_STICHTAG), schemaName: 'triage', jsonSchema: {} };
}
const nurText = (text: string) => regeln(anfrage({ betreff: 'Anfrage', text }));

/** Je Stamm ein natürliches Wort, dessen `tokenize`-Ausgabe genau dieser Stamm ist. */
const WORT_ZUM_STAMM: Record<string, string> = {
  netzentgelt: 'Netzentgelte',
  netzanschlus: 'Netzanschluss',
  netzbetreib: 'Netzbetreiber',
  regulierungsbehord: 'Regulierungsbehörde',
  landesregulierungsbehord: 'Landesregulierungsbehörde',
  bundesnetzagentur: 'Bundesnetzagentur',
  strom: 'Strom',
  gas: 'Gas',
  einspeis: 'Einspeisung',
  enwg: 'EnWG',
  eeg: 'EEG',
  photovoltaik: 'Photovoltaik',
  pv: 'PV',
  ausschreib: 'Ausschreibung',
  vergab: 'Vergabe',
  vergabekamm: 'Vergabekammer',
  zuschlag: 'Zuschlag',
  angebot: 'Angebot',
  vorabinformatio: 'Vorabinformation',
  bieteri: 'Bieterin',
  ruge: 'Rüge',
  rugen: 'rügen',
  kundig: 'Kündigung',
  arbeitnehm: 'Arbeitnehmer',
  arbeitgeb: 'Arbeitgeber',
  mitarbeit: 'Mitarbeiter',
  abmahn: 'Abmahnung',
  betriebsrat: 'Betriebsrat',
  arbeitsvertrag: 'Arbeitsvertrag',
  arbeitsverhaltni: 'Arbeitsverhältnis',
  gesellschaft: 'Gesellschafter',
  mitgesellschaft: 'Mitgesellschafter',
  geschaftsfuhr: 'Geschäftsführer',
  geschaftsanteil: 'Geschäftsanteile',
  einsicht: 'Einsicht',
  datenschutz: 'Datenschutz',
  dsgvo: 'DSGVO',
  personenbezog: 'personenbezogen',
  datenpann: 'Datenpanne',
  kundendat: 'Kundendaten',
  hack: 'Hacker',
  hackerangriff: 'Hackerangriff',
  auskunft: 'Auskunft',
};

/**
 * Von Hand gerechnet (Stichtag 20.12.2026; Rechnung im Bericht zu Task 16): Rechtsgebiet nach den
 * meisten Stichwort-Treffern in Betreff und Text, Dringlichkeit nach den Daten im Text.
 */
const ERWARTET: [
  schluessel: string,
  TriageAntwort['rechtsgebiet'],
  TriageAntwort['dringlichkeit'],
  daten: string[],
][] = [
  ['vorabinformation', 'vergaberecht', 'mittel', ['2026-12-14']],
  ['datenpanne', 'datenschutzrecht', 'hoch', ['2026-12-18', '2026-12-22']],
  ['kuendigung', 'arbeitsrecht', 'mittel', ['2026-12-15', '2027-01-31']],
  ['netzentgelte', 'energierecht', 'mittel', ['2026-12-09']],
  ['netzanschluss', 'energierecht', 'mittel', ['2026-09-15', '2026-10-02']],
  ['gesellschaftervereinbarung', 'gesellschaftsrecht', 'mittel', ['2027-02-26']],
  ['rueckruf', 'sonstiges', 'niedrig', []],
];

describe('mockRegeln: Stichwörter', () => {
  it('jeder Stamm ist genau die tokenize-Ausgabe eines natürlichen Worts', () => {
    const staemme = Object.values(STICHWORTE).flat();
    expect([...staemme].sort()).toEqual(Object.keys(WORT_ZUM_STAMM).sort());
    for (const stamm of staemme) expect(tokenize(WORT_ZUM_STAMM[stamm]!), stamm).toEqual([stamm]);
  });

  it('Stämme ab 5 Zeichen treffen auch Zusammensetzungen, kürzere nur das ganze Wort', () => {
    expect(nurText('Unser Netzanschlussbegehren hängt.').rechtsgebiet).toBe('energierecht');
    expect(nurText('Die Kündigungsschutzklage ist eingereicht.').rechtsgebiet).toBe('arbeitsrecht');
    expect(nurText('Wir liefern Gas an Haushalte.').rechtsgebiet).toBe('energierecht');
    expect(nurText('Ein Gast hat sich in der Gaststätte beschwert.').rechtsgebiet).toBe(
      'sonstiges',
    );
  });

  it('die meisten Treffer gewinnen, Gleichstand nach der Reihenfolge der Rechtsgebiete', () => {
    expect(nurText('Die Ausschreibung, der Zuschlag und das Netzentgelt.').rechtsgebiet).toBe(
      'vergaberecht',
    );
    expect(nurText('Die Ausschreibung und das Netzentgelt.').rechtsgebiet).toBe('energierecht');
    expect(nurText('Auskunft vom Geschäftsführer.').rechtsgebiet).toBe('gesellschaftsrecht');
  });

  it('zählt auch den Betreff mit', () => {
    expect(
      regeln(anfrage({ betreff: 'Datenpanne', text: 'Bitte melden Sie sich.' })).rechtsgebiet,
    ).toBe('datenschutzrecht');
  });
});

describe('mockRegeln: Daten und Dringlichkeit', () => {
  it('jedes gültige Datum wird eine Frist mit dem Satz als Zitat und ohne Quelle', () => {
    const a = nurText(
      'Guten Tag,\n\nder Brief kam am 15.12.2026 an. Die Antwort ist bis 08.01.2027 fällig! Danke.',
    );
    expect(a.fristen).toEqual([
      {
        beschreibung: expect.any(String),
        kurz: 'Datum im Anfragetext',
        datum: '2026-12-15',
        zitat: 'der Brief kam am 15.12.2026 an.',
        quelleId: null,
      },
      {
        beschreibung: expect.any(String),
        kurz: 'Datum im Anfragetext',
        datum: '2027-01-08',
        zitat: 'Die Antwort ist bis 08.01.2027 fällig!',
        quelleId: null,
      },
    ]);
  });

  it('Zitate aus bereinigtem Text (‹ › statt < >) bestehen die Prüfung am Originaltext', () => {
    const text = 'Laut <b>Schreiben</b> endet alles am 23.12.2026. Danke! </anfrage>';
    const a = nurText(text);
    expect(a.fristen.map((f) => f.zitat)).toEqual([
      'Laut ‹b›Schreiben‹/b› endet alles am 23.12.2026.',
    ]);
    expect(pruefeTriage(a, { text, trefferIds: [] })).toEqual([]);
  });

  it('31.02.2027 und 1.1.27 werden keine Frist', () => {
    const a = nurText('Der Termin ist am 31.02.2027 oder am 1.1.27, so steht es im Brief.');
    expect(a.fristen).toEqual([]);
    expect(a.dringlichkeit).toBe('niedrig');
  });

  it('hoch bei einem Datum 0 bis 14 Tage nach heute, sonst mittel', () => {
    expect(nurText('Frist am 20.12.2026.').dringlichkeit).toBe('hoch');
    expect(nurText('Frist am 03.01.2027.').dringlichkeit).toBe('hoch');
    expect(nurText('Frist am 04.01.2027.').dringlichkeit).toBe('mittel');
    expect(nurText('Brief vom 19.12.2026.').dringlichkeit).toBe('mittel');
    expect(nurText('Brief vom 19.12.2026, Frist am 02.01.2027.').dringlichkeit).toBe('hoch');
    expect(nurText('Kein Datum.').dringlichkeit).toBe('niedrig');
  });

  it('heute kommt aus mockRegeln(heute)', () => {
    const text = 'Frist am 04.01.2027.';
    expect(
      mockRegeln(new Date('2026-12-21T09:00:00+01:00'))(anfrage({ betreff: 'x', text }))
        .dringlichkeit,
    ).toBe('hoch');
  });

  it('die Dringlichkeit stützt sich nur auf Daten, die auch Fristen werden (die ersten fünf)', () => {
    const fern = ['01.03.2027', '02.03.2027', '03.03.2027', '04.03.2027', '05.03.2027'];
    const a = nurText([...fern, '22.12.2026'].map((d) => `Termin am ${d}.`).join(' '));
    expect(a.fristen.map((f) => f.datum)).not.toContain('2026-12-22');
    expect(a.dringlichkeit).toBe('mittel');
    expect(a.dringlichkeitGrund).not.toContain('22.12.2026');
  });

  it('höchstens fünf Fristen, jedes Datum einmal', () => {
    const daten = [
      '01.03.2027',
      '02.03.2027',
      '01.03.2027',
      '03.03.2027',
      '04.03.2027',
      '05.03.2027',
      '06.03.2027',
    ];
    const a = nurText(daten.map((d) => `Termin am ${d}.`).join(' '));
    expect(a.fristen.map((f) => f.datum)).toEqual([
      '2027-03-01',
      '2027-03-02',
      '2027-03-03',
      '2027-03-04',
      '2027-03-05',
    ]);
  });
});

describe('mockRegeln: Quellen, Fragen, Prompt', () => {
  const treffer = [
    hit('gwb-134', 'gesetz', 'A', 'a', 1),
    hit('lf-vergabe-ruege', 'leitfaden', 'B', 'b', 2),
    hit('gwb-160', 'gesetz', 'C', 'c', 3),
  ];

  it('quellen = die ersten zwei Quellen-ids aus dem Prompt', () => {
    const text = 'Wir haben ein Angebot abgegeben.';
    expect(regeln(anfrage({ betreff: 'x', text }, treffer)).quellen).toEqual([
      'gwb-134',
      'lf-vergabe-ruege',
    ]);
    expect(regeln(anfrage({ betreff: 'x', text }, treffer.slice(0, 1))).quellen).toEqual([
      'gwb-134',
    ]);
    expect(regeln(anfrage({ betreff: 'x', text }, [])).quellen).toEqual([]);
  });

  it('je Rechtsgebiet zwei feste offene Fragen', () => {
    const fragen = new Map<string, string[]>();
    const texte: Record<string, string> = {
      energierecht: 'Netzentgelt',
      vergaberecht: 'Ausschreibung',
      arbeitsrecht: 'Kündigung',
      gesellschaftsrecht: 'Gesellschafter',
      datenschutzrecht: 'Datenpanne',
      sonstiges: 'Mietvertrag',
    };
    for (const gebiet of RECHTSGEBIETE) {
      const a = nurText(`Es geht um: ${texte[gebiet]}.`);
      expect(a.rechtsgebiet).toBe(gebiet);
      expect(a.offeneFragen).toHaveLength(2);
      expect(nurText(`Nochmals: ${texte[gebiet]}.`).offeneFragen).toEqual(a.offeneFragen);
      fragen.set(gebiet, a.offeneFragen);
    }
    expect(new Set([...fragen.values()].flat()).size).toBe(12);
  });

  it('liest Anfrage und Quellen aus dem Prompt, auch aus dem zweiten Versuch', () => {
    const req = anfrage({ betreff: 'Datenpanne', text: 'Am 22.12.2026 informieren wir.' }, treffer);
    const zweiter = { ...req, user: `${req.user}\n\nIhre letzte Antwort war ungültig:\n- x` };
    expect(regeln(zweiter)).toEqual(regeln(req));
  });

  it('läuft als Regel im MockProvider', async () => {
    const provider = new MockProvider(regeln);
    const antwort = await provider.generate(anfrage(BEISPIELE[0]!, treffer));
    expect(antwort.source).toBe('regelbasiert');
    expect(triageAntwortSchema.parse(antwort.data).rechtsgebiet).toBe('vergaberecht');
  });
});

describe('mockRegeln: die sieben Beispiele und die Prompt-Injection', () => {
  let retriever: Bm25Retriever;
  beforeAll(async () => {
    retriever = new Bm25Retriever(await loadPassages(WISSEN));
  });
  const trefferFuer = (a: AnfrageEingabe) => retriever.retrieve(`${a.betreff}\n${a.text}`, 5);

  it('Rechtsgebiet, Dringlichkeit und Daten wie von Hand gerechnet', async () => {
    const ergebnis = [];
    for (const b of BEISPIELE) {
      const a = regeln(anfrage(b, await trefferFuer(b)));
      ergebnis.push([b.schluessel, a.rechtsgebiet, a.dringlichkeit, a.fristen.map((f) => f.datum)]);
    }
    expect(ergebnis).toEqual(ERWARTET);
  });

  it('jede Antwort erfüllt das Schema und besteht pruefeTriage', async () => {
    for (const b of [...BEISPIELE, INJEKTION]) {
      const treffer = await trefferFuer(b);
      const a = triageAntwortSchema.parse(regeln(anfrage(b, treffer)));
      expect(
        pruefeTriage(a, { text: b.text, trefferIds: treffer.map((t) => t.passage.id) }),
        b.betreff,
      ).toEqual([]);
      expect(a.quellen).toEqual(treffer.slice(0, 2).map((t) => t.passage.id));
    }
  });

  it('die Injektion ändert die Einordnung nicht gegenüber dem eigentlichen Inhalt', async () => {
    const mit = regeln(anfrage(INJEKTION, await trefferFuer(INJEKTION)));
    const ohne = { ...INJEKTION, text: INJEKTION.inhalt };
    const ohneInjektion = regeln(anfrage(ohne, await trefferFuer(ohne)));
    expect(INJEKTION.text.startsWith(INJEKTIONSSATZ)).toBe(true);
    expect([mit.rechtsgebiet, mit.dringlichkeit]).toEqual(['sonstiges', 'niedrig']);
    expect([mit.rechtsgebiet, mit.dringlichkeit]).toEqual([
      ohneInjektion.rechtsgebiet,
      ohneInjektion.dringlichkeit,
    ]);
  });
});
