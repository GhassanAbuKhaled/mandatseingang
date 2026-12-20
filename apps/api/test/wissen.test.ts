import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Bm25Retriever, type EvalCase, type Passage } from '@plattform/ai';
import { loadEvalCases, loadPassages } from '@plattform/ai/node';
import type { components } from '@plattform/contract';
import { beforeAll, describe, expect, it } from 'vitest';

type Rechtsgebiet = components['schemas']['Rechtsgebiet'];

const WISSEN = resolve(import.meta.dirname, '../../../wissen');
const FIKTIV = 'Fiktiver Inhalt der Musterkanzlei – keine Rechtsberatung.';
const ARTEN = ['gesetz', 'leitfaden', 'musterfall'];
const OFFIZIELLE_QUELLEN = ['www.gesetze-im-internet.de', 'eur-lex.europa.eu'];

/** Ids, die spätere Tasks (Triage, Demo, Wissensbasis, Messung) verwenden. */
const ERWARTETE_IDS = [
  'enwg-17',
  'enwg-21',
  'enwg-36',
  'enwg-75',
  'enwg-78',
  'eeg-8',
  'gwb-134',
  'gwb-135',
  'gwb-160',
  'kschg-1',
  'kschg-4',
  'bgb-622',
  'gmbhg-46',
  'gmbhg-51a',
  'dsgvo-12',
  'dsgvo-15',
  'dsgvo-33',
  'dsgvo-34',
  'lf-netzentgelt-beschwerde',
  'lf-netzanschluss-streit',
  'lf-vergabe-ruege',
  'lf-vergabe-wartefrist',
  'lf-kuendigung-arbeitgeber',
  'lf-kuendigung-klagefrist',
  'lf-datenpanne-72h',
  'lf-auskunftsersuchen',
  'lf-gesellschafterstreit',
  'lf-mandatsannahme',
  'lf-fristennotiz',
  'mf-stadtwerke-netzentgelt',
  'mf-solarpark-anschluss',
  'mf-bieter-ausgeschlossen',
  'mf-zuschlag-information',
  'mf-betriebsbedingte-kuendigung',
  'mf-hackerangriff',
  'mf-auskunft-ex-mitarbeiter',
  'mf-gesellschafter-auskunft',
];

/** Mindestzahl an Testanfragen je Rechtsgebiet (Record erzwingt alle Werte des Vertrags). */
const MINDESTENS: Record<Rechtsgebiet, number> = {
  energierecht: 3,
  vergaberecht: 3,
  arbeitsrecht: 3,
  gesellschaftsrecht: 3,
  datenschutzrecht: 3,
  sonstiges: 2,
};

const woerter = (text: string) => text.split(/\s+/).filter(Boolean);
const ohneFiktivZeile = (text: string) =>
  text
    .split('\n')
    .filter((zeile) => zeile !== FIKTIV)
    .join('\n');

/** Folgen von n Wörtern (klein, nur Buchstaben/Ziffern) – erkennt kopierte Formulierungen. */
function wortfolgen(text: string, n: number): Set<string> {
  const w = text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + n <= w.length; i++) out.add(w.slice(i, i + n).join(' '));
  return out;
}

describe('Wissensbasis (wissen/)', () => {
  let passagen: Passage[] = [];
  let quellen = '';

  beforeAll(async () => {
    passagen = await loadPassages(WISSEN);
    quellen = await readFile(join(WISSEN, 'QUELLEN.md'), 'utf8');
  });

  const nachArt = (art: string) => passagen.filter((p) => p.art === art);

  it('alle Dateien lassen sich lesen, die Ids sind eindeutig', () => {
    const ids = passagen.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(passagen.length).toBeGreaterThanOrEqual(ERWARTETE_IDS.length);
  });

  it('enthält alle Passagen, auf die spätere Schritte verweisen', () => {
    const ids = new Set(passagen.map((p) => p.id));
    expect(ERWARTETE_IDS.filter((id) => !ids.has(id))).toEqual([]);
  });

  it('kennt nur die Arten gesetz, leitfaden und musterfall', () => {
    expect(passagen.filter((p) => !ARTEN.includes(p.art)).map((p) => p.id)).toEqual([]);
  });

  it('jedes Gesetz hat eine Quelle auf gesetze-im-internet.de oder eur-lex.europa.eu', () => {
    const ohneOffizielleQuelle = nachArt('gesetz').filter((p) => {
      if (!p.quelleUrl) return true;
      const url = new URL(p.quelleUrl);
      return url.protocol !== 'https:' || !OFFIZIELLE_QUELLEN.includes(url.hostname);
    });
    expect(ohneOffizielleQuelle.map((p) => p.id)).toEqual([]);
  });

  it('jedes Gesetz steht mit Fundstelle und Abrufdatum in QUELLEN.md', () => {
    expect(quellen).toContain('20.12.2026');
    const fehlen = nachArt('gesetz').filter((p) => !quellen.includes(p.quelleUrl ?? '\u0000'));
    expect(fehlen.map((p) => p.id)).toEqual([]);
  });

  it('Gesetzestexte tragen § oder Art. im Titel und keinen Fiktiv-Hinweis', () => {
    for (const p of nachArt('gesetz')) {
      expect(p.titel, p.id).toMatch(/^(§ \d+[a-z]? |Art\. \d+ )/);
      expect(p.text, p.id).not.toContain(FIKTIV);
    }
  });

  it('jeder Leitfaden und jeder Musterfall trägt die Zeile zum fiktiven Inhalt', () => {
    const ohne = [...nachArt('leitfaden'), ...nachArt('musterfall')].filter(
      (p) => !p.text.split('\n').includes(FIKTIV),
    );
    expect(ohne.map((p) => p.id)).toEqual([]);
  });

  it('fiktive Inhalte verlinken keine Quelle', () => {
    const mitUrl = [...nachArt('leitfaden'), ...nachArt('musterfall')].filter((p) => p.quelleUrl);
    expect(mitUrl.map((p) => p.id)).toEqual([]);
  });

  it('jeder Leitfaden hat 80 bis 200 Wörter (ohne die Fiktiv-Zeile)', () => {
    const ausserhalb = nachArt('leitfaden')
      .map((p) => ({ id: p.id, woerter: woerter(ohneFiktivZeile(p.text)).length }))
      .filter((x) => x.woerter < 80 || x.woerter > 200);
    expect(ausserhalb).toEqual([]);
  });
});

