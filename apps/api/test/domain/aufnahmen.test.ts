import {
  Bm25Retriever,
  MockProvider,
  ProviderError,
  RecordedProvider,
  requestKey,
  type AiProvider,
  type Recordings,
  type Retriever,
  type StructuredRequest,
} from '@plattform/ai';
import { loadPassages } from '@plattform/ai/node';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  leseAufnahmen,
  nimmAuf,
  schreibeAufnahmen,
  zaehleVerbrauch,
} from '../../../../scripts/lib/aufnehmen.ts';
import { AUFNAHMEN } from '../../src/domain/aufnahmen.ts';
import { BEISPIELE } from '../../src/domain/beispiele.ts';
import { mockRegeln } from '../../src/domain/mock-regeln.ts';
import { DEMO_STICHTAG } from '../../src/domain/stichtag.ts';
import { runTriage } from '../../src/domain/triage.ts';

const ROOT = resolve(import.meta.dirname, '../../../..');
let retriever: Retriever;
beforeAll(async () => {
  retriever = new Bm25Retriever(await loadPassages(resolve(ROOT, 'wissen')));
});

const eingabe = (b: (typeof BEISPIELE)[number]) => ({
  betreff: b.betreff,
  text: b.text,
  unternehmen: b.unternehmen,
});

/** Erste Anfrage (ohne Wiederholung) einer Triage, wie sie an den Anbieter ginge. */
async function ersteAnfrage(b: (typeof BEISPIELE)[number]): Promise<StructuredRequest> {
  let erste: StructuredRequest | undefined;
  const fang: AiProvider = {
    name: 'mock',
    async generate(req) {
      erste ??= req;
      throw new ProviderError('nur mitgeschnitten');
    },
  };
  await runTriage({ ai: fang, retriever, heute: DEMO_STICHTAG }, eingabe(b));
  return erste!;
}

const NIE: AiProvider = {
  name: 'mock',
  async generate() {
    throw new Error('Der Rückfall darf nicht gefragt werden.');
  },
};

describe('aufnahmen.json (eingecheckte Aufnahmen)', () => {
  it('hat zu jedem Beispiel einen Treffer und spielt ihn gültig ab (sonst neu aufnehmen)', async () => {
    if (Object.keys(AUFNAHMEN).length === 0) return; // noch nichts aufgenommen
    for (const b of BEISPIELE) {
      const key = await requestKey(await ersteAnfrage(b));
      expect(Object.keys(AUFNAHMEN), `${b.schluessel}: Prompt oder Wissen geändert?`).toContain(
        key,
      );
      const e = await runTriage(
        { ai: new RecordedProvider(AUFNAHMEN, NIE), retriever, heute: DEMO_STICHTAG },
        eingabe(b),
      );
      expect(e.gueltig, b.schluessel).toBe(true);
      expect(e.herkunft, b.schluessel).toBe('aufgezeichnet');
    }
  });

  it.skipIf(!process.env.AUFNAHMEN_PFLICHT)('ist gefüllt (AUFNAHMEN_PFLICHT)', () => {
    expect(Object.keys(AUFNAHMEN).length).toBeGreaterThan(0);
  });
});

