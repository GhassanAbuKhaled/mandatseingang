import { afterAll, describe, expect, it, vi } from 'vitest';
import {
  createSupabaseKiDienst,
  createSupabaseStores,
  kiDienstAnmeldung,
} from '../src/store/supabase.ts';
import { mara, sven } from './helpers.ts';

// Ohne Netz: was der Supabase-Speicher prüft, bevor er die Datenbank fragt. Das Verhalten gegen die
// echte Datenbank prüfen die Integrationstests (apps/api/test/integration/*mandatseingang*).
// Die Adresse ist absichtlich unerreichbar: Ein versehentlicher Netzaufruf scheitert laut.
const opts = { url: 'http://127.0.0.1:9', publishableKey: 'sb_publishable_test' };
const ctx = { now: () => new Date() };
const ohneVerbindung = { url: '', publishableKey: '' };

describe('Supabase-Adapter: Verbindungsdaten', () => {
  it.each([
    ['Speicher', () => createSupabaseStores(ohneVerbindung)],
    ['KI-Dienst', () => createSupabaseKiDienst(ohneVerbindung, async () => 'token')],
    ['Anmeldung des KI-Dienstes', () => kiDienstAnmeldung(ohneVerbindung, 'a@b.test', 'x')],
  ])('%s ohne URL und Key: deutliche Meldung', (_, erstellen) => {
    expect(erstellen).toThrow('Supabase-Speicher: URL und Publishable Key fehlen.');
  });
});

describe('Supabase-Speicher: verbotene Wege wie im Memory-Store, ohne Datenbank', () => {
  const fetchSpion = vi.spyOn(globalThis, 'fetch');
  afterAll(() => fetchSpion.mockRestore());
  const speicher = (user: typeof mara) => createSupabaseStores(opts)(user, 'token', ctx);
  const id = '00000000-0000-4000-8000-0000000000aa';

  it('Mara legt nichts für andere an, öffnet nichts und speichert keine Triage', async () => {
    await expect(
      speicher(mara).anfragen.create(sven.id, { betreff: 'abc', text: 'x'.repeat(20) }),
    ).rejects.toThrow('Keine Berechtigung im Speicher: Anfrage für eine andere Person anlegen.');
    await expect(speicher(mara).anfragen.oeffnen(id, mara.id)).rejects.toThrow(
      'Keine Berechtigung im Speicher: Anfrage öffnen.',
    );
    await expect(
      speicher(mara).triagen.save(id, {
        gueltig: false,
        fehler: [],
        treffer: [],
        versuche: 1,
        pruefungen: {
          formatGueltig: false,
          zitate: { woertlich: 0, gesamt: 0 },
          quellen: { ausSuche: 0, gesamt: 0 },
        },
      }),
    ).rejects.toThrow('Keine Berechtigung im Speicher: Triage speichern.');
    expect(fetchSpion).not.toHaveBeenCalled();
  });

  it('Sven leitet nicht weiter und entscheidet nicht im Namen anderer', async () => {
    const basis = {
      anfrageId: id,
      rechtsgebiet: null,
      dringlichkeit: null,
      begruendung: null,
      vorher: { rechtsgebiet: null, dringlichkeit: null },
    };
    await expect(
      speicher(sven).entscheidungen.create({
        ...basis,
        aktion: 'weiterleiten',
        an: sven.id,
        entschiedenVon: sven.id,
      }),
    ).rejects.toThrow('Keine Berechtigung im Speicher: Entscheidung „weiterleiten“.');
    await expect(
      speicher(sven).entscheidungen.create({
        ...basis,
        aktion: 'annehmen',
        an: null,
        entschiedenVon: mara.id,
      }),
    ).rejects.toThrow('Keine Berechtigung im Speicher: Entscheidung „annehmen“.');
    await expect(speicher(sven).anfragen.oeffnen(id, mara.id)).rejects.toThrow(
      'Keine Berechtigung im Speicher: Anfrage öffnen.',
    );
    expect(fetchSpion).not.toHaveBeenCalled();
  });

  it('keine UUID: null ohne Abfrage (wie eine unbekannte Kennung im Memory-Store)', async () => {
    expect(await speicher(sven).anfragen.get('keine-uuid')).toBeNull();
    expect(await speicher(sven).anfragen.oeffnen('keine-uuid', sven.id)).toBeNull();
    expect(await speicher(sven).personen.get('keine-uuid')).toBeNull();
    expect(fetchSpion).not.toHaveBeenCalled();
  });
});
