import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import messung from '../../../docs/messung-suche.json';
import { LINKS } from '../src/lib/links.ts';
import { renderApp } from './helpers.tsx';

const zahl = (n: number) => n.toFixed(2).replace('.', ',');

describe('Über diese Demo (/ueber)', () => {
  it('Vorlage → Prototyp, „Was läuft wo?“ und echte Messwerte statt Platzhaltern', () => {
    renderApp('/ueber');
    expect(screen.getByRole('heading', { level: 1, name: 'Über diese Demo' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /Was läuft wo/ })).toBeInTheDocument();
    const bm25 = messung.ergebnisse.find((e) => e.methode === 'bm25')!;
    expect(
      screen.getByText(new RegExp(`Hit@3 ${zahl(bm25.hitAt3)} und MRR ${zahl(bm25.mrr)}`)),
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/\[[^\]]*(Werte|sha)[^\]]*\]/);
  });

  it('alle Links aus lib/links.ts; ohne veröffentlichten Demo-PR kein PR-Link', () => {
    renderApp('/ueber');
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    for (const url of [
      LINKS.vorlageRepo,
      LINKS.vorlageStartseite,
      LINKS.repo,
      LINKS.adr0003,
      LINKS.messungDoku,
      LINKS.cvMatcher,
      LINKS.triageTests,
    ]) {
      expect(hrefs).toContain(url);
    }
    expect(LINKS.vertragsPr).toBeNull();
    expect(screen.queryByRole('link', { name: /Pull Request ansehen/ })).not.toBeInTheDocument();
    expect(hrefs.filter((h) => h === '#' || h === '')).toEqual([]);
  });

  it('erklärt den Fehlerweg: zweimal durchgefallen → „KI-Vorschlag nicht verwendbar“', () => {
    renderApp('/ueber');
    const abschnitt = screen.getByRole('region', { name: 'Wenn der KI-Vorschlag nicht taugt' });
    expect(within(abschnitt).getByText(/KI-Vorschlag nicht verwendbar/)).toBeInTheDocument();
    expect(within(abschnitt).getByRole('link', { name: /Tests auf GitHub/ })).toHaveAttribute(
      'href',
      LINKS.triageTests,
    );
  });
});
