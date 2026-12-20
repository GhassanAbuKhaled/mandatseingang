import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  apiAls,
  idVon,
  mitTriage,
  partner,
  recordingBackend,
  renderApp,
  route,
  sachbearbeitung,
  sitzungAls,
  ungueltigeTriage,
} from './helpers.tsx';

const BETREFF = 'Vorabinformation erhalten – Zuschlag an Mitbewerber';

/** Öffnet die Beispielanfrage als `user`; mit `ohneKi` ist ihr KI-Vorschlag nicht verwendbar. */
async function oeffneAls(user: { id: string }, { ohneKi = false } = {}) {
  const id = await idVon(recordingBackend().backend, BETREFF);
  const { backend, requests } = ohneKi ? mitTriage(id, ungueltigeTriage) : recordingBackend();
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
    // Kein Häkchen für eine Ablehnung (das stünde für „erledigt, angenommen“).
    expect(panel.querySelector('svg.lucide-check')).toBeNull();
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

  it('Korrigieren zeigt den KI-Vorschlag und sendet erst nach einer Änderung', async () => {
    const { panel, entscheidungen } = await oeffneAls(sachbearbeitung);
    await userEvent.click(within(panel).getByRole('button', { name: 'Korrigieren' }));
    // Vorbelegt mit dem KI-Vorschlag (Vergaberecht, hoch).
    const rechtsgebiet = within(panel).getByRole('combobox', { name: 'Rechtsgebiet' });
    expect(rechtsgebiet).toHaveValue('vergaberecht');
    expect(within(panel).getByRole('combobox', { name: 'Dringlichkeit' })).toHaveValue('hoch');
    const senden = within(panel).getByRole('button', { name: 'Korrigiert annehmen' });
    expect(senden).toBeDisabled();
    expect(
      within(panel).getByText(
        'Ändern Sie mindestens einen Wert. Passt der Vorschlag, nehmen Sie ihn an.',
      ),
    ).toBeInTheDocument();

    await userEvent.selectOptions(rechtsgebiet, 'Energierecht');
    expect(senden).toBeEnabled();
    await userEvent.click(senden);
    expect(await within(panel).findByText('Korrigiert und angenommen')).toBeInTheDocument();
    expect(await entscheidungen()[0]!.json()).toEqual({
      aktion: 'korrigieren',
      rechtsgebiet: 'energierecht',
      dringlichkeit: 'hoch',
    });
  });

  it('ohne verwendbaren KI-Vorschlag: Annehmen gesperrt, Korrigieren erst mit beiden Werten', async () => {
    const { panel, entscheidungen } = await oeffneAls(sachbearbeitung, { ohneKi: true });
    const annehmen = within(panel).getByRole('button', { name: 'Annehmen' });
    expect(annehmen).toBeDisabled();
    expect(annehmen).toHaveAccessibleDescription(
      'Ohne verwendbaren KI-Vorschlag gibt es nichts anzunehmen. Ordnen Sie die Anfrage über „Korrigieren“ selbst ein.',
    );

    await userEvent.click(within(panel).getByRole('button', { name: 'Korrigieren' }));
    const rechtsgebiet = within(panel).getByRole('combobox', { name: 'Rechtsgebiet' });
    const dringlichkeit = within(panel).getByRole('combobox', { name: 'Dringlichkeit' });
    const senden = within(panel).getByRole('button', { name: 'Korrigiert annehmen' });
    const grund = 'Wählen Sie Rechtsgebiet und Dringlichkeit aus.';
    expect(rechtsgebiet).toHaveValue('');
    expect(dringlichkeit).toHaveValue('');
    expect(senden).toBeDisabled();
    expect(senden).toHaveAccessibleDescription(grund);

    // Solange ein Feld „Bitte wählen“ zeigt, geht nichts raus.
    await userEvent.selectOptions(rechtsgebiet, 'Arbeitsrecht');
    expect(senden).toBeDisabled();
    expect(senden).toHaveAccessibleDescription(grund);
    expect(entscheidungen()).toHaveLength(0);

    await userEvent.selectOptions(dringlichkeit, 'Niedrig');
    expect(senden).toBeEnabled();
    await userEvent.click(senden);
    expect(await within(panel).findByText('Korrigiert und angenommen')).toBeInTheDocument();
    expect(await entscheidungen()[0]!.json()).toEqual({
      aktion: 'korrigieren',
      rechtsgebiet: 'arbeitsrecht',
      dringlichkeit: 'niedrig',
    });
  });

  it('Korrigieren sendet immer beide Werte genau so, wie sie angezeigt werden', async () => {
    const { panel, entscheidungen } = await oeffneAls(sachbearbeitung);
    await userEvent.click(within(panel).getByRole('button', { name: 'Korrigieren' }));
    const rechtsgebiet = within(panel).getByRole('combobox', { name: 'Rechtsgebiet' });
    const dringlichkeit = within(panel).getByRole('combobox', { name: 'Dringlichkeit' });
    // Nur die Dringlichkeit ändern; das Rechtsgebiet bleibt beim angezeigten KI-Wert.
    await userEvent.selectOptions(dringlichkeit, 'Mittel');
    const angezeigt = {
      rechtsgebiet: (rechtsgebiet as HTMLSelectElement).value,
      dringlichkeit: (dringlichkeit as HTMLSelectElement).value,
    };
    await userEvent.click(within(panel).getByRole('button', { name: 'Korrigiert annehmen' }));
    expect(await within(panel).findByText('Korrigiert und angenommen')).toBeInTheDocument();
    const body = (await entscheidungen()[0]!.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['aktion', 'dringlichkeit', 'rechtsgebiet']);
    expect(body).toEqual({ aktion: 'korrigieren', ...angezeigt });
    expect(angezeigt).toEqual({ rechtsgebiet: 'vergaberecht', dringlichkeit: 'mittel' });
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

  it('„geht in den Trainingsdaten-Export ein“ nur bei Annehmen und Korrigieren, nicht bei Weiterleiten oder Ablehnen', async () => {
    const EXPORT_HINWEIS = /geht in den Trainingsdaten-Export ein/;
    const angenommen = await oeffneAls(sachbearbeitung);
    await userEvent.click(within(angenommen.panel).getByRole('button', { name: 'Annehmen' }));
    expect(await within(angenommen.panel).findByText(EXPORT_HINWEIS)).toBeInTheDocument();
    angenommen.unmount();

    const korrigiert = await oeffneAls(sachbearbeitung);
    await userEvent.click(within(korrigiert.panel).getByRole('button', { name: 'Korrigieren' }));
    await userEvent.selectOptions(
      within(korrigiert.panel).getByRole('combobox', { name: 'Rechtsgebiet' }),
      'Energierecht',
    );
    await userEvent.click(
      within(korrigiert.panel).getByRole('button', { name: 'Korrigiert annehmen' }),
    );
    expect(await within(korrigiert.panel).findByText(EXPORT_HINWEIS)).toBeInTheDocument();
    korrigiert.unmount();

    const weitergeleitet = await oeffneAls(partner);
    const { panel } = weitergeleitet;
    await userEvent.click(within(panel).getByRole('button', { name: 'Weiterleiten' }));
    const an = within(panel).getByRole('combobox', { name: 'Weiterleiten an' });
    await within(an).findByRole('option', { name: 'Sven Sachbearbeiter' });
    await userEvent.selectOptions(an, 'Sven Sachbearbeiter');
    await userEvent.click(within(panel).getByRole('button', { name: 'Weiterleiten' }));
    await within(panel).findByText('Weitergeleitet an Sven Sachbearbeiter');
    expect(within(panel).queryByText(EXPORT_HINWEIS)).not.toBeInTheDocument();
    weitergeleitet.unmount();

    const abgelehnt = await oeffneAls(sachbearbeitung);
    await userEvent.click(within(abgelehnt.panel).getByRole('button', { name: 'Ablehnen' }));
    await userEvent.type(
      within(abgelehnt.panel).getByRole('textbox', { name: 'Begründung (Pflicht)' }),
      'Kein Mandat',
    );
    await userEvent.click(within(abgelehnt.panel).getByRole('button', { name: 'Ablehnen' }));
    await within(abgelehnt.panel).findByText('Abgelehnt');
    expect(within(abgelehnt.panel).queryByText(EXPORT_HINWEIS)).not.toBeInTheDocument();
  });

  it('zeigt den Hinweis zum Speichern der Entscheidung', async () => {
    const { panel } = await oeffneAls(partner);
    expect(
      within(panel).getByText(
        'Jede Entscheidung wird mit Person, Zeit sowie Vorher und Nachher gespeichert; angenommene und korrigierte gehen in den Trainingsdaten-Export ein.',
      ),
    ).toBeInTheDocument();
  });
});
