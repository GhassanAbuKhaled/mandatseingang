const DATUM = new Intl.DateTimeFormat('de-DE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Europe/Berlin',
});

/** ISO-Zeitpunkt als deutsches Datum mit Uhrzeit, z. B. „18.12.2026, 10:30“. */
export const formatDatum = (iso: string) => DATUM.format(new Date(iso));
