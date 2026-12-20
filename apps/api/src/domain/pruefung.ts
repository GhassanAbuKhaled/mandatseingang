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
const vergleichstext = (text: string) => normalize(sanitizeForPrompt(text));

/** Steht das Zitat wörtlich im (vergleichbar gemachten) Anfragetext? Leere Zitate zählen nicht. */
function zitatGefunden(zitat: string, text: string): boolean {
  const z = vergleichstext(zitat);
  return z.length > 0 && text.includes(z);
}

/** Alle Quellen-IDs der Antwort (`quellen` und `fristen[].quelleId`), ohne Doppelte. */
const verwendeteQuellen = (antwort: TriageAntwort) => [
  ...new Set([
    ...antwort.quellen,
    ...antwort.fristen.flatMap((f) => (f.quelleId === null ? [] : [f.quelleId])),
  ]),
];

/**
 * Prüft, was zod nicht prüfen kann: Zitate wörtlich im Anfragetext, Quellen nur aus den
 * gefundenen Passagen, Daten im Kalender. Liefert deutsche Fehlertexte (leer = bestanden).
 */
export function pruefeTriage(antwort: TriageAntwort, ctx: PruefKontext): string[] {
  const text = vergleichstext(ctx.text);
  const treffer = new Set(ctx.trefferIds);
  const fehler: string[] = [];
  for (const f of antwort.fristen) {
    if (!zitatGefunden(f.zitat, text))
      fehler.push(`Zitat nicht im Anfragetext gefunden: "${f.zitat}"`);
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
      woertlich: zitate.filter((z) => zitatGefunden(z, text)).length,
      gesamt: zitate.length,
    },
    quellen: { ausSuche: quellen.filter((id) => treffer.has(id)).length, gesamt: quellen.length },
  };
}
