// Testmodus ohne KI: Regeln, die den Prompt lesen wie ein Modell und eine Antwort im Schema
// liefern. Läuft auch im Browser (Demo). Ein Vorschlag aus Stichwörtern und Daten – mehr nicht.
import { tokenize, type StructuredRequest } from '@plattform/ai';
import { formatDatum, istKalenderdatum, kalendertag, tageZwischen } from './stichtag.ts';
import type { TriageAntwort } from './triage-schema.ts';
import { RECHTSGEBIET_LABEL, RECHTSGEBIETE, type Rechtsgebiet } from './types.ts';

type Fachgebiet = Exclude<Rechtsgebiet, 'sonstiges'>;

/**
 * Stichwort-Stämme je Rechtsgebiet, so wie `tokenize` sie liefert (ein Test prüft jeden Stamm).
 * Stämme ab 5 Zeichen treffen auch Zusammensetzungen („netzanschlus“ → „Netzanschlussbegehren“),
 * kürzere nur das ganze Wort („gas“, nicht „Gast“).
 */
export const STICHWORTE: Record<Fachgebiet, readonly string[]> = {
  energierecht: [
    'netzentgelt',
    'netzanschlus',
    'netzbetreib',
    'regulierungsbehord',
    'landesregulierungsbehord',
    'bundesnetzagentur',
    'strom',
    'gas',
    'einspeis',
    'enwg',
    'eeg',
    'photovoltaik',
    'pv',
  ],
  vergaberecht: [
    'ausschreib',
    'vergab',
    'vergabekamm',
    'zuschlag',
    'angebot',
    'vorabinformatio',
    'bieteri',
    'ruge',
    'rugen',
  ],
  arbeitsrecht: [
    'kundig',
    'arbeitnehm',
    'arbeitgeb',
    'mitarbeit',
    'abmahn',
    'betriebsrat',
    'arbeitsvertrag',
    'arbeitsverhaltni',
  ],
  gesellschaftsrecht: [
    'gesellschaft',
    'mitgesellschaft',
    'geschaftsfuhr',
    'geschaftsanteil',
    'einsicht',
  ],
  datenschutzrecht: [
    'datenschutz',
    'dsgvo',
    'personenbezog',
    'datenpann',
    'kundendat',
    'hack',
    'hackerangriff',
    'auskunft',
  ],
};

const OFFENE_FRAGEN: Record<Rechtsgebiet, [string, string]> = {
  energierecht: [
    'Wann wurde Ihnen das Schreiben zugestellt oder wann haben Sie Ihr Anliegen beim Netzbetreiber eingereicht?',
    'Können Sie uns den bisherigen Schriftverkehr mit Behörde oder Netzbetreiber schicken?',
  ],
  vergaberecht: [
    'Wann genau wurde die Information des Auftraggebers abgesendet?',
    'Liegt der Auftragswert über dem EU-Schwellenwert?',
  ],
  arbeitsrecht: [
    'An welchem Tag und in welcher Form ist Ihnen das Schreiben zugegangen?',
    'Seit wann besteht das Arbeitsverhältnis, und gibt es einen Betriebsrat?',
  ],
  gesellschaftsrecht: [
    'Können Sie uns den Gesellschaftsvertrag und die aktuelle Gesellschafterliste schicken?',
    'Gibt es zu dieser Frage schon Beschlüsse oder Schriftverkehr unter den Gesellschaftern?',
  ],
  datenschutzrecht: [
    'Wann haben Sie von dem Vorfall oder dem Ersuchen erfahren?',
    'Welche Daten und wie viele Personen sind ungefähr betroffen?',
  ],
  sonstiges: [
    'Gibt es Schreiben, Verträge oder Fristen, die wir für Ihr Anliegen kennen sollten?',
    'Wie und wann sind Sie für einen Rückruf am besten erreichbar?',
  ],
};

const trifft = (token: string, stamm: string) =>
  stamm.length >= 5 ? token.startsWith(stamm) : token === stamm;

/** Liest Betreff, Anfragetext und Quellen-ids aus dem User-Teil des Prompts (siehe `buildPrompt`). */
function liesPrompt(user: string): { betreff: string; text: string; quellenIds: string[] } {
  const anfrage = /<anfrage\b([^>]*)>\n([\s\S]*?)\n<\/anfrage>/.exec(user);
  const quellen = /<quellen>([\s\S]*?)<\/quellen>/.exec(user)?.[1] ?? '';
  return {
    betreff: /\bbetreff="([^"]*)"/.exec(anfrage?.[1] ?? '')?.[1] ?? '',
    text: anfrage?.[2] ?? '',
    quellenIds: [...quellen.matchAll(/<quelle id="([^"]*)"/g)].map((m) => m[1]!),
  };
}

