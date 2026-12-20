import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  REGEL_ABLEHNEN,
  REGEL_AN_NUR_WEITERLEITEN,
  REGEL_WEITERLEITEN,
} from '../src/domain/regeln.ts';
import type { TriageErgebnis } from '../src/domain/triage.ts';
import {
  createMemoryStore,
  DEFAULT_SEED,
  KonfliktError,
  type MemoryState,
  type Store,
} from '../src/index.ts';
import { erika, mara, paula, sven } from './helpers.ts';

afterEach(() => vi.restoreAllMocks());

const ctx = { now: () => new Date('2026-12-20T09:30:00+01:00') };
const leer: MemoryState = structuredClone(DEFAULT_SEED);

const ungueltig: TriageErgebnis = {
  gueltig: false,
  fehler: ['Anbieter nicht erreichbar: aus'],
  treffer: [],
  versuche: 2,
  pruefungen: {
    formatGueltig: false,
    zitate: { woertlich: 0, gesamt: 0 },
    quellen: { ausSuche: 0, gesamt: 0 },
  },
};

/** Gültiger Vorschlag (vergaberecht, hoch). */
const gueltig: TriageErgebnis = {
  gueltig: true,
  antwort: {
    rechtsgebiet: 'vergaberecht',
    dringlichkeit: 'hoch',
    dringlichkeitGrund: 'Die Wartefrist läuft.',
    zusammenfassung: 'Zuschlag an einen Mitbewerber angekündigt.',
    fristen: [],
    offeneFragen: [],
    quellen: [],
  },
  treffer: [],
  modell: 'mock',
  herkunft: 'regelbasiert',
  versuche: 1,
  pruefungen: {
    formatGueltig: true,
    zitate: { woertlich: 0, gesamt: 0 },
    quellen: { ausSuche: 0, gesamt: 0 },
  },
};

const eingang = { betreff: 'Frage zum Vertrag', text: 'Eine Frage zu unserem Liefervertrag.' };

function speicher(state?: unknown) {
  const memory = createMemoryStore(
    state === undefined ? {} : { persistence: { load: () => state, save() {} } },
  );
  const als = (user: Parameters<typeof memory.forUser>[0]): Store => memory.forUser(user, '', ctx);
  return { memory, als, ki: memory.kiDienst(ctx) };
}

describe('Memory-Store: Nummernkreis', () => {
  it('vier Stellen wie im Vertrag: A-…-9999 ist die letzte, danach scheitert das Anlegen', async () => {
    const { memory, als } = speicher();
    memory.state().naechsteNummer = 9999;
    expect((await als(mara).anfragen.create(mara.id, eingang)).nummer).toBe('A-2026-9999');
    await expect(als(mara).anfragen.create(mara.id, eingang)).rejects.toThrow(
      'Nummernkreis der Anfragen erschöpft.',
    );
    expect(memory.state().anfragen).toHaveLength(1);
  });
});

