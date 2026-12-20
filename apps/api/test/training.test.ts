import { MockProvider, ProviderError, type AiProvider } from '@plattform/ai';
import { describe, expect, it } from 'vitest';
import { mockRegeln } from '../src/domain/mock-regeln.ts';
import { DEMO_STICHTAG } from '../src/domain/stichtag.ts';
import {
  istTrainingsbeispiel,
  KLASSIFIKATION_SYSTEM,
  toTrainingLine,
} from '../src/domain/training.ts';
import type { EntscheidungRow, TriageRow } from '../src/domain/types.ts';
import {
  anlegen,
  beispiel,
  erika,
  expectContract,
  get,
  makeTriageApp,
  mara,
  paula,
  post,
  sven,
} from './helpers.ts';

interface Zeile {
  messages: { role: string; content: string }[];
  meta: {
    anfrageId: string;
    aktion: string;
    kiVorschlag: { rechtsgebiet: string; dringlichkeit: string };
    entschiedenAm: string;
  };
}

describe('exportTraining', () => {
  it.each([mara, sven])('$name: 403', async (user) => {
    const { app } = await makeTriageApp();
    const res = await get(app, user, '/training/export');
    expect(res.status).toBe(403);
    await expectContract(res, 'exportTraining');
  });

  it('ohne Anmeldung: 401', async () => {
    const { app } = await makeTriageApp();
    const res = await app.request('/api/training/export');
    expect(res.status).toBe(401);
    await expectContract(res, 'exportTraining');
  });

  it('Paula nach einem „korrigieren“ und einem „ablehnen“: genau eine Zeile mit dem korrigierten Rechtsgebiet', async () => {
    const { app, uhr } = await makeTriageApp();
    const vorab = await anlegen(app, mara, beispiel('vorabinformation'));
    const panne = await anlegen(app, erika, beispiel('datenpanne'));
    uhr.stelle('2026-12-20T11:15:00+01:00');
    await post(app, sven, `/anfragen/${vorab.id}/entscheidungen`, {
      aktion: 'korrigieren',
      rechtsgebiet: 'energierecht',
    });
    await post(app, sven, `/anfragen/${panne.id}/entscheidungen`, {
      aktion: 'ablehnen',
      begruendung: 'Kein Mandat',
    });

    uhr.stelle('2026-12-31T23:30:00Z'); // 01.01.2027 in Berlin
    const res = await get(app, paula, '/training/export');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/x-ndjson; charset=utf-8');
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="trainingsdaten-2027-01-01.jsonl"',
    );
    const text = (await expectContract(res, 'exportTraining')) as string;
    expect(text.endsWith('\n')).toBe(true);
    const zeilen = text.trimEnd().split('\n');
    expect(zeilen).toHaveLength(1);
    const zeile = JSON.parse(zeilen[0]!) as Zeile;
    expect(zeile.messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant']);
    expect(zeile.messages[0]!.content).toBe(KLASSIFIKATION_SYSTEM);
    expect(zeile.messages[1]!.content).toBe(`Betreff: ${vorab.betreff}\n\n${vorab.text}`);
    expect(JSON.parse(zeile.messages[2]!.content)).toEqual({
      rechtsgebiet: 'energierecht',
      dringlichkeit: 'mittel',
    });
    expect(zeile.meta).toEqual({
      anfrageId: vorab.id,
      aktion: 'korrigieren',
      kiVorschlag: { rechtsgebiet: 'vergaberecht', dringlichkeit: 'mittel' },
      entschiedenAm: '2026-12-20T10:15:00.000Z',
    });
    // ohne Personen-Kennungen oder Namen der Kanzlei (der Anfragetext selbst bleibt im Wortlaut)
    expect(zeilen[0]).not.toContain(sven.id);
    expect(zeilen[0]).not.toContain(mara.id);
    expect(zeilen[0]).not.toContain('Sven');
  });

  it('annehmen zählt, weiterleiten nicht; ohne gültigen KI-Vorschlag keine Zeile; älteste zuerst', async () => {
    const { app, uhr } = await makeTriageApp();
    const a = await anlegen(app, mara, beispiel('vorabinformation'));
    const b = await anlegen(app, erika, beispiel('datenpanne'));
    uhr.stelle('2026-12-20T10:00:00+01:00');
    await post(app, paula, `/anfragen/${b.id}/entscheidungen`, {
      aktion: 'weiterleiten',
      an: sven.id,
    });
    uhr.stelle('2026-12-20T10:05:00+01:00');
    await post(app, sven, `/anfragen/${a.id}/entscheidungen`, { aktion: 'annehmen' });

    const ausgefallen: AiProvider = {
      name: 'claude',
      generate: () => Promise.reject(new ProviderError('aus')),
    };
    const ohneKi = await makeTriageApp({ ai: ausgefallen });
    const c = await anlegen(ohneKi.app, mara, beispiel('vorabinformation'));
    await post(ohneKi.app, sven, `/anfragen/${c.id}/entscheidungen`, {
      aktion: 'korrigieren',
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'hoch',
    });

    const text = (await expectContract(
      await get(app, paula, '/training/export'),
      'exportTraining',
    )) as string;
    const zeilen = text
      .trimEnd()
      .split('\n')
      .map((z) => JSON.parse(z) as Zeile);
    expect(zeilen.map((z) => [z.meta.anfrageId, z.meta.aktion])).toEqual([[a.id, 'annehmen']]);
    expect(JSON.parse(zeilen[0]!.messages[2]!.content)).toEqual({
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'mittel',
    });

    const leer = await get(ohneKi.app, paula, '/training/export');
    expect(leer.status).toBe(200);
    expect(await expectContract(leer, 'exportTraining')).toBe('');
  });

  it('Auswahl und KI-Vorschlag wie zur Zeit der Entscheidung, nicht nach der heutigen Triage', async () => {
    let aus = false;
    const mock = new MockProvider(mockRegeln(DEMO_STICHTAG));
    const ai: AiProvider = {
      name: 'mock',
      generate: (req) => (aus ? Promise.reject(new ProviderError('aus')) : mock.generate(req)),
    };
    const { app, memory } = await makeTriageApp({ ai });
    const gesehen = await anlegen(app, mara, beispiel('vorabinformation'));
    aus = true;
    const ohneVorschlag = await anlegen(app, erika, beispiel('datenpanne'));
    await post(app, sven, `/anfragen/${gesehen.id}/entscheidungen`, { aktion: 'annehmen' });
    await post(app, sven, `/anfragen/${ohneVorschlag.id}/entscheidungen`, {
      aktion: 'korrigieren',
      rechtsgebiet: 'datenschutzrecht',
      dringlichkeit: 'hoch',
    });

    // Später geänderte Triagen (etwa direkt in der Datenbank) ändern den Export nicht.
    const triagen = memory.state().triagen;
    const gueltig = triagen.find((t) => t.anfrageId === gesehen.id) as TriageRow & {
      gueltig: true;
    };
    gueltig.antwort = { ...gueltig.antwort, rechtsgebiet: 'energierecht', dringlichkeit: 'hoch' };
    triagen.push({ ...structuredClone(gueltig), id: 'b-spaeter', anfrageId: ohneVorschlag.id });

    const text = (await expectContract(
      await get(app, paula, '/training/export'),
      'exportTraining',
    )) as string;
    const zeilen = text
      .trimEnd()
      .split('\n')
      .map((z) => JSON.parse(z) as Zeile);
    expect(zeilen.map((z) => [z.meta.anfrageId, z.meta.kiVorschlag])).toEqual([
      [gesehen.id, { rechtsgebiet: 'vergaberecht', dringlichkeit: 'mittel' }],
    ]);
  });
});

