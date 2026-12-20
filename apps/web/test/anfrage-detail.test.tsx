import type { components } from '@plattform/contract';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { herkunftLabel } from '../src/lib/labels.ts';
import {
  idVon,
  mandant,
  partner,
  patchBackend,
  recordingBackend,
  renderApp,
  route,
  sachbearbeitung,
  sitzungAls,
} from './helpers.tsx';

type Triage = components['schemas']['Triage'];
type AnfrageDetail = components['schemas']['AnfrageDetail'];

const BETREFF = 'Vorabinformation erhalten – Zuschlag an Mitbewerber';
const ZITAT = 'Am 14.12.2026 haben wir per E-Mail die Information erhalten';

/** Aufgezeichnete Antwort wie in Bildschirm 2 (auf den echten Treffern der Suche). */
const aufgezeichnet = (t: Triage): Triage => ({
  ...t,
  herkunft: 'aufgezeichnet',
  modell: 'claude-sonnet-5-5',
  aufgezeichnetAm: '2026-12-20T09:30:00.000Z',
  fristen: [
    {
      beschreibung:
        'Ende der Wartefrist: Vertragsschluss frühestens 10 Kalendertage nach Absendung',
      kurz: 'Wartefrist',
      datum: '2026-12-24',
      zitat: ZITAT,
      quelleId: 'gwb-134',
    },
  ],
  quellen: ['gwb-134', 'lf-vergabe-wartefrist'],
  pruefungen: {
    formatGueltig: true,
    zitate: { woertlich: 1, gesamt: 1 },
    quellen: { ausSuche: 2, gesamt: 2 },
  },
});

/** Ungültige Triage: zweimal durch die Prüfung gefallen. */
const ungueltig = (t: Triage): Triage => {
  const { rechtsgebiet, dringlichkeit, dringlichkeitGrund, zusammenfassung, ...rest } = t;
  void [rechtsgebiet, dringlichkeit, dringlichkeitGrund, zusammenfassung];
  return {
    ...rest,
    gueltig: false,
    fehler: [
      'Zitat nicht im Anfragetext gefunden: "Frist läuft am Montag ab"',
      'Quelle nicht unter den gefundenen Passagen: gwb-999',
    ],
    fristen: [],
    offeneFragen: [],
    quellen: [],
    versuche: 2,
    pruefungen: {
      formatGueltig: true,
      zitate: { woertlich: 0, gesamt: 1 },
      quellen: { ausSuche: 1, gesamt: 2 },
    },
  };
};

/** Ersetzt die Triage der Anfrage `id` in Detail-Antworten (GET und Öffnen), solange `aktiv()`. */
function mitTriage(id: string, umbau: (t: Triage) => Triage, aktiv: () => boolean = () => true) {
  const { backend, requests } = recordingBackend();
  const gepatcht = patchBackend(backend, (_req, json) => {
    const d = json as AnfrageDetail;
    if (!aktiv() || d?.id !== id || !d.triage) return undefined;
    return { ...d, triage: umbau(d.triage) };
  });
  return { backend: gepatcht, requests, roh: backend };
}

