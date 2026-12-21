import type { components } from '@plattform/contract';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { naechsteFrist, zaehleEingang } from '../src/lib/eingang.ts';
import { createDemoSession } from '../src/lib/demo-session.ts';
import {
  apiAls,
  idVon,
  partner,
  patchBackend,
  recordingBackend,
  renderApp,
  route,
} from './helpers.tsx';

type AnfrageKurz = components['schemas']['AnfrageKurz'];

const HEUTE = '2026-12-20';
const sven = {
  id: '00000000-0000-4000-8000-000000000002',
  name: 'Sven Sachbearbeiter',
  rolle: 'sachbearbeitung',
} as const;
const person = (n: number, name: string) =>
  ({ id: `00000000-0000-4000-8000-00000000001${n}`, name, rolle: 'mandant' }) as const;
const frist = (kurz: string, datum?: string) => ({
  beschreibung: kurz,
  kurz,
  zitat: 'ein wörtliches Zitat',
  ...(datum && { datum }),
});

/** Eingang wie in Bildschirm 1 (fiktive Daten, eigene ids). */
const EINTRAEGE: AnfrageKurz[] = [
  {
    id: 'a1000000-0000-4000-8000-000000000001',
    nummer: 'A-2026-0142',
    betreff: 'Vorabinformation erhalten – Zuschlag an Mitbewerber',
    status: 'neu',
    erstelltAm: '2026-12-19T07:47:00.000Z',
    unternehmen: 'Musterwerke GmbH',
    mandant: person(1, 'Mara Mandantin'),
    rechtsgebiet: 'vergaberecht',
    dringlichkeit: 'hoch',
    kiStatus: 'gueltig',
    fristen: [
      frist('Rüge', '2026-12-24'),
      frist('Wartefrist', '2026-12-24'),
      frist('Vorabinformation', '2026-12-14'),
    ],
  },
  {
    id: 'a1000000-0000-4000-8000-000000000002',
    nummer: 'A-2026-0140',
    betreff: 'Datenpanne im Kundenportal',
    status: 'in_pruefung',
    erstelltAm: '2026-12-18T15:40:00.000Z',
    unternehmen: 'Beispiel Logistik AG',
    mandant: person(2, 'Erika Mustermann'),
    rechtsgebiet: 'datenschutzrecht',
    dringlichkeit: 'hoch',
    kiStatus: 'gueltig',
    fristen: [frist('Meldung binnen 72 Stunden', '2026-12-21')],
    geoeffnetVon: sven,
  },
  {
    id: 'a1000000-0000-4000-8000-000000000003',
    nummer: 'A-2026-0139',
    betreff: 'Kündigung zum 31.01.2027 erhalten',
    status: 'neu',
    erstelltAm: '2026-12-16T10:02:00.000Z',
    mandant: person(3, 'Jonas Beispiel'),
    rechtsgebiet: 'arbeitsrecht',
    dringlichkeit: 'hoch',
    kiStatus: 'gueltig',
    fristen: [frist('Klagefrist 3 Wochen', '2027-01-05')],
  },
  {
    id: 'a1000000-0000-4000-8000-000000000004',
    nummer: 'A-2026-0138',
    betreff: 'Festlegung zu Netzentgelten zugestellt',
    status: 'in_pruefung',
    erstelltAm: '2026-12-15T13:20:00.000Z',
    unternehmen: 'Stadtwerke Beispielstadt',
    mandant: person(4, 'Max Mustermann'),
    rechtsgebiet: 'energierecht',
    dringlichkeit: 'mittel',
    kiStatus: 'gueltig',
    fristen: [frist('1 Monat ab Zustellung')],
    geoeffnetVon: sven,
  },
  {
    id: 'a1000000-0000-4000-8000-000000000005',
    nummer: 'A-2026-0137',
    betreff: 'Netzanschluss für PV-Anlage verzögert',
    status: 'angenommen',
    erstelltAm: '2026-12-12T08:31:00.000Z',
    unternehmen: 'Solarhof Muster eG',
    mandant: person(5, 'Hanna Muster'),
    rechtsgebiet: 'energierecht',
    dringlichkeit: 'mittel',
    kiStatus: 'gueltig',
    fristen: [],
    geoeffnetVon: sven,
  },
  {
    id: 'a1000000-0000-4000-8000-000000000006',
    nummer: 'A-2026-0136',
    betreff: 'Gesellschaftervereinbarung prüfen lassen',
    status: 'weitergeleitet',
    erstelltAm: '2026-12-11T16:05:00.000Z',
    unternehmen: 'Muster Ventures GmbH',
    mandant: person(6, 'Felix Beispielmann'),
    rechtsgebiet: 'gesellschaftsrecht',
    dringlichkeit: 'niedrig',
    kiStatus: 'gueltig',
    fristen: [frist('Versammlung', '2026-12-01')],
    zugewiesenAn: sven,
  },
  {
    id: 'a1000000-0000-4000-8000-000000000007',
    nummer: 'A-2026-0141',
    betreff: 'Bitte um Rückruf',
    status: 'neu',
    erstelltAm: '2026-12-19T06:58:00.000Z',
    mandant: person(7, 'Kontaktformular'),
    kiStatus: 'ungueltig',
    fristen: [],
  },
];

