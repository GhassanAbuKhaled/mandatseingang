import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { createDemoSession } from '../src/lib/demo-session.ts';
import { recordingBackend, renderApp } from './helpers.tsx';

const MANDANT_NOTIZ = 'Ideen für den ersten Kundentermin sammeln';
const SACHBEARBEITUNG_NOTIZ = 'Rückfrage zur Rechnung klären';

function setup() {
  const { backend, requests } = recordingBackend();
  const utils = renderApp('/notizen', createDemoSession(backend));
  // Wartet, bis die Liste geladen ist (vorher steht dort „Notizen werden geladen …“).
  const tabelle = () => screen.findByRole('table', { name: 'Notizen' });
  /** Für waitFor: wirft, solange die Tabelle fehlt (waitFor versucht es dann erneut). */
  const tabelleJetzt = () => screen.getByRole('table', { name: 'Notizen' });
  return { ...utils, backend, requests, tabelle, tabelleJetzt, user: userEvent.setup() };
}

describe('Notizen-Seite (Demo-Modus)', () => {
  it('zeigt als Demo-Mandant nur eigene Notizen und keine Löschen-Knöpfe', async () => {
    const { user, tabelle, tabelleJetzt } = setup();
    await user.click(screen.getByRole('radio', { name: 'Mandant' }));
    expect(await within(await tabelle()).findByText(MANDANT_NOTIZ)).toBeInTheDocument();
    await waitFor(() =>
      expect(within(tabelleJetzt()).queryByText(SACHBEARBEITUNG_NOTIZ)).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole('button', { name: /löschen/ })).not.toBeInTheDocument();
  });

  it('zeigt nach dem Wechsel zu Demo-Partner beide Seed-Notizen mit Löschen-Knöpfen', async () => {
    const { user, tabelle } = setup();
    await user.click(screen.getByRole('radio', { name: 'Mandant' }));
    await within(await tabelle()).findByText(MANDANT_NOTIZ);
    await user.click(screen.getByRole('radio', { name: 'Partner' }));
    expect(await within(await tabelle()).findByText(SACHBEARBEITUNG_NOTIZ)).toBeInTheDocument();
    expect(within(await tabelle()).getByText(MANDANT_NOTIZ)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: `Notiz „${MANDANT_NOTIZ}“ löschen` }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: `Notiz „${SACHBEARBEITUNG_NOTIZ}“ löschen` }),
    ).toBeInTheDocument();
  });

  it('löscht als Demo-Partner eine Notiz', async () => {
    const { user, tabelle, tabelleJetzt } = setup();
    await within(await tabelle()).findByText(SACHBEARBEITUNG_NOTIZ);
    await user.click(
      screen.getByRole('button', { name: `Notiz „${SACHBEARBEITUNG_NOTIZ}“ löschen` }),
    );
    await waitFor(() =>
      expect(within(tabelleJetzt()).queryByText(SACHBEARBEITUNG_NOTIZ)).not.toBeInTheDocument(),
    );
  });

  it('meldet einen leeren Titel auf Deutsch und sendet nichts', async () => {
    const { user, requests } = setup();
    await user.type(screen.getByLabelText('Titel'), '   ');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(await screen.findByText('Bitte geben Sie einen Titel ein.')).toBeInTheDocument();
    expect(screen.getByLabelText('Titel')).toHaveAttribute('aria-invalid', 'true');
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0);
  });

  it('legt eine Notiz mit Titel und Inhalt an', async () => {
    const { user, tabelle, requests } = setup();
    await user.type(screen.getByLabelText('Titel'), 'Angebot nachfassen');
    await user.type(screen.getByLabelText('Inhalt (optional)'), 'Bis Freitag anrufen.');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(await within(await tabelle()).findByText('Angebot nachfassen')).toBeInTheDocument();
    expect(within(await tabelle()).getByText('Bis Freitag anrufen.')).toBeInTheDocument();
    expect(screen.getByLabelText('Titel')).toHaveValue('');
    const post = requests.find((r) => r.method === 'POST');
    expect(await post!.json()).toEqual({
      titel: 'Angebot nachfassen',
      inhalt: 'Bis Freitag anrufen.',
    });
  });

  it('zeigt HTML im Titel als Text an', async () => {
    const { user, tabelle, container } = setup();
    const boese = '<img src=x onerror=alert(1)>';
    await user.type(screen.getByLabelText('Titel'), boese);
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(await within(await tabelle()).findByText(boese)).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });

  it('setzt die Demo mit „Demo zurücksetzen“ auf den Seed zurück', async () => {
    const { user, tabelle, tabelleJetzt } = setup();
    await user.type(screen.getByLabelText('Titel'), 'Wird verworfen');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await within(await tabelle()).findByText('Wird verworfen');
    await user.click(screen.getByRole('button', { name: 'Demo zurücksetzen' }));
    await waitFor(() =>
      expect(within(tabelleJetzt()).queryByText('Wird verworfen')).not.toBeInTheDocument(),
    );
    expect(within(await tabelle()).getByText(MANDANT_NOTIZ)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Demo zurückgesetzt.');
  });
});
