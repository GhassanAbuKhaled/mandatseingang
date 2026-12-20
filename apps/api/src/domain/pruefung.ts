// Fachliche Prüfungen der KI-Antwort. Läuft auch im Browser (Demo, Markierungen im Anfragetext):
// keine Node- oder SDK-Importe.
import type { components } from '@plattform/contract';
import { sanitizeForPrompt } from './prompt.ts';
import { istKalenderdatum } from './stichtag.ts';
import type { TriageAntwort } from './triage-schema.ts';

export type Pruefungen = components['schemas']['Triage']['pruefungen'];

export interface PruefKontext {
  /** Der Anfragetext, wie die Mandantin ihn geschickt hat. */
  text: string;
  /** `passageId`s der gefundenen Quellen. */
  trefferIds: string[];
}

/**
 * Vergleichsform für Zitate: NFC, typografische Anführungszeichen → `"`/`'`, Gedankenstriche →
 * `-`, Leerraum zusammengefasst, außen getrimmt.
 */
export function normalize(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[„“”]/g, '"')
    .replace(/[‚‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Vergleichsform des Texts, wie das Modell ihn im Prompt sah. */
export const vergleichstext = (text: string) => normalize(sanitizeForPrompt(text));

/** Kürzere Zitate belegen nichts (ein Buchstabe oder ein Wortrest stünde fast überall). */
export const MIN_ZITAT = 8;

const istWortzeichen = (zeichen: string | undefined) =>
  zeichen !== undefined && /[\p{L}\p{N}]/u.test(zeichen);

/**
 * Position des ersten Vorkommens von `zitat` in `text`, das nicht mitten in einem Wort beginnt
 * oder endet; sonst -1. Beide in Vergleichsform (`vergleichstext`). Dieselbe Regel nutzt das Web
 * für die Markierungen im Anfragetext.
 */
export function zitatPosition(zitat: string, text: string): number {
  for (let i = text.indexOf(zitat); i !== -1; i = text.indexOf(zitat, i + 1)) {
    const anfang = !(istWortzeichen(text[i - 1]) && istWortzeichen(zitat[0]));
    const ende = !(istWortzeichen(zitat.at(-1)) && istWortzeichen(text[i + zitat.length]));
    if (anfang && ende) return i;
  }
  return -1;
}

/**
 * Fehlertext für ein Zitat oder `null`: nach `normalize` mindestens 8 Zeichen und wörtlich an
 * Wortgrenzen im (vergleichbar gemachten) Anfragetext.
 */
function zitatFehler(zitat: string, text: string): string | null {
  const z = vergleichstext(zitat);
  if ([...z].length < MIN_ZITAT)
    return `Zitat zu kurz (mindestens ${MIN_ZITAT} Zeichen): "${zitat}"`;
  return zitatPosition(z, text) !== -1 ? null : `Zitat nicht im Anfragetext gefunden: "${zitat}"`;
}

/** Alle Quellen-IDs der Antwort (`quellen` und `fristen[].quelleId`), ohne Doppelte. */
const verwendeteQuellen = (antwort: TriageAntwort) => [
  ...new Set([
    ...antwort.quellen,
    ...antwort.fristen.flatMap((f) => (f.quelleId === null ? [] : [f.quelleId])),
  ]),
];

/**
 * Prüft, was zod nicht prüfen kann: Zitate wörtlich im Anfragetext (an Wortgrenzen, ab 8 Zeichen),
 * Quellen nur aus den gefundenen Passagen, Daten im Kalender. Liefert deutsche Fehlertexte (leer =
 * bestanden).
 */
export function pruefeTriage(antwort: TriageAntwort, ctx: PruefKontext): string[] {
  const text = vergleichstext(ctx.text);
  const treffer = new Set(ctx.trefferIds);
  const fehler: string[] = [];
  for (const f of antwort.fristen) {
    const zitat = zitatFehler(f.zitat, text);
    if (zitat) fehler.push(zitat);
    if (f.datum !== null && !istKalenderdatum(f.datum)) fehler.push(`Ungültiges Datum: ${f.datum}`);
    if (f.quelleId !== null && !treffer.has(f.quelleId))
      fehler.push(`Quelle nicht unter den gefundenen Passagen: ${f.quelleId}`);
  }
  for (const id of antwort.quellen) {
    if (!treffer.has(id)) fehler.push(`Quelle nicht unter den gefundenen Passagen: ${id}`);
  }
  return [...new Set(fehler)];
}

/** Zahlen für die Prüf-Anzeige („2 von 2 Zitaten wörtlich im Text“); `null` = Format ungültig. */
export function zaehlePruefungen(antwort: TriageAntwort | null, ctx: PruefKontext): Pruefungen {
  if (!antwort) {
    return {
      formatGueltig: false,
      zitate: { woertlich: 0, gesamt: 0 },
      quellen: { ausSuche: 0, gesamt: 0 },
    };
  }
  const text = vergleichstext(ctx.text);
  const treffer = new Set(ctx.trefferIds);
  const zitate = antwort.fristen.map((f) => f.zitat);
  const quellen = verwendeteQuellen(antwort);
  return {
    formatGueltig: true,
    zitate: {
      woertlich: zitate.filter((z) => zitatFehler(z, text) === null).length,
      gesamt: zitate.length,
    },
    quellen: { ausSuche: quellen.filter((id) => treffer.has(id)).length, gesamt: quellen.length },
  };
}
