import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  apiAls,
  idVon,
  partner,
  recordingBackend,
  renderApp,
  route,
  sachbearbeitung,
  sitzungAls,
} from './helpers.tsx';

const BETREFF = 'Vorabinformation erhalten – Zuschlag an Mitbewerber';

async function oeffneAls(user: { id: string }) {
  const { backend, requests } = recordingBackend();
  const id = await idVon(backend, BETREFF);
  const ansicht = renderApp(`/anfrage/${id}`, sitzungAls(backend, user));
  const panel = await screen.findByRole('region', { name: 'Entscheidung' });
  // Erst nach dem Öffnen entscheiden (Status „In Prüfung“).
  await screen.findByText('In Prüfung');
  const entscheidungen = () =>
    requests.filter((r) => route(r) === `POST /api/anfragen/${id}/entscheidungen`);
  return { backend, id, panel, entscheidungen, ...ansicht };
}

describe('Entscheidung', () => {
  it('Ablehnen ohne Begründung: genaue Regel als Meldung, nichts wird gesendet', async () => {
    const { panel, entscheidungen } = await oeffneAls(partner);
    await userEvent.click(within(panel).getByRole('button', { name: 'Ablehnen' }));
    const begruendung = within(panel).getByRole('textbox', { name: 'Begründung (Pflicht)' });
    await userEvent.type(begruendung, '   ');
    await userEvent.click(within(panel).getByRole('button', { name: 'Ablehnen' }));
    expect(
      within(panel).getByText('Für „ablehnen“ ist eine Begründung nötig.'),
    ).toBeInTheDocument();
    expect(begruendung).toHaveAttribute('aria-invalid', 'true');
    expect(begruendung).toHaveFocus();
    expect(entscheidungen()).toHaveLength(0);
  });

  it('Ablehnen mit Begründung speichert die Entscheidung und zeigt sie', async () => {
    const { panel, entscheidungen } = await oeffneAls(partner);
    await userEvent.click(within(panel).getByRole('button', { name: 'Ablehnen' }));
    await userEvent.type(
      within(panel).getByRole('textbox', { name: 'Begründung (Pflicht)' }),
      'Kein Mandat in diesem Bereich',
    );
    await userEvent.click(within(panel).getByRole('button', { name: 'Ablehnen' }));
    expect(await within(panel).findByText('Abgelehnt')).toBeInTheDocument();
    expect(within(panel).getByText(/Kein Mandat in diesem Bereich/)).toBeInTheDocument();
    expect(entscheidungen()).toHaveLength(1);
    expect(await entscheidungen()[0]!.json()).toEqual({
      aktion: 'ablehnen',
      begruendung: 'Kein Mandat in diesem Bereich',
    });
  });

  it('Sven (Sachbearbeitung) hat kein „Weiterleiten“, Paula schon', async () => {
    const sven = await oeffneAls(sachbearbeitung);
    expect(within(sven.panel).getByRole('button', { name: 'Annehmen' })).toBeInTheDocument();
    expect(within(sven.panel).getByRole('button', { name: 'Korrigieren' })).toBeInTheDocument();
    expect(within(sven.panel).getByRole('button', { name: 'Ablehnen' })).toBeInTheDocument();
    expect(
      within(sven.panel).queryByRole('button', { name: 'Weiterleiten' }),
    ).not.toBeInTheDocument();
    sven.unmount();

    const paula = await oeffneAls(partner);
    expect(within(paula.panel).getByRole('button', { name: 'Weiterleiten' })).toBeInTheDocument();
  });

  it('Weiterleiten an Sven (Paula)', async () => {
    const { panel, entscheidungen } = await oeffneAls(partner);
    await userEvent.click(within(panel).getByRole('button', { name: 'Weiterleiten' }));
    const an = within(panel).getByRole('combobox', { name: 'Weiterleiten an' });
    await within(an).findByRole('option', { name: 'Sven Sachbearbeiter' });
    await userEvent.selectOptions(an, 'Sven Sachbearbeiter');
    await userEvent.click(within(panel).getByRole('button', { name: 'Weiterleiten' }));
    expect(
      await within(panel).findByText('Weitergeleitet an Sven Sachbearbeiter'),
    ).toBeInTheDocument();
    expect(await entscheidungen()[0]!.json()).toEqual({
      aktion: 'weiterleiten',
      an: sachbearbeitung.id,
    });
  });

  it('Korrigieren sendet die gewählten Werte', async () => {
    const { panel, entscheidungen } = await oeffneAls(sachbearbeitung);
    await userEvent.click(within(panel).getByRole('button', { name: 'Korrigieren' }));
    await userEvent.selectOptions(
      within(panel).getByRole('combobox', { name: 'Rechtsgebiet' }),
      'Energierecht',
    );
    await userEvent.selectOptions(
      within(panel).getByRole('combobox', { name: 'Dringlichkeit' }),
      'Hoch',
    );
    await userEvent.click(within(panel).getByRole('button', { name: 'Korrigiert annehmen' }));
    expect(await within(panel).findByText('Korrigiert und angenommen')).toBeInTheDocument();
    expect(await entscheidungen()[0]!.json()).toEqual({
      aktion: 'korrigieren',
      rechtsgebiet: 'energierecht',
      dringlichkeit: 'hoch',
    });
  });

  it('409: zeigt „Diese Anfrage ist bereits entschieden.“ und lädt den neuen Stand', async () => {
    const { backend, id, panel } = await oeffneAls(partner);
    // Sven entscheidet in der Zwischenzeit.
    const { response } = await apiAls(backend, sachbearbeitung).POST(
      '/anfragen/{id}/entscheidungen',
      { params: { path: { id } }, body: { aktion: 'annehmen' } },
    );
    expect(response.status).toBe(201);

    await userEvent.click(within(panel).getByRole('button', { name: 'Annehmen' }));
    expect(
      await within(panel).findByText('Diese Anfrage ist bereits entschieden.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(within(panel).queryByRole('button', { name: 'Annehmen' })).not.toBeInTheDocument(),
    );
    expect(within(panel).getByText('Angenommen')).toBeInTheDocument();
    expect(within(panel).getByText(/Sven Sachbearbeiter/)).toBeInTheDocument();
  });

  it('zeigt den Hinweis zum Speichern der Entscheidung', async () => {
    const { panel } = await oeffneAls(partner);
    expect(
      within(panel).getByText(
        'Jede Entscheidung wird mit Person, Zeit sowie Vorher und Nachher gespeichert und fließt in den Trainingsdaten-Export ein.',
      ),
    ).toBeInTheDocument();
  });
});
