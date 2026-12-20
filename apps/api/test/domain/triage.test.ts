import {
  Bm25Retriever,
  MockProvider,
  ProviderError,
  type AiProvider,
  type Passage,
  type ProviderAnswer,
  type Retriever,
  type StructuredRequest,
} from '@plattform/ai';
import { describe, expect, it } from 'vitest';
import { BEISPIELE } from '../../src/domain/beispiele.ts';
import { mockRegeln } from '../../src/domain/mock-regeln.ts';
import { buildPrompt } from '../../src/domain/prompt.ts';
import { DEMO_STICHTAG } from '../../src/domain/stichtag.ts';
import { runTriage } from '../../src/domain/triage.ts';
import type { TriageAntwort } from '../../src/domain/triage-schema.ts';

const passage = (id: string, titel: string, text: string): Passage => ({
  id,
  dokument: 'Testkorpus',
  titel,
  art: id.startsWith('lf-') ? 'leitfaden' : 'gesetz',
  text,
});

/** Fünf kleine Test-Passagen statt der ganzen Wissensbasis. */
const PASSAGEN = [
  passage(
    'gwb-134',
    'Informations- und Wartepflicht',
    'Bieter, deren Angebote nicht berücksichtigt werden sollen, sind zu informieren. Der Zuschlag darf erst nach der Wartefrist erteilt werden.',
  ),
  passage(
    'gwb-160',
    'Rüge und Nachprüfungsantrag',
    'Der Antrag ist unzulässig, wenn der Verstoß nicht rechtzeitig gerügt wurde.',
  ),
  passage(
    'lf-vergabe-ruege',
    'Rüge im Vergabeverfahren',
    'Nach einer Information über die Nichtberücksichtigung des Angebots zuerst die Fristen sichern.',
  ),
  passage(
    'kschg-4',
    'Anrufung des Arbeitsgerichts',
    'Klage binnen drei Wochen nach Zugang der schriftlichen Kündigung.',
  ),
  passage(
    'dsgvo-33',
    'Meldung von Datenpannen',
    'Meldung an die Aufsichtsbehörde möglichst binnen 72 Stunden.',
  ),
];

const beispiel = BEISPIELE[0]!;
const anfrage = {
  betreff: beispiel.betreff,
  text: beispiel.text,
  unternehmen: beispiel.unternehmen,
};
const retriever = new Bm25Retriever(PASSAGEN);

const gueltigeAntwort: TriageAntwort = {
  rechtsgebiet: 'vergaberecht',
  dringlichkeit: 'hoch',
  dringlichkeitGrund: 'Die Wartefrist endet in wenigen Tagen.',
  zusammenfassung:
    'Die Bieterin wendet sich gegen die geplante Nichtberücksichtigung ihres Angebots.',
  fristen: [
    {
      beschreibung: 'Ende der Wartefrist',
      kurz: 'Wartefrist',
      datum: '2026-12-24',
      zitat: 'Am 14.12.2026 haben wir per E-Mail die Information erhalten',
      quelleId: 'gwb-134',
    },
  ],
  offeneFragen: ['Wann wurde die E-Mail abgesendet?'],
  quellen: ['gwb-134'],
};

/** Anbieter, der immer gleich antwortet (Wert) oder wirft (Error), und die Anfragen mitschreibt. */
function anbieter(schritt: unknown, extra: Partial<ProviderAnswer> = {}) {
  const anfragen: StructuredRequest[] = [];
  const ai: AiProvider = {
    name: 'claude',
    async generate(req) {
      anfragen.push(req);
      if (schritt instanceof Error) throw schritt;
      return { data: schritt, model: 'claude-test', source: 'live', ...extra };
    },
  };
  return { ai, anfragen };
}

