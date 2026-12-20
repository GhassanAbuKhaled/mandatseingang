import { resolve } from 'node:path';
import { loadPassages } from '@plattform/ai/node';
import { describe, expect, it } from 'vitest';
import { createApiClient } from '../src/lib/api.ts';
import {
  createDemoBackend,
  DEMO_PASSAGEN,
  DEMO_STORAGE_KEY,
  demoStorageKey,
} from '../src/lib/demo-backend.ts';
import { mandant, memoryStorage, partner, sachbearbeitung } from './helpers.tsx';

function clientFor(backend: ReturnType<typeof createDemoBackend>, user = mandant) {
  return createApiClient({ fetch: backend.fetch, getToken: () => `demo:${user.id}` });
}

async function eingang(backend: ReturnType<typeof createDemoBackend>, user = partner) {
  const { data, error } = await clientFor(backend, user).GET('/anfragen');
  expect(error).toBeUndefined();
  return data!.eintraege;
}

const gespeichert = (storage: Storage, basePath = '/') =>
  JSON.parse(storage.getItem(demoStorageKey(basePath))!) as {
    version: number;
    anfragen: unknown[];
  };

describe('Demo-Backend (echte Hono-App im Browser)', () => {
  it('beantwortet /me mit dem angemeldeten Demo-Benutzer', async () => {
    const backend = createDemoBackend(memoryStorage());
    const { data, error } = await clientFor(backend, partner).GET('/me');
    expect(error).toBeUndefined();
    expect(data).toMatchObject({ id: partner.id, rolle: 'partner' });
  });

  it('nennt Mara ihre Firma (Vorbelegung im Formular)', async () => {
    const { data } = await clientFor(createDemoBackend(memoryStorage()), mandant).GET('/me');
    expect(data).toMatchObject({ rolle: 'mandant', unternehmen: 'Musterwerke GmbH' });
  });

  it('beantwortet /health ohne Anmeldung', async () => {
    const backend = createDemoBackend(memoryStorage());
    const { data } = await createApiClient({ fetch: backend.fetch, getToken: () => null }).GET(
      '/health',
    );
    expect(data).toEqual({ status: 'ok', ki: 'recorded' });
  });

  it('lehnt Anfragen ohne gültiges Token mit 401 ab', async () => {
    const backend = createDemoBackend(memoryStorage());
    const { response } = await createApiClient({
      fetch: backend.fetch,
      getToken: () => 'demo:unbekannt',
    }).GET('/me');
    expect(response.status).toBe(401);
  });

  it('leitet den Speicherschlüssel aus dem Basis-Pfad ab', () => {
    expect(DEMO_STORAGE_KEY).toBe('prototyp-demo-v1:/');
    expect(demoStorageKey('/demo-a/')).toBe('prototyp-demo-v1:/demo-a/');
    expect(demoStorageKey('/demo-b/')).not.toBe(demoStorageKey('/demo-a/'));
  });

  it('nennt im Rollenwechsel nur die drei Demo-Benutzer', () => {
    const backend = createDemoBackend(memoryStorage());
    expect(backend.users.map((u) => u.role)).toEqual(['mandant', 'sachbearbeitung', 'partner']);
  });
});

