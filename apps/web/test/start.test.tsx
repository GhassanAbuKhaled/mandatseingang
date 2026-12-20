import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { CI_PRUEFUNGEN } from '../src/lib/ci.ts';
import { createDemoSession } from '../src/lib/demo-session.ts';
import { recordingBackend, renderApp } from './helpers.tsx';

function baustein(name: string) {
  return screen.getByRole('heading', { name, level: 3 }).closest('article') as HTMLElement;
}

describe('Startseite (Demo-Modus)', () => {
  it('öffnet als Demo-Partner mit Hero und Demo-Hinweis', async () => {
    renderApp('/');
    expect(
      screen.getByRole('heading', { name: 'Ihr Prototyp läuft.', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Partner' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Demo-Partner')).toBeInTheDocument();
    expect(screen.getByText(/alle Daten bleiben in Ihrem Browser\./)).toHaveTextContent(
      'Demo-Modus – alle Daten bleiben in Ihrem Browser.',
    );
  });

  it('zeigt in den Bausteinen nur echte Werte', async () => {
    renderApp('/');
    expect(await within(baustein('Login')).findByText('läuft')).toBeInTheDocument();
    expect(within(baustein('Rollen und Rechte')).getByText('3 Rollen')).toBeInTheDocument();
    expect(within(baustein('Datenvertrag')).getByText('Typen aktuell')).toBeInTheDocument();
    // Das Demo-Backend nutzt den Anbieter `recorded` (leere Aufzeichnungen, Mock als Fallback).
    expect(await within(baustein('KI-Schicht')).findByText('aktiv: recorded')).toBeInTheDocument();
    expect(within(baustein('Suche (RAG)')).getByText('bereit')).toBeInTheDocument();
    expect(
      within(baustein('CI und Freigaben')).getByText(`${CI_PRUEFUNGEN.length} Prüfungen`),
    ).toBeInTheDocument();
  });

  it('behauptet nur, was die Vorlage heute kann', () => {
    renderApp('/');
    // BM25 läuft; Vektor- und Hybridsuche sind Bausteine, pgvector kommt erst später.
    const suche = baustein('Suche (RAG)');
    expect(suche).toHaveTextContent(
      'retrieve() findet passende Textstellen per Stichwort; Vektor- und Hybridsuche sind vorbereitet.',
    );
    expect(within(suche).getByText('packages/ai · pgvector folgt')).toBeInTheDocument();
    // Die CI läuft bei Pull Requests und auf main, nicht bei jedem Push.
    expect(baustein('CI und Freigaben')).toHaveTextContent('bei jedem Pull Request und auf main');
    expect(baustein('KI-Schicht')).toHaveTextContent(
      'Anbieter austauschbar: mock, recorded, Claude oder ein eigenes Modell in der EU.',
    );
  });

  it('nennt im Terminal dieselbe API-Adresse wie npm run setup (Server bindet 127.0.0.1)', () => {
    renderApp('/');
    const terminal = screen.getByText(/^Terminal:/).closest('figure') as HTMLElement;
    expect(terminal).toHaveTextContent('http://127.0.0.1:3000');
    expect(terminal).not.toHaveTextContent('localhost:3000');
  });

  it('meldet „nicht erreichbar“, wenn /api/health nicht antwortet', async () => {
    const { backend } = recordingBackend();
    const store = createDemoSession({
      ...backend,
      fetch: (req) =>
        new URL(req.url).pathname === '/api/health'
          ? Promise.reject(new TypeError('Failed to fetch'))
          : backend.fetch(req),
    });
    renderApp('/', store);
    expect(await within(baustein('Login')).findByText('nicht erreichbar')).toBeInTheDocument();
    expect(within(baustein('KI-Schicht')).getByText('nicht erreichbar')).toBeInTheDocument();
  });

  it('legt im Beispiel-Feature eine Notiz an und zeigt die Rolle der Besitzerin', async () => {
    const user = userEvent.setup();
    renderApp('/');
    const beispiel = screen.getByRole('region', { name: 'Beispiel-Feature: Notizen' });
    await within(beispiel).findByText('Rückfrage zur Rechnung klären');
    await user.type(within(beispiel).getByLabelText('Neue Notiz'), 'Erste eigene Notiz');
    await user.click(within(beispiel).getByRole('button', { name: 'Speichern' }));
    const zeile = (await within(beispiel).findByText('Erste eigene Notiz')).closest('li')!;
    expect(within(zeile).getByText('partner')).toBeInTheDocument();
    expect(within(beispiel).getByLabelText('Neue Notiz')).toHaveValue('');
  });

  it('meldet im Beispiel-Feature einen leeren Titel und sendet nichts', async () => {
    const user = userEvent.setup();
    const { backend, requests } = recordingBackend();
    renderApp('/', createDemoSession(backend));
    const beispiel = screen.getByRole('region', { name: 'Beispiel-Feature: Notizen' });
    await user.click(within(beispiel).getByRole('button', { name: 'Speichern' }));
    expect(
      await within(beispiel).findByText('Bitte geben Sie einen Titel ein.'),
    ).toBeInTheDocument();
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0);
  });

  it('blendet Links auf das Repository aus, solange VITE_REPO_URL fehlt', () => {
    renderApp('/');
    expect(screen.queryByRole('link', { name: /Dokumentation/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Checkliste ansehen/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Beispiel ansehen' })).toHaveAttribute(
      'href',
      '/notizen',
    );
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Version lokal');
  });
});
