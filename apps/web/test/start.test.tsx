import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createDemoSession } from '../src/lib/demo-session.ts';
import { recordingBackend, renderApp } from './helpers.tsx';

describe('Platzhalter-Startseite (Demo-Modus)', () => {
  it('öffnet als Paula Partnerin mit Titel, Produktkopf und Demo-Hinweis', async () => {
    renderApp('/');
    expect(
      screen.getByRole('heading', { name: 'Mandatseingang – im Aufbau', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Musterkanzlei · Prototyp')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Partner' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Paula Partnerin')).toBeInTheDocument();
    expect(screen.getByText(/alle Daten bleiben in Ihrem Browser\./)).toHaveTextContent(
      'Demo-Modus – alle Daten bleiben in Ihrem Browser.',
    );
    expect(await screen.findByText('API läuft')).toBeInTheDocument();
  });

  it('hat noch keine Navigation', () => {
    renderApp('/');
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('meldet „API nicht erreichbar“, wenn /api/health nicht antwortet', async () => {
    const { backend } = recordingBackend();
    const store = createDemoSession({
      ...backend,
      fetch: (req) =>
        new URL(req.url).pathname === '/api/health'
          ? Promise.reject(new TypeError('Failed to fetch'))
          : backend.fetch(req),
    });
    renderApp('/', store);
    expect(await screen.findByText('API nicht erreichbar')).toBeInTheDocument();
  });

  it('blendet Links auf das Repository aus, solange VITE_REPO_URL fehlt', () => {
    renderApp('/');
    expect(screen.queryByRole('link', { name: /Dokumentation/ })).not.toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Version lokal');
  });
});