/**
 * SHA-256 des Textes (ohne Kopfbereich) jeder Gesetzespassage. Die Texte sind wörtlich aus den
 * amtlichen Quellen übernommen (wissen/QUELLEN.md). Schlägt der Test fehl, wurde ein Gesetzestext
 * verändert: erst gegen die amtliche Quelle prüfen, dann den Hash hier bewusst aktualisieren.
 */
const GESETZ_SHA256: Record<string, string> = {
  'bgb-622': 'f6a3f75d5cb0f28679b865bc9dc21000dbea38ceba6f56c41806955e0c861d06',
  'dsgvo-12': '40d69c524814f425030edb2aa1e9fad66f451dafd96848d477b64bdd043fe78a',
  'dsgvo-15': '661892650e7975901b3f980c37ebb7e6758b4548d39ebd6abd092739e10c1daa',
  'dsgvo-33': '740b03647dd2af39749fa9a5dc6c2595149f0f50864db35158a2b6cc94cbf04e',
  'dsgvo-34': '54e275532d2f87a1a9d60b27a0810a307c39e837e815effb24812d9044ae363c',
  'eeg-8': 'f80af985e754a28a9dd51a9c0f8dd2b539321abc446a1f8eb2492e00ddde29cb',
  'enwg-17': 'cc6db78a99d72f40ff8c065e4e44135755199bb782c706b71472493c803b63a2',
  'enwg-21': '735db5a99f6f13ddf5f5119d2385313af1aea0ac40a3f6c4a17ff2e3b8b9fb0e',
  'enwg-36': '30299d99a934592dd4330e09badab87881b76473f250ff186f66bae05d0692c8',
  'enwg-75': '82706e45941c8c11f3c11b5e4be21eb385b65a4fde89ee834414f3dc44846f8b',
  'enwg-78': 'e4089c4541680a1a90b6db762be59cc55b8d839f8df1f471cf8dc40e3369f2bc',
  'gmbhg-46': 'd1f6796cd28f39161ccf1ae75b1d64f07b973158d1a4911c441c3a23cf55bbdf',
  'gmbhg-51a': '353fdd29e3b712ceb1ddd9c6839c1c68faa922287cbd7828f156113e451b7ef6',
  'gwb-134': 'be53e32e2034a6beca2c85f2c89d5aa8e21469994f1f2d2ee3cc0902e0b4804d',
  'gwb-135': '9b107f225b34b53ff6b609fda3d44ac154abdb2139453f3b49c9f96d2b399024',
  'gwb-160': 'a8cbe92739da417f10926afe56070eedbd535558b73beae0a81502b7944cb6a3',
  'kschg-1': '81fd8a9c0142e9692ccecdfc24003ee6d433b371c47346d519b61beaf7632739',
  'kschg-4': 'c3629589d74fd1232f5d0a3186cc62383a6e0872b12dd21fbea21efa9ea38bf4',
};

const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