describe('toTrainingLine', () => {
  const anfrage = {
    id: 'a',
    nummer: 'A-2026-0136',
    mandantId: mara.id,
    betreff: 'B',
    text: 'T',
    unternehmen: null,
    status: 'angenommen' as const,
    zugewiesenAn: null,
    geoeffnetVon: null,
    erstelltAm: '2026-12-20T08:00:00.000Z',
  };
  const entscheidung = (
    aktion: EntscheidungRow['aktion'],
    vorher: EntscheidungRow['vorher'],
    werte: Pick<EntscheidungRow, 'rechtsgebiet' | 'dringlichkeit'> = vorher,
  ): EntscheidungRow => ({
    id: 'e',
    anfrageId: 'a',
    aktion,
    ...werte,
    begruendung: null,
    an: null,
    entschiedenVon: sven.id,
    vorher,
    erstelltAm: '2026-12-20T09:00:00.000Z',
  });
  const ohneVorschlag = { rechtsgebiet: null, dringlichkeit: null };
  const vorschlag = { rechtsgebiet: 'vergaberecht', dringlichkeit: 'mittel' } as const;

  it('ablehnen und Entscheidungen ohne damals gültigen KI-Vorschlag taugen nicht', () => {
    for (const e of [
      entscheidung('ablehnen', vorschlag, ohneVorschlag),
      entscheidung('korrigieren', ohneVorschlag, {
        rechtsgebiet: 'arbeitsrecht',
        dringlichkeit: 'hoch',
      }),
    ]) {
      expect(istTrainingsbeispiel(e)).toBe(false);
      expect(() => toTrainingLine(anfrage, e)).toThrow(/taugt nicht als Trainingsbeispiel/);
    }
  });

  it('eine Weiterleitung bestätigt keine Einordnung und ist kein Trainingsbeispiel', () => {
    const e = entscheidung('weiterleiten', vorschlag);
    expect(istTrainingsbeispiel(e)).toBe(false);
    expect(() => toTrainingLine(anfrage, e)).toThrow(/taugt nicht als Trainingsbeispiel/);
  });

  it('KI-Vorschlag in meta ist der Vorschlag zur Zeit der Entscheidung (vorher)', () => {
    const e = entscheidung('korrigieren', vorschlag, {
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'hoch',
    });
    expect(istTrainingsbeispiel(e)).toBe(true);
    const zeile = JSON.parse(toTrainingLine(anfrage, e)) as Zeile;
    expect(zeile.meta.kiVorschlag).toEqual(vorschlag);
    expect(JSON.parse(zeile.messages[2]!.content)).toEqual({
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'hoch',
    });
  });

  it('Systemnachricht: zwei Sätze auf Deutsch', () => {
    expect(KLASSIFIKATION_SYSTEM.split(/(?<=\.)\s+/)).toHaveLength(2);
  });
});
