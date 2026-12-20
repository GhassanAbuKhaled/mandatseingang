import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEMO_STICHTAG,
  formatDatum,
  heuteAus,
  istKalenderdatum,
  kalendertag,
  tageZwischen,
} from '../../src/domain/stichtag.ts';

afterEach(() => {
  vi.useRealTimers();
});

describe('Stichtag', () => {
  it('DEMO_STICHTAG ist der 20.12.2026, 09:00 Uhr in Berlin', () => {
    expect(DEMO_STICHTAG.toISOString()).toBe('2026-12-20T08:00:00.000Z');
    expect(kalendertag(DEMO_STICHTAG)).toBe('2026-12-20');
  });

  it('kalendertag rechnet in Europe/Berlin (Winter- und Sommerzeit)', () => {
    expect(kalendertag(new Date('2026-12-20T22:59:00Z'))).toBe('2026-12-20');
    expect(kalendertag(new Date('2026-12-20T23:00:00Z'))).toBe('2026-12-21');
    expect(kalendertag(new Date('2027-07-01T21:59:00Z'))).toBe('2027-07-01');
    expect(kalendertag(new Date('2027-07-01T22:00:00Z'))).toBe('2027-07-02');
  });

  it('formatDatum und istKalenderdatum', () => {
    expect(formatDatum('2027-01-05')).toBe('05.01.2027');
    expect(istKalenderdatum('2028-02-29')).toBe(true);
    expect(istKalenderdatum('2027-02-29')).toBe(false);
  });

  it('tageZwischen zählt Kalendertage, auch über die Zeitumstellung', () => {
    expect(tageZwischen('2026-12-20', '2027-01-03')).toBe(14);
    expect(tageZwischen('2026-12-20', '2026-12-14')).toBe(-6);
    expect(tageZwischen('2027-03-27', '2027-03-29')).toBe(2);
    expect(tageZwischen('2026-12-20', '2026-12-20')).toBe(0);
  });

  it('heuteAus ohne Stichtag liefert die echte Zeit', () => {
    vi.useFakeTimers({ now: new Date('2027-05-04T10:00:00Z') });
    for (const stichtag of [undefined, '', '  ']) {
      expect(heuteAus(stichtag)().toISOString()).toBe('2027-05-04T10:00:00.000Z');
    }
  });

  it('heuteAus mit Stichtag liefert 09:00 Uhr Berlin an diesem Tag, jedes Mal ein neues Date', () => {
    const heute = heuteAus('2026-12-20');
    expect(heute().getTime()).toBe(DEMO_STICHTAG.getTime());
    heute().setFullYear(2000);
    expect(heute().getTime()).toBe(DEMO_STICHTAG.getTime());
    expect(heuteAus('2027-07-01')().toISOString()).toBe('2027-07-01T07:00:00.000Z');
  });

  it('heuteAus lehnt einen ungültigen Stichtag mit deutscher Meldung ab', () => {
    for (const stichtag of ['20.12.2026', '2026-02-30', '2026-12-20T09:00']) {
      expect(() => heuteAus(stichtag)).toThrow(
        `Ungültiger STICHTAG „${stichtag}“: erwartet wird ein Datum im Format JJJJ-MM-TT.`,
      );
    }
  });
});