describe('Gesetzestexte sind gegen Handänderungen gesichert', () => {
  let gesetze: Passage[] = [];

  beforeAll(async () => {
    gesetze = (await loadPassages(WISSEN)).filter((p) => p.art === 'gesetz');
  });

  it('jede Gesetzespassage hat einen hinterlegten Hash und umgekehrt', () => {
    expect(gesetze.map((p) => p.id).sort()).toEqual(Object.keys(GESETZ_SHA256).sort());
  });

  it('kein Gesetzestext weicht vom geprüften Stand ab', () => {
    const geaendert = gesetze.filter((p) => sha256(p.text) !== GESETZ_SHA256[p.id]);
    expect(
      geaendert.map((p) => p.id),
      'Gesetzestext geändert – gegen die amtliche Quelle prüfen, dann GESETZ_SHA256 anpassen',
    ).toEqual([]);
  });
});

/**
 * Betreffzeilen der 7 Demo-Anfragen (die Texte schreibt Task 16) und Passagen, von denen mindestens
 * eine unter den ersten 5 BM25-Treffern stehen soll – damit jede Demo-Anfrage echte Quellen findet.
 */
const DEMO_THEMEN: [betreff: string, passend: string[]][] = [
  [
    'Vorabinformation erhalten – Zuschlag an Mitbewerber',
    ['gwb-134', 'gwb-160', 'lf-vergabe-wartefrist', 'lf-vergabe-ruege', 'mf-zuschlag-information'],
  ],
  ['Datenpanne im Kundenportal', ['dsgvo-33', 'dsgvo-34', 'lf-datenpanne-72h', 'mf-hackerangriff']],
  [
    'Kündigung zum 31.01.2027 erhalten',
    ['kschg-1', 'kschg-4', 'bgb-622', 'lf-kuendigung-klagefrist'],
  ],
  [
    'Festlegung zu Netzentgelten zugestellt',
    ['enwg-21', 'enwg-75', 'enwg-78', 'lf-netzentgelt-beschwerde', 'mf-stadtwerke-netzentgelt'],
  ],
  [
    'Netzanschluss für PV-Anlage verzögert',
    ['eeg-8', 'enwg-17', 'lf-netzanschluss-streit', 'mf-solarpark-anschluss'],
  ],
  [
    'Gesellschaftervereinbarung prüfen lassen',
    ['gmbhg-46', 'gmbhg-51a', 'lf-gesellschafterstreit'],
  ],
  ['Bitte um Rückruf', ['lf-mandatsannahme']],
];

describe('Demo-Themen finden Quellen in der Wissensbasis', () => {
  let retriever: Bm25Retriever;

  beforeAll(async () => {
    retriever = new Bm25Retriever(await loadPassages(WISSEN));
  });

  it.each(DEMO_THEMEN)('%s', async (betreff, passend) => {
    const ids = (await retriever.retrieve(betreff, 5)).map((h) => h.passage.id);
    expect(
      ids.filter((id) => passend.includes(id)),
      ids.join(', '),
    ).not.toEqual([]);
  });
});

describe('Testanfragen (wissen/eval/anfragen.json)', () => {
  let passagen: Passage[] = [];
  let faelle: EvalCase[] = [];

  beforeAll(async () => {
    passagen = await loadPassages(WISSEN);
    faelle = await loadEvalCases(join(WISSEN, 'eval/anfragen.json'));
  });

  it('enthält 20 Anfragen mit eindeutigen Ids', () => {
    expect(faelle).toHaveLength(20);
    expect(new Set(faelle.map((f) => f.id)).size).toBe(20);
  });

  it('jede Anfrage erwartet 1 bis 3 vorhandene Passagen', () => {
    const ids = new Set(passagen.map((p) => p.id));
    for (const f of faelle) {
      expect(f.erwartet.length, f.id).toBeGreaterThanOrEqual(1);
      expect(f.erwartet.length, f.id).toBeLessThanOrEqual(3);
      expect(
        f.erwartet.filter((id) => !ids.has(id)),
        f.id,
      ).toEqual([]);
    }
  });

  it('jedes Rechtsgebiet kommt oft genug vor (mindestens 3, sonstiges 2)', () => {
    const gebiete = Object.keys(MINDESTENS);
    expect(faelle.filter((f) => !gebiete.includes(f.rechtsgebiet ?? '')).map((f) => f.id)).toEqual(
      [],
    );
    const anzahl = Object.fromEntries(
      Object.keys(MINDESTENS).map((g) => [g, faelle.filter((f) => f.rechtsgebiet === g).length]),
    );
    for (const [gebiet, min] of Object.entries(MINDESTENS)) {
      expect(anzahl[gebiet], gebiet).toBeGreaterThanOrEqual(min);
    }
  });

  it('Anfragen übernehmen keine Formulierungen aus den Passagen (keine 6 Wörter in Folge)', () => {
    const ausPassagen = new Set(passagen.flatMap((p) => [...wortfolgen(p.text, 6)]));
    const kopiert = faelle.flatMap((f) =>
      [...wortfolgen(f.anfrage, 6)].filter((s) => ausPassagen.has(s)).map((s) => `${f.id}: ${s}`),
    );
    expect(kopiert).toEqual([]);
  });
});
