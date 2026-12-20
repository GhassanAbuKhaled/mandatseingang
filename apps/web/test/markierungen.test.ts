import { describe, expect, it } from 'vitest';
import { zaehlePruefungen } from 'api/browser';
import { findeMarkierungen } from '../src/lib/markierungen.ts';

const text = `Sehr geehrte Damen und Herren,

am 14.12.2026 haben wir per E-Mail die „Information“
erhalten – unser Angebot wird nicht berücksichtigt. Als Grund nennt die Vergabestelle ein <b>unvollständiges</b> Preisblatt.`;

/** Der markierte Ausschnitt im Originaltext. */
const markiert = (t: string, zitate: string[]) =>
  findeMarkierungen(t, zitate).map((m) => t.slice(m.start, m.end));

describe('findeMarkierungen', () => {
  it('findet ein Zitat mit zusammengefasstem Leerraum und "…" statt „…“ an der richtigen Stelle', () => {
    const [m, ...rest] = findeMarkierungen(text, ['per E-Mail die "Information" erhalten']);
    expect(rest).toEqual([]);
    expect(m).toBeDefined();
    expect(text.slice(m!.start, m!.end)).toBe('per E-Mail die „Information“\nerhalten');
    expect(m!.start).toBe(text.indexOf('per E-Mail'));
    expect(m!.zitat).toBe(text.slice(m!.start, m!.end));
  });

  it('Gedankenstrich und ‹ › (wie im Prompt) zählen wie im Server', () => {
    expect(markiert(text, ['erhalten - unser Angebot'])).toEqual(['erhalten – unser Angebot']);
    expect(markiert(text, ['ein ‹b›unvollständiges‹/b› Preisblatt'])).toEqual([
      'ein <b>unvollständiges</b> Preisblatt',
    ]);
  });

  it('fehlendes Zitat, Zitat unter 8 Zeichen oder mitten im Wort: keine Markierung', () => {
    expect(findeMarkierungen(text, ['steht nicht im Text'])).toEqual([]);
    expect(findeMarkierungen(text, ['E-Mail', 'Angebot', ' \n '])).toEqual([]);
    expect(findeMarkierungen(text, ['nformation“ erhalten', 'haben wir per E-Ma'])).toEqual([]);
  });

  it('überlappende Zitate werden zu einer Markierung zusammengefasst, Ergebnis sortiert', () => {
    expect(
      markiert(text, [
        'Als Grund nennt die Vergabestelle',
        'am 14.12.2026 haben wir',
        'haben wir per E-Mail',
        'nennt die Vergabestelle ein',
      ]),
    ).toEqual(['am 14.12.2026 haben wir per E-Mail', 'Als Grund nennt die Vergabestelle ein']);
  });

  it('zerlegte Umlaute (NFD) im Text: Positionen umfassen die Originalzeichen', () => {
    const nfd = 'Mit freundlichen Gru\u0308ßen aus Musterstadt';
    expect(markiert(nfd, ['freundlichen Grüßen'])).toEqual(['freundlichen Gru\u0308ßen']);
  });

  it('dieselbe Regel wie die Prüfung im Server (zaehlePruefungen)', () => {
    const zitate = [
      'per E-Mail die "Information" erhalten',
      'am 14.12.2026',
      'E-Mail',
      'nformation“ erhalten',
      'wird nicht berücksichtigt.',
      'wird nicht berücksichtigt. Als',
      'unvollständiges</b> Preisblatt',
      'Preisblatt.',
      'nicht im Text vorhanden',
    ];
    for (const zitat of zitate) {
      const server = zaehlePruefungen(
        {
          rechtsgebiet: 'vergaberecht',
          dringlichkeit: 'hoch',
          dringlichkeitGrund: 'x',
          zusammenfassung: 'x',
          fristen: [{ beschreibung: 'x', kurz: 'x', datum: null, zitat, quelleId: null }],
          offeneFragen: [],
          quellen: [],
        },
        { text, trefferIds: [] },
      );
      expect(findeMarkierungen(text, [zitat]).length, zitat).toBe(server.zitate.woertlich);
    }
  });
});