describe('nimmAuf (mit Fake-Anbieter, ohne Netz)', () => {
  const mock = () => new MockProvider(mockRegeln(DEMO_STICHTAG));
  const lauf = (ai: AiProvider, bestehend: Recordings = {}) =>
    nimmAuf({ ai, retriever, heute: DEMO_STICHTAG, bestehend });

  it('nimmt alle sieben auf; Abspielen ergibt aufgezeichnet und gültig', async () => {
    const r = await lauf(mock());
    expect(r.proBeispiel).toHaveLength(BEISPIELE.length);
    expect(r.proBeispiel.every((p) => p.gueltig)).toBe(true);
    expect(r.fehlgeschlagen).toBe(0);
    for (const b of BEISPIELE) {
      expect(Object.keys(r.aufnahmen)).toContain(await requestKey(await ersteAnfrage(b)));
      const e = await runTriage(
        { ai: new RecordedProvider(r.aufnahmen, NIE), retriever, heute: DEMO_STICHTAG },
        eingabe(b),
      );
      expect(e.gueltig).toBe(true);
      expect(e.herkunft).toBe('aufgezeichnet');
    }
    for (const a of Object.values(r.aufnahmen)) expect(Date.parse(a.recordedAt)).not.toBeNaN();
  });

  it('behält bestehende Einträge', async () => {
    const alt: Recordings = {
      alt: { model: 'm', recordedAt: '2026-01-01T00:00:00.000Z', data: 1 },
    };
    const r = await lauf(mock(), alt);
    expect(r.aufnahmen.alt).toEqual(alt.alt);
    expect(Object.keys(r.aufnahmen).length).toBeGreaterThan(BEISPIELE.length);
  });

  it('zweimal ungültig: als gescheitert gemeldet, nichts davon übernommen', async () => {
    const kaputt = BEISPIELE[2]!;
    const m = mock();
    const ai: AiProvider = {
      name: 'mock',
      generate: (req) =>
        req.user.includes(kaputt.betreff)
          ? Promise.resolve({ data: {}, model: 'fake', source: 'live' as const })
          : m.generate(req),
    };
    const r = await lauf(ai);
    expect(r.fehlgeschlagen).toBe(1);
    const p = r.proBeispiel.find((x) => x.schluessel === kaputt.schluessel)!;
    expect(p.gueltig).toBe(false);
    expect(p.versuche).toBe(2);
    const key = await requestKey(await ersteAnfrage(kaputt));
    expect(Object.keys(r.aufnahmen)).not.toContain(key);
    // Die übrigen sechs gelingen im ersten Versuch (eine Aufnahme je Beispiel).
    expect(Object.keys(r.aufnahmen)).toHaveLength(BEISPIELE.length - 1);
  });

  it('Wiederholung: erster Versuch ungültig, zweiter gültig → beide aufgenommen, Abspielen erreicht die Wiederholung', async () => {
    const b = BEISPIELE[0]!;
    const m = mock();
    let aufrufe = 0;
    const ai: AiProvider = {
      name: 'mock',
      generate: (req) => {
        if (!req.user.includes(b.betreff)) return m.generate(req);
        return ++aufrufe === 1
          ? Promise.resolve({ data: { unsinn: true }, model: 'fake', source: 'live' as const })
          : m.generate(req);
      },
    };
    const r = await lauf(ai);
    const p = r.proBeispiel.find((x) => x.schluessel === b.schluessel)!;
    expect(p).toMatchObject({ gueltig: true, versuche: 2 });
    expect(r.fehlgeschlagen).toBe(0);
    // Abspielen: kein Rückfall nötig, gültig und aufgezeichnet.
    const e = await runTriage(
      { ai: new RecordedProvider(r.aufnahmen, NIE), retriever, heute: DEMO_STICHTAG },
      eingabe(b),
    );
    expect(e).toMatchObject({ gueltig: true, herkunft: 'aufgezeichnet', versuche: 2 });
  });

  it('--aufraeumen entfernt unbekannte Einträge, sonst bleiben sie', async () => {
    const alt: Recordings = {
      alt: { model: 'm', recordedAt: '2026-01-01T00:00:00.000Z', data: 1 },
    };
    const mit = await nimmAuf({
      ai: mock(),
      retriever,
      heute: DEMO_STICHTAG,
      bestehend: alt,
      aufraeumen: true,
    });
    expect(mit.aufnahmen).not.toHaveProperty('alt');
    expect(Object.keys(mit.aufnahmen)).toHaveLength(BEISPIELE.length);
    expect((await lauf(mock(), alt)).aufnahmen).toHaveProperty('alt');
  });

  it('unerwarteter Fehler mitten im Lauf: Erledigtes bleibt, Abbruch gemeldet', async () => {
    const m = mock();
    const ai: AiProvider = {
      name: 'mock',
      generate: (req) =>
        req.user.includes(BEISPIELE[3]!.betreff)
          ? Promise.reject(new TypeError('kaputt'))
          : m.generate(req),
    };
    const r = await lauf(ai);
    expect(r.abbruch).toContain('kaputt');
    expect(r.proBeispiel).toHaveLength(3);
    expect(Object.keys(r.aufnahmen)).toHaveLength(3);
  });

  it('Abbruch plus --aufraeumen: bestehende Einträge bleiben erhalten', async () => {
    const m = mock();
    const ai: AiProvider = {
      name: 'mock',
      generate: (req) =>
        req.user.includes(BEISPIELE[3]!.betreff)
          ? Promise.reject(new TypeError('kaputt'))
          : m.generate(req),
    };
    const alt: Recordings = {
      alt: { model: 'm', recordedAt: '2026-01-01T00:00:00.000Z', data: 1 },
    };
    const r = await nimmAuf({
      ai,
      retriever,
      heute: DEMO_STICHTAG,
      bestehend: alt,
      aufraeumen: true,
    });
    expect(r.abbruch).toBeDefined();
    expect(r.aufraeumenUebersprungen).toBe(true);
    expect(r.aufnahmen.alt).toEqual(alt.alt);
    expect(Object.keys(r.aufnahmen)).toHaveLength(4);
  });

  it('ein Fehler des Anbieters zählt als Versuch und bricht nicht ab', async () => {
    const ai: AiProvider = {
      name: 'mock',
      generate: () => Promise.reject(new ProviderError('Netz weg')),
    };
    const r = await lauf(ai);
    expect(r.fehlgeschlagen).toBe(BEISPIELE.length);
    expect(r.aufnahmen).toEqual({});
  });
});

