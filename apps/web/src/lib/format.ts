const DATUM = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Berlin',
});

/** ISO-Zeitpunkt als deutsches Datum mit Uhrzeit, z. B. „18.12.2026, 10:30“; wirft nie. */
export function formatDatum(iso: string): string {
  const datum = new Date(iso);
  return Number.isNaN(datum.getTime()) ? 'unbekanntes Datum' : DATUM.format(datum);
}
