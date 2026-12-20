import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mandant, recordingBackend, renderApp, route, sitzungAls } from './helpers.tsx';

function oeffne() {
  const { backend, requests } = recordingBackend();
  renderApp('/mandant', sitzungAls(backend, mandant));
  return { requests };
}

describe('Mandantenportal (/mandant)', () => {
  it('begrüßt mit dem Namen und belegt das Unternehmen aus /me vor', async () => {
    oeffne();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Guten Tag, Mara Mandantin' }),
    ).toBeInTheDocument();
    expect(await screen.findByDisplayValue('Musterwerke GmbH')).toBe(
      screen.getByRole('textbox', { name: 'Unternehmen (optional)' }),
    );
    expect(
      await screen.findByText(
        'Musterwerke GmbH · Schildern Sie Ihr Anliegen. Wir melden uns nach der Prüfung.',
      ),
    ).toBeInTheDocument();
  });

  it('sagt, warum „Anfrage senden“ gesperrt ist, wenn der Betreff zu kurz ist', async () => {
    oeffne();
    const senden = screen.getByRole('button', { name: 'Anfrage senden' });
    await userEvent.type(screen.getByRole('textbox', { name: 'Betreff' }), 'ab');
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Ihr Anliegen' }),
      'Unser Lieferant hat den Vertrag gekündigt.',
    );
    expect(senden).toBeDisabled();
    const grund = 'Zum Senden fehlt noch: ein Betreff mit mindestens 3 Zeichen.';
    expect(screen.getByText(grund)).toBeInTheDocument();
    expect(senden).toHaveAccessibleDescription(grund);

    await userEvent.type(screen.getByRole('textbox', { name: 'Betreff' }), 'c');
    expect(senden).toBeEnabled();
    expect(screen.queryByText(/Zum Senden fehlt noch/)).not.toBeInTheDocument();
  });

  it('Zähler; mit 19 Zeichen bleibt „Anfrage senden“ gesperrt, ab 20 nicht mehr', async () => {
    const { requests } = oeffne();
    const senden = screen.getByRole('button', { name: 'Anfrage senden' });
    const anliegen = screen.getByRole('textbox', { name: 'Ihr Anliegen' });
    expect(screen.getByText('0 / 10.000 Zeichen')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Betreff' }), 'Liefervertrag');
    await userEvent.type(anliegen, 'a'.repeat(19));
    expect(screen.getByText('19 / 10.000 Zeichen')).toBeInTheDocument();
    expect(senden).toBeDisabled();
    await userEvent.click(senden);
    expect(requests.some((r) => route(r) === 'POST /api/anfragen')).toBe(false);
    await userEvent.type(anliegen, 'b');
    expect(screen.getByText('20 / 10.000 Zeichen')).toBeInTheDocument();
    expect(senden).toBeEnabled();
  });

  it('nach dem Senden: Dank und die neue Anfrage unter „Meine Anfragen“ mit Status Neu', async () => {
    const { requests } = oeffne();
    await screen.findByDisplayValue('Musterwerke GmbH');
    const meine = screen.getByRole('region', { name: 'Meine Anfragen' });
    expect(
      await within(meine).findByText('Vorabinformation erhalten – Zuschlag an Mitbewerber'),
    ).toBeInTheDocument();

    await userEvent.type(
      screen.getByRole('textbox', { name: 'Betreff' }),
      'Kündigung eines Liefervertrags',
    );
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Ihr Anliegen' }),
      'Unser Lieferant hat den Rahmenvertrag gestern fristlos gekündigt.',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Anfrage senden' }));

    expect(
      await screen.findByText('Vielen Dank. Ihre Anfrage ist eingegangen und wird geprüft.'),
    ).toBeInTheDocument();
    const neu = await within(meine).findByText('Kündigung eines Liefervertrags');
    const karte = neu.closest('li')!;
    expect(within(karte).getByText('Neu')).toBeInTheDocument();
    expect(
      within(karte).getByText(/^Gesendet am \d{2}\.\d{2}\.\d{4}, \d{2}:\d{2}$/),
    ).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Betreff' })).toHaveValue('');
    const post = requests.find((r) => route(r) === 'POST /api/anfragen');
    expect(await post!.json()).toEqual({
      betreff: 'Kündigung eines Liefervertrags',
      text: 'Unser Lieferant hat den Rahmenvertrag gestern fristlos gekündigt.',
      unternehmen: 'Musterwerke GmbH',
    });
  });

  it('zeigt nur Status, keine KI-Einschätzung, und sagt das', async () => {
    oeffne();
    const meine = screen.getByRole('region', { name: 'Meine Anfragen' });
    await within(meine).findByText('Vorabinformation erhalten – Zuschlag an Mitbewerber');
    expect(
      within(meine).getByText(
        'Sie sehen nur den Status Ihrer eigenen Anfragen. Die KI-Einschätzung ist nur für die Kanzlei sichtbar.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Vergaberecht|Dringlichkeit/)).not.toBeInTheDocument();
  });
});
