import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { createApiClient } from '../src/lib/api.ts';
import { createDemoSession } from '../src/lib/demo-session.ts';
import { mandant, partner, recordingBackend, renderApp } from './helpers.tsx';

describe('Rahmen der App (Demo-Modus)', () => {
  it('öffnet als Paula Partnerin im Eingang mit Produktkopf und Demo-Hinweis', async () => {
    renderApp('/');
    expect(screen.getByRole('heading', { name: 'Eingang', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Musterkanzlei · Prototyp')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Partnerin' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByText('Paula Partnerin')).toBeInTheDocument();
    expect(screen.getByText(/alle Daten bleiben in Ihrem Browser\./)).toBeInTheDocument();
    expect(
      await screen.findByText('Vorabinformation erhalten – Zuschlag an Mitbewerber'),
    ).toBeInTheDocument();
  });

  it('Rollenwechsel zeigt die drei Demo-Rollen mit ihren Namen', () => {
    renderApp('/');
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual([
      'Mandantin',
      'Sachbearbeitung',
      'Partnerin',
    ]);
  });

  it('meldet einen Ladefehler des Eingangs auf Deutsch', async () => {
    const { backend } = recordingBackend();
    const store = createDemoSession({
      ...backend,
      fetch: (req) =>
        new URL(req.url).pathname === '/api/anfragen'
          ? Promise.reject(new TypeError('Failed to fetch'))
          : backend.fetch(req),
    });
    renderApp('/', store);
    expect(
      await screen.findByText(
        'Die Anfragen konnten nicht geladen werden. Bitte laden Sie die Seite neu.',
      ),
    ).toBeInTheDocument();
  });

  it('Fußzeile: fiktive Daten, Version; ohne VITE_REPO_URL keine Repository-Links', () => {
    renderApp('/');
    const fuss = screen.getByRole('contentinfo');
    expect(fuss).toHaveTextContent(
      'Alle Personen, Firmen und Fälle sind fiktiv · keine Rechtsberatung',
    );
    expect(fuss).toHaveTextContent('Version lokal');
    expect(screen.queryByRole('link', { name: /Commit/ })).not.toBeInTheDocument();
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
    expect(await screen.findByText('Neue Frage')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Demo zurücksetzen' }));
    expect(await screen.findByText('Demo zurückgesetzt.')).toBeInTheDocument();
    expect((await als(partner).GET('/anfragen')).data?.eintraege).toHaveLength(7);
    // Der Eingang zeigt danach wieder die sieben Beispiele.
    expect(await screen.findByText(/^7 Anfragen/)).toBeInTheDocument();
  });
});
