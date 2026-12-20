const BERLIN = 'Europe/Berlin';

const DATUM = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: BERLIN,
});

const TAG = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: BERLIN,
});

const KURZ = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: BERLIN,
});

const gueltig = (iso: string) => {
  const datum = new Date(iso);
  return Number.isNaN(datum.getTime()) ? null : datum;
};

/** ISO-Zeitpunkt als deutsches Datum mit Uhrzeit, z. B. „18.12.2026, 10:30“; wirft nie. */
export function formatDatum(iso: string): string {
  const datum = gueltig(iso);
  return datum ? DATUM.format(datum) : 'unbekanntes Datum';
}

/**
 * Kalendertag als „TT.MM.JJJJ“: `JJJJ-MM-TT` direkt (ohne Zeitzone), ein ISO-Zeitpunkt als Tag in
 * Berlin; wirft nie.
 */
export function formatTag(wert: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(wert);
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  const datum = gueltig(wert);
  return datum ? TAG.format(datum) : 'unbekanntes Datum';
}

/** Kurz für den Verlauf, z. B. „19.12. 08:47“; wirft nie. */
export function formatKurz(iso: string): string {
  const datum = gueltig(iso);
  if (!datum) return 'unbekannt';
  const t = Object.fromEntries(KURZ.formatToParts(datum).map((p) => [p.type, p.value]));
  return `${t.day}.${t.month}. ${t.hour}:${t.minute}`;
}

/** Zahl mit zwei Nachkommastellen und deutschem Komma, z. B. 0,70. */
export const formatZahl = (n: number) => n.toFixed(2).replace('.', ',');