describe('Demo-Daten (über die echte API angelegt)', () => {
  it('beim ersten Start: die sieben Beispiele, Nummern 0136–0142 nach Eingang', async () => {
    const zeilen = await eingang(createDemoBackend(memoryStorage()));
    expect(zeilen.map((z) => z.nummer).sort()).toEqual([
      'A-2026-0136',
      'A-2026-0137',
      'A-2026-0138',
      'A-2026-0139',
      'A-2026-0140',
      'A-2026-0141',
      'A-2026-0142',
    ]);
    const nachNummer = [...zeilen].sort((a, b) => a.nummer.localeCompare(b.nummer));
    const eingaenge = nachNummer.map((z) => z.erstelltAm);
    expect([...eingaenge].sort()).toEqual(eingaenge);
    expect(nachNummer.map((z) => [z.betreff, z.status, z.mandant?.name])).toEqual([
      ['Gesellschaftervereinbarung prüfen lassen', 'weitergeleitet', 'Felix Beispielmann'],
      ['Netzanschluss für PV-Anlage verzögert', 'angenommen', 'Hanna Muster'],
      ['Festlegung zu Netzentgelten zugestellt', 'in_pruefung', 'Max Mustermann'],
      ['Kündigung zum 31.01.2027 erhalten', 'neu', 'Jonas Beispiel'],
      ['Datenpanne im Kundenportal', 'in_pruefung', 'Erika Mustermann'],
      ['Bitte um Rückruf', 'neu', 'Kontaktformular'],
      ['Vorabinformation erhalten – Zuschlag an Mitbewerber', 'neu', 'Mara Mandantin'],
    ]);
    expect(zeilen.every((z) => z.kiStatus === 'gueltig')).toBe(true);
  });

  it('Mara sieht nur ihre eigene Anfrage, ohne Einordnung', async () => {
    const zeilen = await eingang(createDemoBackend(memoryStorage()), mandant);
    expect(zeilen).toEqual([expect.objectContaining({ nummer: 'A-2026-0142', status: 'neu' })]);
    expect(zeilen[0]).not.toHaveProperty('rechtsgebiet');
  });

  it('Triage im Browser: BM25 über wissen/ (ohne QUELLEN.md) zum Stichtag 20.12.2026 trifft die Aufnahme', async () => {
    // Gleiche Passagen in gleicher Reihenfolge wie auf dem Server: gleiche Treffer, gleiche Prompts.
    const server = await loadPassages(resolve(import.meta.dirname, '../../../wissen'));
    expect(DEMO_PASSAGEN).toEqual(server);
    expect(DEMO_PASSAGEN).toHaveLength(37);
    const backend = createDemoBackend(memoryStorage());
    const panne = (await eingang(backend)).find((z) => z.betreff === 'Datenpanne im Kundenportal')!;
    const { data } = await clientFor(backend, sachbearbeitung).GET('/anfragen/{id}', {
      params: { path: { id: panne.id } },
    });
    expect(data?.triage).toMatchObject({
      gueltig: true,
      rechtsgebiet: 'datenschutzrecht',
      dringlichkeit: 'hoch',
      // Gleicher Prompt wie bei der Aufnahme: Die Demo spielt die aufgezeichnete Antwort ab.
      herkunft: 'aufgezeichnet',
    });
    expect(data?.triage?.treffer.map((t) => t.passageId)).toContain('lf-datenpanne-72h');
  });

  it('eine neue Anfrage bekommt die echte Zeit, nicht den Stichtag', async () => {
    const backend = createDemoBackend(memoryStorage());
    const vorher = Date.now();
    const { data, error } = await clientFor(backend, mandant).POST('/anfragen', {
      body: { betreff: 'Neue Frage', text: 'Eine neue Frage zu unserem Liefervertrag.' },
    });
    expect(error).toBeUndefined();
    const zeit = Date.parse(data!.erstelltAm);
    expect(zeit).toBeGreaterThanOrEqual(vorher - 1000);
    expect(zeit).toBeLessThanOrEqual(Date.now() + 1000);
    expect(data!.nummer).toMatch(/^A-\d{4}-0143$/);
  });

  it('übernimmt einen gültigen gespeicherten Zustand (kein neuer Seed)', async () => {
    const storage = memoryStorage();
    const erste = createDemoBackend(storage);
    await clientFor(erste, mandant).POST('/anfragen', {
      body: { betreff: 'Neue Frage', text: 'Eine neue Frage zu unserem Liefervertrag.' },
    });
    expect(await eingang(createDemoBackend(storage))).toHaveLength(8);
  });

  it.each([
    ['kein JSON', '{kaputt'],
    ['alte Version', JSON.stringify({ version: 1 })],
    ['falsche Form', JSON.stringify({ version: 2, anfragen: 'kaputt' })],
  ])(
    'unerwarteter gespeicherter Zustand (%s): frische Demo-Daten statt Absturz',
    async (_name, roh) => {
      const storage = memoryStorage({ [demoStorageKey('/')]: roh });
      expect(await eingang(createDemoBackend(storage, '/'))).toHaveLength(7);
      expect(gespeichert(storage)).toMatchObject({ version: 2 });
    },
  );

  it('„Demo zurücksetzen“ legt die Beispiele neu an und speichert unter dem Schlüssel des Basis-Pfads', async () => {
    const storage = memoryStorage();
    const backend = createDemoBackend(storage, '/demo-a/');
    await clientFor(backend, mandant).POST('/anfragen', {
      body: { betreff: 'Neue Frage', text: 'Eine neue Frage zu unserem Liefervertrag.' },
    });
    expect(await eingang(backend)).toHaveLength(8);
    await backend.reset();
    expect(await eingang(backend)).toHaveLength(7);
    expect(gespeichert(storage, '/demo-a/').anfragen).toHaveLength(7);
    expect(storage.getItem(demoStorageKey('/demo-b/'))).toBeNull();
  });

  it('gleicher Ablauf, gleiche Daten: Kennungen und Inhalte sind stabil', async () => {
    const a = await eingang(createDemoBackend(memoryStorage()));
    const b = await eingang(createDemoBackend(memoryStorage()));
    expect(b).toEqual(a);
  });
});