describe('Anfrage-Detail (Kanzlei)', () => {
  it('Sven sieht Anfragetext mit Markierung, KI-Vorschlag mit Herkunft, Prüfungen und Quellen', async () => {
    const id = await idVon(recordingBackend().backend, BETREFF);
    const { backend } = mitTriage(id, aufgezeichnet);
    renderApp(`/anfrage/${id}`, sitzungAls(backend, sachbearbeitung));

    expect(await screen.findByRole('heading', { level: 1, name: BETREFF })).toBeInTheDocument();
    expect(screen.getByText('A-2026-0142')).toBeInTheDocument();
    expect(screen.getByText('Musterwerke GmbH · Mara Mandantin')).toBeInTheDocument();

    const anfrage = screen.getByRole('region', { name: 'Anfrage der Mandantin' });
    expect(anfrage.querySelector('mark')).toHaveTextContent(ZITAT);
    expect(
      within(anfrage).getByText('Markiert: Stellen, die der KI-Vorschlag wörtlich zitiert.'),
    ).toBeInTheDocument();

    const ki = screen.getByRole('region', { name: 'KI-Vorschlag' });
    expect(
      within(ki).getByText('Aufgezeichnete KI-Antwort · Claude · 20.12.2026'),
    ).toBeInTheDocument();
    expect(
      within(ki).getByText('Nur ein Vorschlag – die Kanzlei entscheidet.'),
    ).toBeInTheDocument();
    expect(within(ki).getByText('Antwortformat gültig')).toBeInTheDocument();
    expect(within(ki).getByText('1 von 1 Zitat wörtlich im Text')).toBeInTheDocument();
    expect(within(ki).getByText('2 von 2 Quellen aus der Suche')).toBeInTheDocument();
    expect(within(ki).getByText('Vergaberecht')).toBeInTheDocument();
    expect(within(ki).getByText(`Zitat: „${ZITAT}“`)).toBeInTheDocument();
    // gwb-134 ist der 5. Treffer der Suche → Q5; der Titel des Gesetzes ohne Überschrift.
    expect(within(ki).getByText('Quelle Q5 · § 134 GWB')).toBeInTheDocument();

    const quellen = screen.getByRole('region', { name: 'Gefundene Quellen' });
    expect(within(quellen).getAllByText('Verwendet')).toHaveLength(2);
    expect(within(quellen).getAllByText('Nicht verwendet')).toHaveLength(3);
    expect(within(quellen).getByText('5 Treffer in der Wissensbasis · 2 im Vorschlag verwendet'));
    expect(within(quellen).getByRole('link', { name: /gesetze-im-internet\.de/ })).toHaveAttribute(
      'href',
      'https://www.gesetze-im-internet.de/gwb/__134.html',
    );
    expect(
      within(quellen).getAllByText(/Warum gefunden: Begriffe „.+ · Stichwort Rang \d/),
    ).toHaveLength(5);
    expect(within(quellen).queryByText(/Vektor Rang/)).not.toBeInTheDocument();

    const verlauf = screen.getByRole('region', { name: 'Verlauf' });
    expect(within(verlauf).getByText('Anfrage eingegangen · Mara Mandantin')).toBeInTheDocument();
    expect(await within(verlauf).findByText('Geöffnet · Sven Sachbearbeiter')).toBeInTheDocument();
  });

  it('Herkunft: Testmodus, Live-KI und Aufzeichnung ohne Datum', () => {
    const basis = { herkunft: 'regelbasiert', modell: 'regelbasiert' } as Triage;
    expect(herkunftLabel(basis)).toBe('Testmodus (regelbasiert)');
    expect(herkunftLabel({ ...basis, herkunft: 'live', modell: 'mistral-small' })).toBe(
      'Live-KI · mistral-small',
    );
    expect(herkunftLabel({ ...basis, herkunft: 'aufgezeichnet', modell: 'claude-x' })).toBe(
      'Aufgezeichnete KI-Antwort · Claude',
    );
  });

  it('ungültige Triage: Fehlerliste und „Erneut versuchen“ erstellt einen neuen Vorschlag', async () => {
    const id = await idVon(recordingBackend().backend, BETREFF);
    let patchAktiv = true;
    const { backend, requests } = mitTriage(id, ungueltig, () => patchAktiv);
    renderApp(`/anfrage/${id}`, sitzungAls(backend, partner));

    const ki = await screen.findByRole('region', { name: 'KI-Vorschlag' });
    expect(
      within(ki).getByRole('heading', { name: 'KI-Vorschlag nicht verwendbar' }),
    ).toBeInTheDocument();
    const fehler = within(within(ki).getByRole('list', { name: 'Fehler der Prüfung' }))
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    expect(fehler).toEqual([
      'Zitat nicht im Anfragetext gefunden: "Frist läuft am Montag ab"',
      'Quelle nicht unter den gefundenen Passagen: gwb-999',
    ]);
    expect(within(ki).getByText('0 von 1 Zitat wörtlich im Text')).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Anfrage der Mandantin' }).querySelector('mark'),
    ).toBeNull();

    patchAktiv = false;
    await userEvent.click(within(ki).getByRole('button', { name: 'Erneut versuchen' }));
    await waitFor(() =>
      expect(screen.queryByText('KI-Vorschlag nicht verwendbar')).not.toBeInTheDocument(),
    );
    expect(requests.filter((r) => route(r) === `POST /api/anfragen/${id}/triage`)).toHaveLength(1);
    expect(await screen.findByText('Antwortformat gültig')).toBeInTheDocument();
  });

  it('öffnet die Anfrage beim Laden genau einmal (auch im StrictMode)', async () => {
    const { backend, requests } = recordingBackend();
    const id = await idVon(backend, BETREFF);
    renderApp(`/anfrage/${id}`, sitzungAls(backend, partner), { strict: true });
    expect(await screen.findByRole('heading', { level: 1, name: BETREFF })).toBeInTheDocument();
    // Nach dem Öffnen steht die Anfrage „In Prüfung“.
    expect(await screen.findByText('In Prüfung')).toBeInTheDocument();
    expect(requests.filter((r) => route(r) === `POST /api/anfragen/${id}/oeffnen`)).toHaveLength(1);
  });

  it('Mara (Mandantin) kommt nicht auf die Seite: weiter zu /mandant, nichts wird geöffnet', async () => {
    const { backend, requests } = recordingBackend();
    const id = await idVon(backend, BETREFF);
    const { router } = renderApp(`/anfrage/${id}`, sitzungAls(backend, mandant));
    await waitFor(() => expect(router.state.location.pathname).toBe('/mandant'));
    expect(await screen.findByRole('heading', { level: 1, name: /Guten Tag/ })).toBeInTheDocument();
    expect(requests.some((r) => route(r).endsWith('/oeffnen'))).toBe(false);
    expect(screen.queryByRole('region', { name: 'KI-Vorschlag' })).not.toBeInTheDocument();
  });

  it('unbekannte Anfrage: deutsche Meldung und Weg zurück', async () => {
    renderApp('/anfrage/a0000000-0000-4000-8000-0000000000ff');
    expect(await screen.findByText('Diese Anfrage gibt es nicht.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← Zurück zum Eingang' })).toBeInTheDocument();
  });
});
