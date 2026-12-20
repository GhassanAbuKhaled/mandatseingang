// Ergebnis der Suchmessung als Markdown (docs/messung-suche.md) und JSON (für die Seite /messung).
// Browser-sicher: keine Node-Importe, damit die Web-App den Typ `Messung` verwenden kann.
import type { EvalReport } from './evaluate.ts';

/** Inhalt der JSON-Datei neben der Markdown-Tabelle; nur Verfahren, die wirklich gemessen wurden. */
export interface Messung {
  /** Tag der Messung (YYYY-MM-DD, Europe/Berlin). */
  stand: string;
  faelle: number;
  passagen: number;
  k: 3;
  ergebnisse: { methode: string; hitAt3: number; mrr: number }[];
}

/** Kalendertag in Europe/Berlin als YYYY-MM-DD. */
export function standBerlin(zeit: Date): string {
  const teile = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(zeit);
  const wert = (typ: Intl.DateTimeFormatPartTypes) => teile.find((t) => t.type === typ)?.value;
  return `${wert('year')}-${wert('month')}-${wert('day')}`;
}

export function messungJson(eingabe: {
  zeit: Date;
  faelle: number;
  passagen: number;
  berichte: EvalReport[];
}): Messung {
  for (const b of eingabe.berichte) {
    if (b.k !== 3) throw new Error(`Die Messung erwartet k = 3, nicht ${b.k} (${b.method}).`);
  }
  return {
    stand: standBerlin(eingabe.zeit),
    faelle: eingabe.faelle,
    passagen: eingabe.passagen,
    k: 3,
    ergebnisse: eingabe.berichte.map((b) => ({ methode: b.method, hitAt3: b.hitAtK, mrr: b.mrr })),
  };
}

const zahl = (n: number) => n.toFixed(2).replace('.', ',');

/** Tabelle mit einer Zeile je Verfahren (Werte auf zwei Stellen, deutsches Komma). */
export function messungTabelle(messung: Messung): string {
  return [
    '| Datum | Modell | Verfahren | Hit@3 | MRR |',
    '| --- | --- | --- | --- | --- |',
    ...messung.ergebnisse.map(
      (e) =>
        `| ${messung.stand} | – (kein Modell) | ${e.methode} | ${zahl(e.hitAt3)} | ${zahl(e.mrr)} |`,
    ),
  ].join('\n');
}

export function messungMarkdown(messung: Messung): string {
  return `# Messung der Suche\n\nGemessen mit \`npm run eval:suche\` auf ${messung.faelle} Anfragen.\n\n${messungTabelle(messung)}\n`;
}

/** `docs/messung-suche.md` → `docs/messung-suche.json`; ohne `.md`-Endung wird `.json` angehängt. */
export function jsonPfadZu(markdownPfad: string): string {
  return /\.md$/i.test(markdownPfad)
    ? markdownPfad.replace(/\.md$/i, '.json')
    : `${markdownPfad}.json`;
}