/** Rechtsgebiet mit den meisten Treffern; Gleichstand nach `RECHTSGEBIETE`, keiner → sonstiges. */
function einordnen(text: string): { gebiet: Rechtsgebiet; treffer: number } {
  const tokens = tokenize(text);
  let bestes: { gebiet: Rechtsgebiet; treffer: number } = { gebiet: 'sonstiges', treffer: 0 };
  for (const gebiet of RECHTSGEBIETE) {
    if (gebiet === 'sonstiges') continue;
    const staemme = STICHWORTE[gebiet];
    const treffer = tokens.filter((t) => staemme.some((s) => trifft(t, s))).length;
    if (treffer > bestes.treffer) bestes = { gebiet, treffer };
  }
  return bestes;
}

/** Sätze: getrennt an Absätzen und nach `.`, `!` oder `?` vor einem Großbuchstaben. */
const saetze = (text: string) =>
  text
    .split(/\n\s*\n/)
    .flatMap((absatz) => absatz.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ])/))
    .map((satz) => satz.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

/** Gültige Daten `T.M.JJJJ` im Text (jedes einmal), mit dem Satz, in dem sie stehen. */
function datenImText(text: string): { datum: string; satz: string }[] {
  const gefunden = new Map<string, string>();
  for (const satz of saetze(text)) {
    for (const m of satz.matchAll(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/g)) {
      const datum = `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
      if (istKalenderdatum(datum) && !gefunden.has(datum)) gefunden.set(datum, satz);
    }
  }
  return [...gefunden].map(([datum, satz]) => ({ datum, satz }));
}

/**
 * Regel für den `MockProvider`: Rechtsgebiet nach Stichwörtern in Betreff und Text, je gültigem
 * Datum eine Frist (Zitat = der Satz), Dringlichkeit hoch bei einem Datum 0–14 Tage nach `heute`,
 * mittel bei anderen Daten, sonst niedrig; Quellen = die ersten zwei gefundenen.
 */
export function mockRegeln(heute: Date): (req: StructuredRequest) => TriageAntwort {
  const heuteTag = kalendertag(heute);
  return (req) => {
    const { betreff, text, quellenIds } = liesPrompt(req.user);
    const { gebiet, treffer } = einordnen(`${betreff}\n${text}`);
    // Nur die ersten fünf Daten werden Fristen; die Dringlichkeit stützt sich auf genau diese.
    const daten = datenImText(text).slice(0, 5);
    const bald = daten
      .map((d) => d.datum)
      .filter((datum) => {
        const tage = tageZwischen(heuteTag, datum);
        return tage >= 0 && tage <= 14;
      })
      .sort()[0];

    const dringlichkeit = bald ? 'hoch' : daten.length > 0 ? 'mittel' : 'niedrig';
    const dringlichkeitGrund = bald
      ? `Regel: Ein Datum im Anfragetext (${formatDatum(bald)}) liegt höchstens 14 Tage nach heute.`
      : daten.length > 0
        ? 'Regel: Der Anfragetext nennt ein Datum, aber keines in den nächsten 14 Tagen.'
        : 'Regel: Der Anfragetext nennt kein Datum.';
    const einordnung =
      gebiet === 'sonstiges'
        ? 'kein Stichwort eines Rechtsgebiets gefunden'
        : `${treffer} Stichwort-Treffer für ${RECHTSGEBIET_LABEL[gebiet]}`;

    return {
      rechtsgebiet: gebiet,
      dringlichkeit,
      dringlichkeitGrund,
      zusammenfassung:
        `Regelbasierte Einordnung ohne KI: ${einordnung}. Betreff: „${betreff}“.`.slice(0, 600),
      fristen: daten.map(({ datum, satz }) => ({
        beschreibung:
          'Datum aus dem Anfragetext; welche Frist daran hängt, bestimmt der Testmodus nicht.',
        kurz: 'Datum im Anfragetext',
        datum,
        zitat: satz,
        quelleId: null,
      })),
      offeneFragen: [...OFFENE_FRAGEN[gebiet]],
      quellen: quellenIds.slice(0, 2),
    };
  };
}
