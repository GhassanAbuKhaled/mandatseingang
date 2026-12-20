import { describe, expect, it } from 'vitest';
import { DEMO_USERS } from '../../src/auth/demo-users.ts';
import { BEISPIEL_MANDANTEN, BEISPIELE, MARA_ID } from '../../src/domain/beispiele.ts';

const DATUM = /\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/g;

describe('BEISPIELE (Eingang aus dem Entwurf, Bildschirm 1)', () => {
  it('Betreff, Absender und Eingang wie im Entwurf, in dieser Reihenfolge', () => {
    const absender = (mandantId: string) =>
      [...DEMO_USERS, ...BEISPIEL_MANDANTEN].find((p) => p.id === mandantId)?.name;
    expect(
      BEISPIELE.map((b) => [b.betreff, b.unternehmen ?? absender(b.mandantId), b.eingang]),
    ).toEqual([
      [
        'Vorabinformation erhalten – Zuschlag an Mitbewerber',
        'Musterwerke GmbH',
        '2026-12-19T08:47:00+01:00',
      ],
      ['Datenpanne im Kundenportal', 'Beispiel Logistik AG', '2026-12-18T16:40:00+01:00'],
      ['Kündigung zum 31.01.2027 erhalten', 'Jonas Beispiel', '2026-12-16T11:02:00+01:00'],
      [
        'Festlegung zu Netzentgelten zugestellt',
        'Stadtwerke Beispielstadt',
        '2026-12-15T14:20:00+01:00',
      ],
      ['Netzanschluss für PV-Anlage verzögert', 'Solarhof Muster eG', '2026-12-12T09:31:00+01:00'],
      [
        'Gesellschaftervereinbarung prüfen lassen',
        'Muster Ventures GmbH',
        '2026-12-11T17:05:00+01:00',
      ],
      ['Bitte um Rückruf', 'Kontaktformular', '2026-12-19T07:58:00+01:00'],
    ]);
  });

  it('eindeutige Schlüssel; die erste Anfrage stammt von Mara', () => {
    expect(new Set(BEISPIELE.map((b) => b.schluessel)).size).toBe(BEISPIELE.length);
    expect(BEISPIELE[0]!.mandantId).toBe(MARA_ID);
    expect(DEMO_USERS.find((u) => u.id === MARA_ID)?.name).toBe('Mara Mandantin');
  });

  it('jede weitere Anfrage gehört zu einer Beispiel-Person mit passendem Unternehmen', () => {
    for (const b of BEISPIELE.slice(1)) {
      const person = BEISPIEL_MANDANTEN.find((p) => p.id === b.mandantId);
      expect(person, b.schluessel).toBeDefined();
      expect(b.unternehmen).toBe(person!.unternehmen);
    }
  });

  it('Texte wie von Mandant:innen: 120–700 Zeichen, Betreff im Rahmen des Vertrags', () => {
    for (const b of BEISPIELE) {
      expect(b.text.trim().length, b.schluessel).toBeGreaterThanOrEqual(120);
      expect(b.text.length, b.schluessel).toBeLessThanOrEqual(700);
      expect(b.betreff.trim().length).toBeGreaterThanOrEqual(3);
      expect(b.betreff.length).toBeLessThanOrEqual(200);
    }
  });

  it('enthalten nur diese Daten (Text 7 keines)', () => {
    expect(BEISPIELE.map((b) => [...b.text.matchAll(DATUM)].map((m) => m[0]))).toEqual([
      ['14.12.2026'],
      ['18.12.2026', '22.12.2026'],
      ['15.12.2026', '31.01.2027'],
      ['09.12.2026'],
      ['15.09.2026', '02.10.2026'],
      ['26.02.2027'],
      [],
    ]);
  });

  it('Text 1 enthält die beiden im Entwurf markierten Stellen wörtlich', () => {
    expect(BEISPIELE[0]!.text).toContain(
      'Am 14.12.2026 haben wir per E-Mail die Information erhalten',
    );
    expect(BEISPIELE[0]!.text).toContain(
      'Als Grund wird ein angeblich unvollständiges Preisblatt genannt',
    );
  });
});

describe('BEISPIEL_MANDANTEN', () => {
  it('feste ids …0004 bis …0009, Adressen bei musterkanzlei.test, kein Konflikt mit den Demo-Benutzern', () => {
    expect(BEISPIEL_MANDANTEN.map((p) => p.id)).toEqual(
      [4, 5, 6, 7, 8, 9].map((n) => `00000000-0000-4000-8000-00000000000${n}`),
    );
    for (const p of BEISPIEL_MANDANTEN) expect(p.email).toMatch(/^[a-z]+@musterkanzlei\.test$/);
    const alle = [...DEMO_USERS, ...BEISPIEL_MANDANTEN];
    expect(new Set(alle.map((p) => p.id)).size).toBe(alle.length);
    expect(new Set(alle.map((p) => p.email)).size).toBe(alle.length);
  });

  it('ein technisches Konto „Kontaktformular“ und eine Privatperson ohne Unternehmen', () => {
    expect(BEISPIEL_MANDANTEN.find((p) => p.name === 'Kontaktformular')?.unternehmen).toBeNull();
    expect(BEISPIEL_MANDANTEN.find((p) => p.name === 'Jonas Beispiel')?.unternehmen).toBeNull();
  });
});
