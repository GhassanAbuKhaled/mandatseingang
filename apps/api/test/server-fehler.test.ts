import { describe, expect, it } from 'vitest';
import { listenFehlerMeldung } from '../src/server-fehler.ts';

describe('listenFehlerMeldung', () => {
  it('nennt bei EADDRINUSE den belegten Port und was zu tun ist', () => {
    const fehler = Object.assign(new Error('listen EADDRINUSE: address already in use'), {
      code: 'EADDRINUSE',
    });
    const meldung = listenFehlerMeldung(fehler, 3000);
    expect(meldung).toMatch(/^Port 3000 ist schon belegt\./);
    expect(meldung).toContain('npm run dev');
    expect(meldung).toContain('PORT');
  });

  it('meldet andere Fehler mit ihrem Text', () => {
    expect(listenFehlerMeldung(new Error('EACCES'), 80)).toBe(
      'Die API konnte Port 80 nicht öffnen: EACCES',
    );
  });
});
