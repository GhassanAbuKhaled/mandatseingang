import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  idVon,
  mandant,
  partner,
  recordingBackend,
  renderApp,
  sachbearbeitung,
  sitzungAls,
} from './helpers.tsx';

const nav = () => screen.getByRole('navigation', { name: 'Hauptnavigation' });
const EXPORT = 'Trainingsdaten exportieren (JSONL)';

describe('Navigation und Rechte je Rolle', () => {
  it('Paula (Partnerin): Kanzlei-Navigation, Eingang aktiv, Export sichtbar', async () => {
    renderApp('/');
    expect(
      within(nav())
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Eingang', 'Wissensbasis', 'Messung der Suche', 'Über diese Demo']);
    expect(within(nav()).getByRole('link', { name: 'Eingang' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByText('Musterkanzlei · Prototyp')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: EXPORT })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Enthält die Anfragetexte im Wortlaut – im Betrieb vorher pseudonymisieren.',
      ),
    ).toBeInTheDocument();
  });

  it('Sven (Sachbearbeitung): kein Export, stattdessen der Hinweis', async () => {
    const { backend } = recordingBackend();
    renderApp('/', sitzungAls(backend, sachbearbeitung));
    expect(await screen.findByRole('heading', { level: 1, name: 'Eingang' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: EXPORT })).not.toBeInTheDocument();
    expect(screen.getByText('Export der Trainingsdaten: nur Partnerin')).toBeInTheDocument();
  });

  it('Mara (Mandantin): nur „Meine Anfragen“, kein Eingang; / führt zu /mandant', async () => {
    const { backend } = recordingBackend();
    const { router } = renderApp('/', sitzungAls(backend, mandant));
    await waitFor(() => expect(router.state.location.pathname).toBe('/mandant'));
    expect(
      within(nav())
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Meine Anfragen']);
    expect(screen.queryByRole('link', { name: 'Eingang' })).not.toBeInTheDocument();
    expect(screen.getByText('Musterkanzlei · Mandantenportal')).toBeInTheDocument();
  });

  it.each(['/wissen', '/messung'])('Mara kommt nicht auf %s (Kanzlei-Seite)', async (pfad) => {
    const { backend } = recordingBackend();
    const { router } = renderApp(pfad, sitzungAls(backend, mandant));
    await waitFor(() => expect(router.state.location.pathname).toBe('/mandant'));
  });

  it('Paula kommt nicht auf /mandant (Formular nur für Mandant:innen)', async () => {
    const { router } = renderApp('/mandant');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('Rollenwechsel auf dem Detail zur Mandantin führt zu /mandant', async () => {
    const { backend } = recordingBackend();
    const id = await idVon(backend, 'Datenpanne im Kundenportal');
    const { router } = renderApp(`/anfrage/${id}`, sitzungAls(backend, partner));
    expect(await screen.findByRole('region', { name: 'Entscheidung' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Mandantin' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/mandant'));
    expect(screen.getByRole('radio', { name: 'Mandantin' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('Demo-Hinweis je Rolle: Kanzlei mit Stand und Suche, Mandantin mit Datenhinweis', async () => {
    const { backend } = recordingBackend();
    const { unmount } = renderApp('/', sitzungAls(backend, partner));
    expect(
      screen.getByText(/alle Daten bleiben in Ihrem Browser\. Stand: 20\.12\.2026/),
    ).toHaveTextContent(
      'Demo-Modus – alle Daten bleiben in Ihrem Browser. Stand: 20.12.2026 · Suche: Stichwortsuche (BM25) im Browser.',
    );
    unmount();
    renderApp('/mandant', sitzungAls(backend, mandant));
    expect(screen.getByText(/Bitte keine echten Daten eingeben\./)).toHaveTextContent(
      'Demo-Modus – alle Daten bleiben in Ihrem Browser. Bitte keine echten Daten eingeben.',
    );
  });
});