describe('Memory-Store: Zustand und Speicherung', () => {
  it('startet ohne Angaben leer: Version 2, Nummern ab 136', () => {
    const { memory } = speicher();
    expect(memory.state()).toEqual(leer);
    expect(DEFAULT_SEED).toMatchObject({ version: 2, naechsteNummer: 136, anfragen: [] });
    expect(memory.restored).toBe(false);
  });

  it('fällt zurück auf den Seed, wenn load() eine Ausnahme wirft', () => {
    const store = createMemoryStore({
      persistence: { load: () => JSON.parse('{kaputt'), save() {} },
    });
    expect(store.state()).toEqual(leer);
    expect(store.restored).toBe(false);
  });

  it.each([
    ['Text', '{kaputt'],
    ['alte Version', { version: 1 }],
    ['null', null],
    ['Zahl', 42],
    ['Anfrage ohne Felder', { ...leer, anfragen: [{ id: 'x' }] }],
    ['Liste ist keine Liste', { ...leer, triagen: 'x' }],
    ['unbekannter Status', { ...leer, anfragen: [{ ...anfrageRoh(), status: 'erledigt' }] }],
  ])('verwirft ungültige gespeicherte Daten (%s) und startet mit dem Seed', (_name, stored) => {
    const { memory } = speicher(stored);
    expect(memory.state()).toEqual(leer);
    expect(memory.restored).toBe(false);
  });

  it('lädt gültige gespeicherte Daten', async () => {
    const gespeichert: MemoryState[] = [];
    const erster = createMemoryStore({
      persistence: { load: () => undefined, save: (s) => gespeichert.push(s) },
    });
    await erster.forUser(mara, '', ctx).anfragen.create(mara.id, eingang);
    const zustand = JSON.parse(JSON.stringify(gespeichert.at(-1))) as unknown;
    const { memory, als } = speicher(zustand);
    expect(memory.restored).toBe(true);
    expect(memory.state()).toEqual(erster.state());
    expect((await als(sven).anfragen.list({ alle: true, mandantId: sven.id })).length).toBe(1);
  });

  it('speichert bei reset() und persist(); warnt bei Speicherfehlern nur einmal', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const saved: MemoryState[] = [];
    const ok = createMemoryStore({ persistence: { load: () => null, save: (s) => saved.push(s) } });
    await ok.forUser(mara, '', ctx).anfragen.create(mara.id, eingang);
    ok.reset();
    expect(saved.at(-1)).toEqual(leer);
    ok.persist();
    expect(saved).toHaveLength(3);

    const kaputt = createMemoryStore({
      persistence: {
        load: () => null,
        save: () => {
          throw new Error('QuotaExceededError');
        },
      },
    });
    kaputt.reset();
    kaputt.reset();
    expect(warn).toHaveBeenCalledOnce();
  });

  it('vergibt stabile Kennungen und Nummern (gleicher Ablauf → gleiche Adressen)', async () => {
    const ids = async () => {
      const { als } = speicher();
      const a = await als(mara).anfragen.create(mara.id, eingang);
      const b = await als(erika).anfragen.create(erika.id, eingang);
      return [a.id, a.nummer, b.id, b.nummer];
    };
    const erste = await ids();
    expect(erste).toEqual(await ids());
    expect(erste[1]).toBe('A-2026-0136');
    expect(erste[3]).toBe('A-2026-0137');
    expect(erste[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('Memory-Store: Status und Verlauf', () => {
  it('Triage ändert den Status nicht; Öffnen setzt in_pruefung, je Person ein Verlaufseintrag', async () => {
    const { als, ki } = speicher();
    const a = await als(mara).anfragen.create(mara.id, eingang);
    await ki.speichereTriage(a.id, ungueltig);
    expect((await als(sven).anfragen.get(a.id))?.status).toBe('neu');

    await als(sven).anfragen.oeffnen(a.id, sven.id);
    await als(sven).anfragen.oeffnen(a.id, sven.id);
    const geoeffnet = await als(paula).anfragen.oeffnen(a.id, paula.id);
    expect(geoeffnet).toMatchObject({ status: 'in_pruefung', geoeffnetVon: sven.id });
    expect((await als(sven).verlauf.list(a.id)).map((v) => [v.art, v.personId])).toEqual([
      ['eingegangen', mara.id],
      ['triage', null],
      ['geoeffnet', sven.id],
      ['geoeffnet', paula.id],
    ]);
    expect(await als(sven).anfragen.oeffnen('unbekannt', sven.id)).toBeNull();
  });

  it('Entscheidungen sind atomar: zwei gleichzeitige → eine gespeichert, eine KonfliktError', async () => {
    const { als } = speicher();
    const a = await als(mara).anfragen.create(mara.id, eingang);
    const basis = {
      anfrageId: a.id,
      rechtsgebiet: null,
      dringlichkeit: null,
      an: null,
    };
    const ergebnisse = await Promise.allSettled([
      als(sven).entscheidungen.create({
        ...basis,
        aktion: 'annehmen',
        begruendung: null,
        entschiedenVon: sven.id,
      }),
      als(paula).entscheidungen.create({
        ...basis,
        aktion: 'ablehnen',
        begruendung: 'nein',
        entschiedenVon: paula.id,
      }),
    ]);
    expect(ergebnisse.map((e) => e.status)).toEqual(['fulfilled', 'rejected']);
    const fehler = (ergebnisse[1] as PromiseRejectedResult).reason as Error;
    expect(fehler).toBeInstanceOf(KonfliktError);
    expect(fehler.message).toBe('Diese Anfrage ist bereits entschieden.');
    expect(await als(paula).entscheidungen.list(a.id)).toHaveLength(1);
    expect((await als(paula).anfragen.get(a.id))?.status).toBe('angenommen');
  });

  it('Weiterleiten setzt zugewiesenAn; entschiedene Anfragen öffnen ändert nichts', async () => {
    const { als } = speicher();
    const a = await als(mara).anfragen.create(mara.id, eingang);
    await als(paula).entscheidungen.create({
      anfrageId: a.id,
      aktion: 'weiterleiten',
      rechtsgebiet: null,
      dringlichkeit: null,
      begruendung: null,
      an: sven.id,
      entschiedenVon: paula.id,
    });
    expect(await als(sven).anfragen.oeffnen(a.id, sven.id)).toMatchObject({
      status: 'weitergeleitet',
      zugewiesenAn: sven.id,
      geoeffnetVon: null,
    });
    expect((await als(sven).verlauf.list(a.id)).map((v) => v.art)).toEqual([
      'eingegangen',
      'entschieden',
    ]);
  });
});

describe('Memory-Store: vorher und übernommene Werte im selben Schritt wie die Entscheidung', () => {
  const entscheide = (
    anfrageId: string,
    aktion: 'annehmen' | 'korrigieren' | 'ablehnen' | 'weiterleiten',
    werte: { rechtsgebiet?: 'arbeitsrecht'; dringlichkeit?: 'niedrig' } = {},
  ) => ({
    anfrageId,
    aktion,
    rechtsgebiet: werte.rechtsgebiet ?? null,
    dringlichkeit: werte.dringlichkeit ?? null,
    begruendung: aktion === 'ablehnen' ? 'Kein Mandat.' : null,
    an: aktion === 'weiterleiten' ? sven.id : null,
    entschiedenVon: paula.id,
  });
  const vorschlag = { rechtsgebiet: 'vergaberecht', dringlichkeit: 'hoch' };

  it.each([
    ['annehmen', {}, vorschlag],
    [
      'korrigieren',
      { dringlichkeit: 'niedrig' },
      { rechtsgebiet: 'vergaberecht', dringlichkeit: 'niedrig' },
    ],
    [
      'korrigieren',
      { rechtsgebiet: 'arbeitsrecht' },
      { rechtsgebiet: 'arbeitsrecht', dringlichkeit: 'hoch' },
    ],
    ['weiterleiten', {}, vorschlag],
    ['ablehnen', {}, { rechtsgebiet: null, dringlichkeit: null }],
    ['ablehnen', { dringlichkeit: 'niedrig' }, { rechtsgebiet: null, dringlichkeit: 'niedrig' }],
  ] as const)(
    '%s %o: vorher aus der neuesten Triage, gespeichert %o',
    async (aktion, werte, erwartet) => {
      const { als, ki } = speicher();
      const a = await als(mara).anfragen.create(mara.id, eingang);
      await ki.speichereTriage(a.id, gueltig);
      const row = await als(paula).entscheidungen.create(entscheide(a.id, aktion, werte));
      expect(row).toMatchObject({ ...erwartet, vorher: vorschlag });
    },
  );

  it('ohne gültige Triage: vorher und übernommene Werte leer', async () => {
    const { als, ki } = speicher();
    const a = await als(mara).anfragen.create(mara.id, eingang);
    await ki.speichereTriage(a.id, gueltig);
    await ki.speichereTriage(a.id, ungueltig);
    const row = await als(paula).entscheidungen.create(entscheide(a.id, 'annehmen'));
    const leerWerte = { rechtsgebiet: null, dringlichkeit: null };
    expect(row).toMatchObject({ ...leerWerte, vorher: leerWerte });
  });

  it('korrigieren ohne eigene Angabe → Fehler vor dem Auffüllen, nichts gespeichert', async () => {
    const { memory, als, ki } = speicher();
    const a = await als(mara).anfragen.create(mara.id, eingang);
    await ki.speichereTriage(a.id, gueltig);
    await expect(als(paula).entscheidungen.create(entscheide(a.id, 'korrigieren'))).rejects.toThrow(
      'Für „korrigieren“ fehlt Rechtsgebiet oder Dringlichkeit.',
    );
    expect(memory.state().entscheidungen).toEqual([]);
  });

  it.each([
    ['weiterleiten an einen Mandanten', 'weiterleiten', { an: mara.id }, REGEL_WEITERLEITEN],
    ['weiterleiten an eine unbekannte Person', 'weiterleiten', { an: 'x' }, REGEL_WEITERLEITEN],
    ['weiterleiten ohne Ziel', 'weiterleiten', { an: null }, REGEL_WEITERLEITEN],
    ['`an` bei annehmen', 'annehmen', { an: sven.id }, REGEL_AN_NUR_WEITERLEITEN],
    ['ablehnen ohne Begründung', 'ablehnen', { begruendung: null }, REGEL_ABLEHNEN],
    ['ablehnen mit leerer Begründung', 'ablehnen', { begruendung: '  ' }, REGEL_ABLEHNEN],
  ] as const)(
    '%s → Fehler wie in der Datenbank, nichts gespeichert',
    async (_, aktion, abw, regel) => {
      const { memory, als, ki } = speicher();
      const a = await als(mara).anfragen.create(mara.id, eingang);
      await ki.speichereTriage(a.id, gueltig);
      await expect(
        als(paula).entscheidungen.create({ ...entscheide(a.id, aktion), ...abw }),
      ).rejects.toThrow(regel);
      expect(memory.state().entscheidungen).toEqual([]);
    },
  );
});

describe('Memory-Store: Sichtbarkeit und Schreibrechte wie RLS (zweite Schicht)', () => {
  it('Bearbeitung (geöffnet von, weitergeleitet an) sieht nur die Kanzlei, nicht die Mandantin', async () => {
    const { als } = speicher();
    const a = await als(mara).anfragen.create(mara.id, eingang);
    await als(sven).anfragen.oeffnen(a.id, sven.id);
    await als(paula).entscheidungen.create({
      anfrageId: a.id,
      aktion: 'weiterleiten',
      rechtsgebiet: null,
      dringlichkeit: null,
      begruendung: null,
      an: sven.id,
      entschiedenVon: paula.id,
    });
    const bearbeitung = { geoeffnetVon: sven.id, zugewiesenAn: sven.id };
    expect(await als(paula).anfragen.get(a.id)).toMatchObject(bearbeitung);
    const ohne = { geoeffnetVon: null, zugewiesenAn: null };
    expect(await als(mara).anfragen.get(a.id)).toMatchObject({ status: 'weitergeleitet', ...ohne });
    expect(await als(mara).anfragen.list({ alle: false, mandantId: mara.id })).toEqual([
      expect.objectContaining(ohne),
    ]);
  });

  it('Mandantin: nur eigene Anfragen, keine Triage, Entscheidungen oder Verlauf, nur sich selbst als Person', async () => {
    const { als, ki } = speicher();
    const eigen = await als(mara).anfragen.create(mara.id, eingang);
    const fremd = await als(erika).anfragen.create(erika.id, eingang);
    await ki.speichereTriage(eigen.id, ungueltig);
    const m = als(mara);
    expect((await m.anfragen.list({ alle: true, mandantId: mara.id })).map((a) => a.id)).toEqual([
      eigen.id,
    ]);
    expect((await m.anfragen.list({ alle: false, mandantId: erika.id })).map((a) => a.id)).toEqual(
      [],
    );
    expect(await m.anfragen.get(fremd.id)).toBeNull();
    expect(await m.triagen.current(eigen.id)).toBeNull();
    expect(await m.verlauf.list(eigen.id)).toEqual([]);
    expect(await m.entscheidungen.listAll()).toEqual([]);
    expect((await m.personen.list()).map((p) => p.id)).toEqual([mara.id]);
    expect(await m.personen.get(sven.id)).toBeNull();
    expect(await m.personen.get(mara.id)).toMatchObject({ unternehmen: 'Musterwerke GmbH' });
    expect(await als(sven).triagen.current(eigen.id)).toMatchObject({ gueltig: false });
  });

  it('verbotene Schreibzugriffe werfen (die Routen lassen sie gar nicht erst zu)', async () => {
    const { als } = speicher();
    const a = await als(mara).anfragen.create(mara.id, eingang);
    const entscheidung = {
      anfrageId: a.id,
      rechtsgebiet: null,
      dringlichkeit: null,
      begruendung: null,
      an: null,
    } as const;
    await expect(als(sven).anfragen.create(sven.id, eingang)).rejects.toThrow(/Keine Berechtigung/);
    await expect(als(mara).anfragen.create(erika.id, eingang)).rejects.toThrow(
      /Keine Berechtigung/,
    );
    // Triagen schreibt niemand über den Speicher, auch die Kanzlei nicht: nur der KI-Dienst.
    for (const person of [mara, erika, sven, paula]) {
      expect(Object.keys(als(person).triagen), person.name).toEqual(['current']);
    }
    await expect(als(mara).anfragen.oeffnen(a.id, mara.id)).rejects.toThrow(/Keine Berechtigung/);
    await expect(als(sven).anfragen.oeffnen(a.id, paula.id)).rejects.toThrow(/Keine Berechtigung/);
    await expect(
      als(mara).entscheidungen.create({
        ...entscheidung,
        aktion: 'annehmen',
        entschiedenVon: mara.id,
      }),
    ).rejects.toThrow(/Keine Berechtigung/);
    await expect(
      als(sven).entscheidungen.create({
        ...entscheidung,
        aktion: 'annehmen',
        entschiedenVon: paula.id,
      }),
    ).rejects.toThrow(/Keine Berechtigung/);
    await expect(
      als(sven).entscheidungen.create({
        ...entscheidung,
        aktion: 'weiterleiten',
        an: sven.id,
        entschiedenVon: sven.id,
      }),
    ).rejects.toThrow(/Keine Berechtigung/);
    expect((await als(sven).anfragen.get(a.id))?.status).toBe('neu');
    expect(await als(sven).triagen.current(a.id)).toBeNull();
  });
});

describe('Memory-Store: Triage nur über den KI-Dienst, nie nach einer Entscheidung', () => {
  const annehmen = (anfrageId: string) => ({
    anfrageId,
    aktion: 'annehmen' as const,
    rechtsgebiet: null,
    dringlichkeit: null,
    begruendung: null,
    an: null,
    entschiedenVon: sven.id,
  });

  it('KI-Dienst speichert die Triage der neuen Anfrage: ohne Person im Verlauf, Status bleibt', async () => {
    const { als, ki } = speicher();
    const a = await als(mara).anfragen.create(mara.id, eingang);
    const row = await ki.speichereTriage(a.id, ungueltig);
    expect(row).toMatchObject({
      anfrageId: a.id,
      gueltig: false,
      erstelltAm: ctx.now().toISOString(),
    });
    expect(await als(sven).triagen.current(a.id)).toEqual(row);
    expect((await als(sven).verlauf.list(a.id)).at(-1)).toMatchObject({
      art: 'triage',
      personId: null,
    });
    expect((await als(sven).anfragen.get(a.id))?.status).toBe('neu');
  });

  it('KI-Dienst: unbekannte Anfrage → Fehler, nichts gespeichert', async () => {
    const { memory, ki } = speicher();
    await expect(ki.speichereTriage('unbekannt', ungueltig)).rejects.toThrow(/nicht gefunden/);
    expect(memory.state().triagen).toEqual([]);
  });

  it('nach einer Entscheidung: KonfliktError für den KI-Dienst, keine Triage, kein Verlauf', async () => {
    const { memory, als, ki } = speicher();
    const a = await als(mara).anfragen.create(mara.id, eingang);
    await als(sven).entscheidungen.create(annehmen(a.id));
    await expect(ki.speichereTriage(a.id, ungueltig)).rejects.toBeInstanceOf(KonfliktError);
    expect(memory.state().triagen).toEqual([]);
    expect((await als(sven).verlauf.list(a.id)).map((v) => v.art)).toEqual([
      'eingegangen',
      'entschieden',
    ]);
  });

  it('Triage und Entscheidung gleichzeitig: die Entscheidung gewinnt, danach keine Triage', async () => {
    const { memory, als, ki } = speicher();
    const a = await als(mara).anfragen.create(mara.id, eingang);
    const [entschieden, triage] = await Promise.allSettled([
      als(sven).entscheidungen.create(annehmen(a.id)),
      ki.speichereTriage(a.id, ungueltig),
    ]);
    expect(entschieden.status).toBe('fulfilled');
    expect(triage.status).toBe('rejected');
    expect((triage as PromiseRejectedResult).reason).toBeInstanceOf(KonfliktError);
    expect(memory.state().triagen).toEqual([]);
  });
});

/** Eine Anfrage-Zeile, wie der Store sie speichert (für Formtests des gespeicherten Zustands). */
function anfrageRoh() {
  return {
    id: 'a0000000-0000-4000-8000-000000000001',
    nummer: 'A-2026-0136',
    mandantId: mara.id,
    betreff: 'Frage',
    text: 'Eine Frage zu unserem Liefervertrag.',
    unternehmen: null,
    status: 'neu',
    zugewiesenAn: null,
    geoeffnetVon: null,
    erstelltAm: '2026-12-20T08:30:00.000Z',
  };
}