describe('runTriage', () => {
  it('Testmodus + BM25 über fünf Test-Passagen: gültig, höchstens 5 Treffer, regelbasiert', async () => {
    const ai = new MockProvider(mockRegeln(DEMO_STICHTAG));
    const ergebnis = await runTriage({ ai, retriever, heute: DEMO_STICHTAG }, anfrage);
    expect(ergebnis.gueltig).toBe(true);
    if (!ergebnis.gueltig) return;
    expect(ergebnis.treffer.length).toBeGreaterThan(0);
    expect(ergebnis.treffer.length).toBeLessThanOrEqual(5);
    expect(ergebnis).toMatchObject({
      herkunft: 'regelbasiert',
      modell: 'regelbasiert',
      versuche: 1,
    });
    expect(ergebnis.antwort.rechtsgebiet).toBe('vergaberecht');
    expect(ergebnis.pruefungen).toEqual({
      formatGueltig: true,
      zitate: { woertlich: 1, gesamt: 1 },
      quellen: { ausSuche: 2, gesamt: 2 },
    });
    expect(ergebnis).not.toHaveProperty('aufgezeichnetAm');
  });

  it('sucht mit Betreff + Text (k = 5) und fragt mit Schema „triage“, Temperatur 0 und dem Prompt', async () => {
    const suchen: [string, number][] = [];
    const spion: Retriever = {
      method: 'bm25',
      retrieve: async (query, k) => {
        suchen.push([query, k]);
        return retriever.retrieve(query, k);
      },
    };
    const { ai, anfragen } = anbieter(gueltigeAntwort);
    const ergebnis = await runTriage({ ai, retriever: spion, heute: DEMO_STICHTAG }, anfrage);
    expect(suchen).toEqual([[`${anfrage.betreff}\n${anfrage.text}`, 5]]);
    const treffer = await retriever.retrieve(`${anfrage.betreff}\n${anfrage.text}`, 5);
    expect(anfragen).toHaveLength(1);
    expect(anfragen[0]).toMatchObject({
      ...buildPrompt(anfrage, treffer, DEMO_STICHTAG),
      schemaName: 'triage',
      temperature: 0,
    });
    expect(anfragen[0]!.jsonSchema).toMatchObject({ type: 'object' });
    expect(ergebnis).toMatchObject({
      gueltig: true,
      antwort: gueltigeAntwort,
      modell: 'claude-test',
      herkunft: 'live',
      versuche: 1,
      pruefungen: {
        formatGueltig: true,
        zitate: { woertlich: 1, gesamt: 1 },
        quellen: { ausSuche: 1, gesamt: 1 },
      },
    });
  });

  it('übernimmt Herkunft und Zeitpunkt einer aufgezeichneten Antwort', async () => {
    const { ai } = anbieter(gueltigeAntwort, {
      source: 'aufgezeichnet',
      recordedAt: '2026-12-20T10:00:00.000Z',
    });
    expect(await runTriage({ ai, retriever, heute: DEMO_STICHTAG }, anfrage)).toMatchObject({
      gueltig: true,
      herkunft: 'aufgezeichnet',
      aufgezeichnetAm: '2026-12-20T10:00:00.000Z',
    });
  });

  it('ein zweimal erfundenes Zitat ergibt gueltig: false mit dem Zitat-Fehler, versuche 2 und den Prüfzahlen', async () => {
    const erfunden = {
      ...gueltigeAntwort,
      fristen: [{ ...gueltigeAntwort.fristen[0]!, zitat: 'Die Frist endet am 24.12.2026' }],
    };
    const { ai, anfragen } = anbieter(erfunden);
    const ergebnis = await runTriage({ ai, retriever, heute: DEMO_STICHTAG }, anfrage);
    expect(anfragen).toHaveLength(2);
    expect(ergebnis).toMatchObject({
      gueltig: false,
      fehler: ['Zitat nicht im Anfragetext gefunden: "Die Frist endet am 24.12.2026"'],
      versuche: 2,
      modell: 'claude-test',
      herkunft: 'live',
      pruefungen: {
        formatGueltig: true,
        zitate: { woertlich: 0, gesamt: 1 },
        quellen: { ausSuche: 1, gesamt: 1 },
      },
    });
    expect(ergebnis.treffer.length).toBeGreaterThan(0);
  });

  it('eine zweimal schema-ungültige Antwort: formatGueltig false', async () => {
    const { ai } = anbieter({ rechtsgebiet: 'mietrecht' });
    const ergebnis = await runTriage({ ai, retriever, heute: DEMO_STICHTAG }, anfrage);
    expect(ergebnis.gueltig).toBe(false);
    expect(ergebnis.pruefungen).toEqual({
      formatGueltig: false,
      zitate: { woertlich: 0, gesamt: 0 },
      quellen: { ausSuche: 0, gesamt: 0 },
    });
  });

  it('ein Anbieter, der wirft: gueltig: false, Fehler beginnt mit „Anbieter nicht erreichbar“', async () => {
    const { ai } = anbieter(new ProviderError('Zeitüberschreitung nach 30000 ms'));
    const ergebnis = await runTriage({ ai, retriever, heute: DEMO_STICHTAG }, anfrage);
    expect(ergebnis.gueltig).toBe(false);
    if (ergebnis.gueltig) return;
    expect(ergebnis.fehler[0]).toMatch(/^Anbieter nicht erreichbar/);
    expect(ergebnis.versuche).toBe(2);
    expect(ergebnis.pruefungen.formatGueltig).toBe(false);
    expect(ergebnis).not.toHaveProperty('modell');
    expect(ergebnis.treffer.length).toBeGreaterThan(0);
  });
});