describe('naechsteFrist und Zähler', () => {
  const [vorab, panne, kuendigung, netzentgelt, netzanschluss, gesellschaft, rueckruf] = EINTRAEGE;

  it('früheste datierte Frist ab heute, bei gleichem Datum die erste', () => {
    expect(naechsteFrist(vorab!, HEUTE)).toEqual({
      art: 'datum',
      datum: '2026-12-24',
      tage: 4,
      kurz: 'Rüge',
    });
    expect(naechsteFrist(panne!, HEUTE)).toMatchObject({ art: 'datum', tage: 1 });
    expect(naechsteFrist(kuendigung!, HEUTE)).toMatchObject({ art: 'datum', tage: 16 });
  });

  it('nur undatiert: „Datum fehlt“; keine (oder nur vergangene): keine; ungültige Triage: manuell', () => {
    expect(naechsteFrist(netzentgelt!, HEUTE)).toEqual({
      art: 'ohneDatum',
      kurz: '1 Monat ab Zustellung',
    });
    expect(naechsteFrist(netzanschluss!, HEUTE)).toEqual({ art: 'keine' });
    expect(naechsteFrist(gesellschaft!, HEUTE)).toEqual({ art: 'keine' });
    expect(naechsteFrist(rueckruf!, HEUTE)).toEqual({ art: 'manuell' });
  });

  it('Zähler aus den Daten', () => {
    expect(zaehleEingang(EINTRAEGE, HEUTE)).toEqual({
      neuUngeoeffnet: 3,
      dringlichHoch: 3,
      fristBald: 2,
      kiUnbrauchbar: 1,
    });
  });
});

function renderEingang() {
  const { backend, requests } = recordingBackend();
  const gepatcht = patchBackend(backend, (req) =>
    route(req) === 'GET /api/anfragen' ? { eintraege: EINTRAEGE } : undefined,
  );
  const ansicht = renderApp('/', createDemoSession(gepatcht));
  return { ...ansicht, requests };
}

const zeilen = () => screen.getAllByRole('row').slice(1);
const zeileZu = (betreff: string) => screen.getByRole('link', { name: betreff }).closest('tr')!;
/** Wert eines Zählers: `<dt>` mit der Beschriftung, `<dd>` mit der Zahl in derselben Gruppe. */
const zaehler = (label: string) => {
  const term = screen.getAllByRole('term').find((dt) => dt.textContent === label);
  if (!term) throw new Error(`Kein Zähler „${label}“`);
  return within(term.parentElement!).getByRole('definition').textContent;
};

