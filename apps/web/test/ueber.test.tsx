import { screen, within } from '@testing-library/react';
import { AUFNAHMEN, BEISPIELE } from 'api';
import { describe, expect, it } from 'vitest';
import messung from '../../../docs/messung-suche.json';
import { formatTag } from '../src/lib/format.ts';
import { LINKS } from '../src/lib/links.ts';
import { folgenSatz, offeneVerfahren } from '../src/lib/messung.ts';
import { renderApp } from './helpers.tsx';

const zahl = (n: number) => n.toFixed(2).replace('.', ',');

describe('Über diese Demo (/ueber)', () => {
  it('Vorlage → Prototyp, „Was läuft wo?“ und echte Messwerte statt Platzhaltern', () => {
    renderApp('/ueber');
    expect(screen.getByRole('heading', { level: 1, name: 'Über diese Demo' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: /Was läuft wo/ })).toBeInTheDocument();
    // Das Repository ist ein Klon der Vorlage, nicht über „Use this template“ entstanden.
    const vorlage = screen.getByRole('region', { name: 'Vorlage und Prototyp' });
    expect(within(vorlage).getByText('Aus der Vorlage geklont')).toBeInTheDocument();
    expect(vorlage).not.toHaveTextContent(/Use this template/);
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
    expect(LINKS.vertragsPr).toBe('https://github.com/GhassanAbuKhaled/mandatseingang/pull/1');
    expect(screen.getByRole('link', { name: /Pull Request ansehen/ })).toHaveAttribute(
      'href',
      'https://github.com/GhassanAbuKhaled/mandatseingang/pull/1',
    );
    expect(hrefs.filter((h) => h === '#' || h === '')).toEqual([]);
  });

  it('Hinweis zum Bau: Tests und unabhängiger Review, verlinkt auf das Review-Protokoll', () => {
    renderApp('/ueber');
    const hinweis = screen.getByText(/Mit KI-Unterstützung gebaut/);
    expect(hinweis).toHaveTextContent(
      'Mit KI-Unterstützung gebaut; jede Änderung mit Tests und unabhängigem Review geprüft – die Befunde stehen im Review-Protokoll',
    );
    expect(hinweis).not.toHaveTextContent(/selbst geprüft/);
    expect(within(hinweis).getByRole('link', { name: /^Review-Protokoll/ })).toHaveAttribute(
      'href',
      LINKS.reviewProtokoll,
    );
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

  it('„… folgen“ und die Suche im vollen Setup kommen aus der Messung (wie auf /messung)', () => {
    renderApp('/ueber');
    const satz = folgenSatz(offeneVerfahren());
    const karte = screen.getByRole('heading', { name: 'Messung der Suche' }).closest('li')!;
    if (satz) expect(karte).toHaveTextContent(`${satz}.`);
    else expect(karte).not.toHaveTextContent(/folg/);
    const suche = screen.getByRole('rowheader', { name: 'Suche' }).closest('tr')!;
    expect(suche).toHaveTextContent(
      offeneVerfahren().includes('hybrid')
        ? 'hybrid mit pgvector folgt'
        : 'Volltextsuche plus pgvector',
    );
  });

  it('erklärt Aufnahme und fiktive Vorgeschichte; die Angaben stimmen mit den Aufnahmen überein', () => {
    renderApp('/ueber');
    expect(
      screen.getByText(
        'Die Antworten zu den Beispielanfragen wurden einmal am 20.12.2026 mit Claude aufgezeichnet und werden in der Demo abgespielt. Die Zeiten im Verlauf gehören zur fiktiven Vorgeschichte.',
      ),
    ).toBeInTheDocument();
    // Was die Seite über die Aufnahmen sagt, belegen die Aufnahmen selbst.
    const aufnahmen = Object.values(AUFNAHMEN);
    expect(aufnahmen.length).toBeGreaterThanOrEqual(BEISPIELE.length);
    expect(new Set(aufnahmen.map((a) => formatTag(a.recordedAt)))).toEqual(new Set(['20.12.2026']));
    expect(aufnahmen.every((a) => /^claude/.test(a.model))).toBe(true);
    expect(
      screen.getByText(
        'Aufgezeichnete Claude-Antworten für die Beispiele, für freien Text ein regelbasierter Testmodus',
      ),
    ).toBeInTheDocument();
  });
});
