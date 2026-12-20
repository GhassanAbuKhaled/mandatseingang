import { describe, expect, it } from 'vitest';
import { istPassagenDatei, parsePassage } from '../src/index.ts';

const raw = `---
id: route-anlegen
dokument: Vorlage
titel: "Neue Route anlegen"
abschnitt: Schritt 1
art: anleitung
quelle_url: https://example.org/x
---

Zuerst den Vertrag ändern.
`;

describe('parsePassage', () => {
  it('liest Kopfbereich und Text', () => {
    expect(parsePassage('route.md', raw)).toEqual({
      id: 'route-anlegen',
      dokument: 'Vorlage',
      titel: 'Neue Route anlegen',
      abschnitt: 'Schritt 1',
      art: 'anleitung',
      quelleUrl: 'https://example.org/x',
      text: 'Zuerst den Vertrag ändern.',
    });
  });
  it('lässt optionale Felder weg und versteht CRLF', () => {
    const p = parsePassage(
      'a.md',
      '---\r\nid: a\r\ndokument: d\r\ntitel: t\r\nart: x\r\n---\r\nText\r\n',
    );
    expect(p).toEqual({ id: 'a', dokument: 'd', titel: 't', art: 'x', text: 'Text' });
  });
  it('nennt bei fehlendem Feld die Datei', () => {
    expect(() => parsePassage('kaputt.md', raw.replace('id: route-anlegen\n', ''))).toThrow(
      /kaputt\.md.*"id"/,
    );
  });
  it('nennt die Datei bei fehlendem Kopfbereich oder leerem Text', () => {
    expect(() => parsePassage('x.md', 'nur Text')).toThrow(/x\.md/);
    expect(() => parsePassage('y.md', '---\nid: a\ndokument: d\ntitel: t\nart: x\n---\n')).toThrow(
      /y\.md.*Text/,
    );
  });
});

describe('istPassagenDatei', () => {
  it('nimmt Markdown-Dateien und lässt Dokumentation in Großbuchstaben aus', () => {
    expect(istPassagenDatei('gwb-134.md')).toBe(true);
    expect(istPassagenDatei('/wissen/lf-vergabe-ruege.md')).toBe(true);
    expect(istPassagenDatei('QUELLEN.md')).toBe(false);
    expect(istPassagenDatei('/wissen/README.md')).toBe(false);
    expect(istPassagenDatei('notiz.txt')).toBe(false);
  });
});
