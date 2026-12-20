import { describe, expect, it } from 'vitest';
import { seedBeispiele, SEED_AKTIONEN } from '../../src/domain/seed.ts';
import { DEMO_STICHTAG } from '../../src/domain/stichtag.ts';
import { createApp, createDemoAuth, createMemoryStore, DEMO_USERS } from '../../src/index.ts';
import { detail, liste, makeTriageApp, mara, paula, sven, wissensSuche } from '../helpers.ts';

async function geseedet() {
  const { app, memory, uhr } = await makeTriageApp();
  const angelegt = await seedBeispiele({
    fetch: (req) => app.fetch(req),
    token: (id) => `demo:${id}`,
    uhr: (zeit) => {
      if (zeit) uhr.stelle(zeit.toISOString());
    },
  });
  return { app, memory, angelegt };
}

describe('seedBeispiele (die sieben Beispiele über die echte API)', () => {
  it('Nummern folgen dem Eingang; Eingangszeiten wie im Entwurf', async () => {
    const { angelegt } = await geseedet();
    expect(angelegt.map((a) => [a.nummer, a.schluessel])).toEqual([
      ['A-2026-0136', 'gesellschaftervereinbarung'],
      ['A-2026-0137', 'netzanschluss'],
      ['A-2026-0138', 'netzentgelte'],
      ['A-2026-0139', 'kuendigung'],
      ['A-2026-0140', 'datenpanne'],
      ['A-2026-0141', 'rueckruf'],
      ['A-2026-0142', 'vorabinformation'],
    ]);
  });

  it('Eingang der Kanzlei nach dem Seed: Status, Personen, Einordnung aus der echten Triage', async () => {
    const { app } = await geseedet();
    const zeilen = await liste(app, paula);
    expect(
      zeilen.map((z) => [
        z.nummer,
        z.betreff,
        z.status,
        z.kiStatus,
        z.rechtsgebiet,
        z.dringlichkeit,
        z.geoeffnetVon?.name ?? null,
        z.zugewiesenAn?.name ?? null,
      ]),
    ).toEqual([
      [
        'A-2026-0140',
        'Datenpanne im Kundenportal',
        'in_pruefung',
        'gueltig',
        'datenschutzrecht',
        'hoch',
        'Sven Sachbearbeiter',
        null,
      ],
      [
        'A-2026-0142',
        'Vorabinformation erhalten – Zuschlag an Mitbewerber',
        'neu',
        'gueltig',
        'vergaberecht',
        'mittel',
        null,
        null,
      ],
      [
        'A-2026-0139',
        'Kündigung zum 31.01.2027 erhalten',
        'neu',
        'gueltig',
        'arbeitsrecht',
        'mittel',
        null,
        null,
      ],
      [
        'A-2026-0138',
        'Festlegung zu Netzentgelten zugestellt',
        'in_pruefung',
        'gueltig',
        'energierecht',
        'mittel',
        'Sven Sachbearbeiter',
        null,
      ],
      [
        'A-2026-0137',
        'Netzanschluss für PV-Anlage verzögert',
        'angenommen',
        'gueltig',
        'energierecht',
        'mittel',
        'Sven Sachbearbeiter',
        null,
      ],
      [
        'A-2026-0136',
        'Gesellschaftervereinbarung prüfen lassen',
        'weitergeleitet',
        'gueltig',
        'gesellschaftsrecht',
        'mittel',
        'Paula Partnerin',
        'Sven Sachbearbeiter',
      ],
      ['A-2026-0141', 'Bitte um Rückruf', 'neu', 'gueltig', 'sonstiges', 'niedrig', null, null],
    ]);
    expect(zeilen.find((z) => z.nummer === 'A-2026-0142')?.erstelltAm).toBe(
      new Date('2026-12-19T08:47:00+01:00').toISOString(),
    );
    expect((await liste(app, mara)).map((z) => z.nummer)).toEqual(['A-2026-0142']);
  });

  it('Verlauf der weitergeleiteten Anfrage: eingegangen, KI, geöffnet und weitergeleitet von Paula', async () => {
    const { app, angelegt } = await geseedet();
    const id = angelegt.find((a) => a.schluessel === 'gesellschaftervereinbarung')!.id;
    const d = await detail(app, sven, id);
    expect(d.verlauf?.map((v) => [v.zeit, v.text, v.person?.name ?? null])).toEqual([
      ['2026-12-11T16:05:00.000Z', 'Anfrage eingegangen', 'Felix Beispielmann'],
      [
        '2026-12-11T16:05:00.000Z',
        `KI-Triage erstellt · ${d.triage!.treffer.length} Quellen gefunden, alle Prüfungen bestanden`,
        null,
      ],
      ['2026-12-14T07:40:00.000Z', 'Geöffnet', 'Paula Partnerin'],
      ['2026-12-14T07:45:00.000Z', 'Weitergeleitet an Sven Sachbearbeiter', 'Paula Partnerin'],
    ]);
  });

  it('Aktionen liegen zwischen Eingang und Stichtag, in zeitlicher Reihenfolge', async () => {
    const { angelegt } = await geseedet();
    const zeiten = SEED_AKTIONEN.map((a) => Date.parse(a.zeit));
    expect([...zeiten].sort((x, y) => x - y)).toEqual(zeiten);
    for (const a of SEED_AKTIONEN) {
      const eingang = Date.parse(angelegt.find((x) => x.schluessel === a.schluessel)!.eingang);
      expect(Date.parse(a.zeit)).toBeGreaterThan(eingang);
      expect(Date.parse(a.zeit)).toBeLessThan(DEMO_STICHTAG.getTime());
    }
  });

  it('deterministisch: zweimal gleicher Ablauf → gleicher Zustand', async () => {
    const a = await geseedet();
    const b = await geseedet();
    expect(b.memory.state()).toEqual(a.memory.state());
  });

  it('bricht mit einer deutschen Meldung ab, wenn die API etwas ablehnt', async () => {
    const memory = createMemoryStore();
    // Nur die drei Demo-Benutzer: Die Beispiel-Mandant:innen kennt dieser Login nicht.
    const app = createApp({
      auth: createDemoAuth(DEMO_USERS),
      stores: memory.forUser,
      retriever: await wissensSuche(),
    });
    await expect(
      seedBeispiele({ fetch: (req) => app.fetch(req), token: (id) => `demo:${id}` }),
    ).rejects.toThrow(/^Seed: POST \/anfragen antwortete mit 401/);
  });
});