describe('zaehleVerbrauch', () => {
  it('summiert die vom API gemeldeten Tokens und reicht die Antwort unverändert durch', async () => {
    const antwort = () =>
      new Response(JSON.stringify({ usage: { input_tokens: 100, output_tokens: 20 } }), {
        headers: { 'content-type': 'application/json' },
      });
    const z = zaehleVerbrauch(async () => antwort());
    const res = await z.fetch('https://example.invalid');
    await z.fetch('https://example.invalid');
    expect((await res.json()) as unknown).toEqual({
      usage: { input_tokens: 100, output_tokens: 20 },
    });
    expect(z.summe()).toEqual({ anfragen: 2, eingabe: 200, ausgabe: 40 });
  });

  it('übersteht Antworten ohne usage', async () => {
    const z = zaehleVerbrauch(async () => new Response('kein json', { status: 500 }));
    await z.fetch('https://example.invalid');
    expect(z.summe()).toEqual({ anfragen: 1, eingabe: 0, ausgabe: 0 });
  });
});

describe('schreibeAufnahmen / leseAufnahmen', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aufnehmen-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const e = (data: unknown) => ({ model: 'm', recordedAt: 'x', data });
  it('schreibt sortiertes, lesbares JSON mit Zeilenende, atomar (keine Temp-Datei bleibt)', () => {
    const f = join(dir, 'a.json');
    schreibeAufnahmen(f, { b: e(2), a: e(1) });
    const text = readFileSync(f, 'utf8');
    expect(text.endsWith('\n')).toBe(true);
    expect(Object.keys(JSON.parse(text) as object)).toEqual(['a', 'b']);
    expect(readdirSync(dir)).toEqual(['a.json']);
  });
  it('liest gültige Dateien und meldet fehlende oder ungültige auf Deutsch', () => {
    const f = join(dir, 'b.json');
    writeFileSync(f, '{}');
    expect(leseAufnahmen(f)).toEqual({});
    expect(() => leseAufnahmen(join(dir, 'fehlt.json'))).toThrow(/nicht lesbar/);
    writeFileSync(f, '{kaputt');
    expect(() => leseAufnahmen(f)).toThrow(/nicht lesbar/);
    writeFileSync(f, '[]');
    expect(() => leseAufnahmen(f)).toThrow(/JSON-Objekt/);
  });
});

describe('Skript ohne Schlüssel', () => {
  it('meldet auf Deutsch und endet mit Exit 1, ohne Netz (leere Umgebung)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'aufnehmen-cli-'));
    try {
      const vorher = readFileSync(resolve(ROOT, 'apps/api/src/domain/aufnahmen.json'), 'utf8');
      const r = spawnSync(
        resolve(ROOT, 'node_modules/.bin/tsx'),
        [resolve(ROOT, 'scripts/aufnehmen.ts')],
        { env: { PATH: process.env.PATH ?? '', HOME: dir }, encoding: 'utf8', cwd: dir },
      );
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('ANTHROPIC_API_KEY');
      expect(r.stderr).toContain('fehlt');
      expect(readFileSync(resolve(ROOT, 'apps/api/src/domain/aufnahmen.json'), 'utf8')).toBe(
        vorher,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
