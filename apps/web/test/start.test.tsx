import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { createApiClient } from '../src/lib/api.ts';
import { createDemoSession } from '../src/lib/demo-session.ts';
import { mandant, partner, recordingBackend, renderApp } from './helpers.tsx';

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

  it('„Demo zurücksetzen“ legt die Beispiele neu an und meldet es danach', async () => {
    const { backend } = recordingBackend();
    const als = (user: { id: string }) =>
      createApiClient({ fetch: backend.fetch, getToken: () => `demo:${user.id}` });
    await als(mandant).POST('/anfragen', {
      body: { betreff: 'Neue Frage', text: 'Eine neue Frage zu unserem Liefervertrag.' },
    });
    expect((await als(partner).GET('/anfragen')).data?.eintraege).toHaveLength(8);

    renderApp('/', createDemoSession(backend));
    await userEvent.click(screen.getByRole('button', { name: 'Demo zurücksetzen' }));
    expect(await screen.findByText('Demo zurückgesetzt.')).toBeInTheDocument();
    expect((await als(partner).GET('/anfragen')).data?.eintraege).toHaveLength(7);
  });
});