describe('Eingang (Bildschirm 1)', () => {
  it('Kopf, Zähler und Zeilen wie im Entwurf', async () => {
    renderEingang();
    expect(await screen.findByText(/^7 Anfragen · sortiert nach Dringlichkeit/)).toHaveTextContent(
      '7 Anfragen · sortiert nach Dringlichkeit, dann Eingang (neueste zuerst) · Stand: 20.12.2026',
    );
    expect(zaehler('Neu, noch nicht geöffnet')).toBe('3');
    expect(zaehler('Dringlichkeit hoch')).toBe('3');
    expect(zaehler('Frist in höchstens 7 Tagen')).toBe('2');
    expect(zaehler('KI-Vorschlag nicht verwendbar')).toBe('1');

    expect(zeilen()).toHaveLength(7);
    const vorab = zeileZu('Vorabinformation erhalten – Zuschlag an Mitbewerber');
    expect(vorab).toHaveTextContent('Musterwerke GmbH · 19.12.2026, 08:47');
    expect(within(vorab).getByText('Vergaberecht')).toBeInTheDocument();
    expect(within(vorab).getByText('Hoch')).toBeInTheDocument();
    expect(within(vorab).getByText('24.12.2026')).toBeInTheDocument();
    expect(within(vorab).getByText('in 4 Tagen · Rüge')).toBeInTheDocument();
    expect(within(vorab).getByText('Neu')).toBeInTheDocument();
    expect(within(vorab).getByRole('link')).toHaveAttribute(
      'href',
      '/anfrage/a1000000-0000-4000-8000-000000000001',
    );

    const panne = zeileZu('Datenpanne im Kundenportal');
    expect(within(panne).getByText('in 1 Tag · Meldung binnen 72 Stunden')).toBeInTheDocument();
    expect(within(panne).getByText('In Prüfung')).toBeInTheDocument();
    expect(within(panne).getByText('Sven S.')).toBeInTheDocument();

    expect(zeileZu('Kündigung zum 31.01.2027 erhalten')).toHaveTextContent(
      'Jonas Beispiel · 16.12.2026, 11:02',
    );

    const netz = zeileZu('Festlegung zu Netzentgelten zugestellt');
    expect(within(netz).getByText('Datum fehlt')).toBeInTheDocument();
    expect(within(netz).getByText('1 Monat ab Zustellung')).toBeInTheDocument();

    expect(
      within(zeileZu('Netzanschluss für PV-Anlage verzögert')).getByText('Keine erkannt'),
    ).toBeInTheDocument();
    const gesellschaft = zeileZu('Gesellschaftervereinbarung prüfen lassen');
    expect(within(gesellschaft).getByText('Weitergeleitet')).toBeInTheDocument();
    expect(within(gesellschaft).getByText('an Sven S.')).toBeInTheDocument();

    const rueckruf = zeileZu('Bitte um Rückruf');
    expect(within(rueckruf).getByText('KI-Vorschlag nicht verwendbar')).toBeInTheDocument();
    expect(within(rueckruf).getByText('Manuell')).toBeInTheDocument();
    expect(within(rueckruf).getByText('–')).toBeInTheDocument();
  });

  it('Suche über Betreff, Mandant und Unternehmen; Filter nach Status', async () => {
    renderEingang();
    await screen.findByText('Bitte um Rückruf');
    const suche = screen.getByRole('searchbox', { name: 'Anfragen durchsuchen' });

    await userEvent.type(suche, 'logistik');
    expect(zeilen().map((z) => within(z).getByRole('link').textContent)).toEqual([
      'Datenpanne im Kundenportal',
    ]);

    await userEvent.clear(suche);
    await userEvent.type(suche, 'Jonas');
    expect(zeilen().map((z) => within(z).getByRole('link').textContent)).toEqual([
      'Kündigung zum 31.01.2027 erhalten',
    ]);

    await userEvent.clear(suche);
    await userEvent.type(suche, 'Rückruf');
    expect(zeilen()).toHaveLength(1);

    await userEvent.clear(suche);
    await userEvent.type(suche, 'gibt es nicht');
    expect(screen.getByText('Keine Anfrage passt zu Suche und Filtern.')).toBeInTheDocument();

    await userEvent.clear(suche);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Status' }), 'In Prüfung');
    expect(zeilen()).toHaveLength(2);
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Dringlichkeit' }),
      'Mittel',
    );
    expect(zeilen().map((z) => within(z).getByRole('link').textContent)).toEqual([
      'Festlegung zu Netzentgelten zugestellt',
    ]);
    // Die Zähler zählen immer den ganzen Eingang.
    expect(zaehler('Dringlichkeit hoch')).toBe('3');
  });

  it('mit den echten Beispielen: 7 Zeilen in der Reihenfolge der API', async () => {
    const { backend } = recordingBackend();
    renderApp('/', createDemoSession(backend));
    await screen.findByText('Bitte um Rückruf');
    const { data } = await apiAls(backend, partner).GET('/anfragen');
    expect(zeilen().map((z) => within(z).getByRole('link').textContent)).toEqual(
      data!.eintraege.map((e) => e.betreff),
    );
  });

  it('„In 2 Minuten durch die Demo“: vier Schritte; Beispiel öffnen führt zur ersten Beispielanfrage', async () => {
    const { backend } = recordingBackend();
    renderApp('/', createDemoSession(backend));
    const tour = screen.getByRole('region', { name: 'In 2 Minuten durch die Demo' });
    expect(
      within(tour)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual([
      'Rolle wechseln',
      'Anfrage stellen',
      'KI-Vorschlag prüfen',
      'Vertragsprüfung ansehen',
    ]);
    const beispiel = await within(tour).findByRole('link', { name: 'Beispiel öffnen →' });
    expect(beispiel).toHaveAttribute(
      'href',
      `/anfrage/${await idVon(backend, 'Vorabinformation erhalten – Zuschlag an Mitbewerber')}`,
    );
    // Der Demo-Pull-Request ist veröffentlicht: Link in neuem Tab, kein Platzhalter mehr.
    const pr = within(tour).getByRole('link', { name: /Pull Request auf GitHub/ });
    expect(pr).toHaveAttribute('href', 'https://github.com/GhassanAbuKhaled/mandatseingang/pull/1');
    expect(pr).toHaveAttribute('target', '_blank');
    expect(
      within(tour).getByText('Ein Pull Request benennt ein Feld um, und die CI wird rot.'),
    ).toBeInTheDocument();
    expect(within(tour).queryByText(/Der Link folgt/)).not.toBeInTheDocument();
  });

  it('„Als Mandantin ansehen“ wechselt die Rolle und öffnet das Portal', async () => {
    const { router } = renderApp('/');
    await userEvent.click(screen.getByRole('link', { name: 'Als Mandantin ansehen →' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Guten Tag, Mara Mandantin' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/mandant');
  });
});
