/** „Heute“ in Demo, Aufzeichnung und lokalem Seed: 20.12.2026, 09:00 Uhr in Berlin. */
export const DEMO_STICHTAG = new Date('2026-12-20T09:00:00+01:00');

const BERLIN = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Kalendertag (`JJJJ-MM-TT`) des Zeitpunkts in Europe/Berlin. */
export function kalendertag(zeitpunkt: Date): string {
  const teile = Object.fromEntries(BERLIN.formatToParts(zeitpunkt).map((t) => [t.type, t.value]));
  return `${teile.year}-${teile.month}-${teile.day}`;
}

/** `JJJJ-MM-TT` → `TT.MM.JJJJ`. */
export function formatDatum(datum: string): string {
  const [jahr, monat, tag] = datum.split('-');
  return `${tag}.${monat}.${jahr}`;
}

/** Gibt es das Datum (`JJJJ-MM-TT`) im Kalender? */
export function istKalenderdatum(datum: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datum);
  if (!m) return false;
  const [jahr, monat, tag] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(jahr, monat - 1, tag));
  return d.getUTCFullYear() === jahr && d.getUTCMonth() === monat - 1 && d.getUTCDate() === tag;
}

/** Kalendertage von `von` bis `bis` (beide `JJJJ-MM-TT`); negativ, wenn `bis` früher liegt. */
export function tageZwischen(von: string, bis: string): number {
  const utc = (datum: string) => {
    const [jahr, monat, tag] = datum.split('-').map(Number);
    return Date.UTC(jahr!, monat! - 1, tag!);
  };
  return Math.round((utc(bis) - utc(von)) / 86_400_000);
}

const STUNDE_BERLIN = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin',
  hour: '2-digit',
  hourCycle: 'h23',
});

/**
 * Uhr für „heute“: Mit Stichtag (`STICHTAG=2026-12-20`) immer 09:00 Uhr Berlin an diesem Tag – so
 * passen Demo, Seed und aufgezeichnete Antworten zusammen –, sonst die echte Zeit.
 */
export function heuteAus(stichtag?: string): () => Date {
  const tag = stichtag?.trim();
  if (!tag) return () => new Date();
  if (!istKalenderdatum(tag)) {
    throw new Error(
      `Ungültiger STICHTAG „${stichtag}“: erwartet wird ein Datum im Format JJJJ-MM-TT.`,
    );
  }
  // 09:00 Uhr Berlin ist im Winter 08:00 UTC, in der Sommerzeit 07:00 UTC.
  const zeitpunkt = ['+01:00', '+02:00']
    .map((versatz) => new Date(`${tag}T09:00:00${versatz}`))
    .find((d) => STUNDE_BERLIN.formatToParts(d).find((t) => t.type === 'hour')?.value === '09')!;
  return () => new Date(zeitpunkt.getTime());
}
