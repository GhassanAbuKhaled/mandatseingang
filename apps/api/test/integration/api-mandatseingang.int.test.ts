import { MockProvider } from '@plattform/ai';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { createSupabaseAuth } from '../../src/auth/supabase.ts';
import { KonfliktError } from '../../src/deps.ts';
import { BEISPIEL_MANDANTEN } from '../../src/domain/beispiele.ts';
import { mockRegeln } from '../../src/domain/mock-regeln.ts';
import { DEMO_STICHTAG } from '../../src/domain/stichtag.ts';
import type { TriageErgebnis } from '../../src/domain/triage.ts';
import { createApp } from '../../src/index.ts';
import { createSupabaseKiDienst, createSupabaseStores } from '../../src/store/supabase.ts';
import {
  beispiel,
  expectContract,
  makeTriageApp,
  mara,
  paula,
  sven,
  wissensSuche,
  type AnfrageDetail,
  type TestApp,
} from '../helpers.ts';
import { adminClient, supabaseEnv } from './supabase.ts';

// Die Hauptabläufe aus Task 17 über die Supabase-Adapter mit echten Tokens. Derselbe Ablauf läuft
// parallel gegen den Memory-Store: Bis auf Kennungen, Nummern und Zeiten müssen die Antworten gleich
// sein – der echte Server verhält sich wie die Demo.
const { url, publishableKey } = supabaseEnv();
const options = { url, publishableKey };
const tokens = inject('supabaseTokens');
const admin = adminClient();
const erika = BEISPIEL_MANDANTEN[0]!;

const tokenVon: Record<string, string> = {
  [mara.id]: tokens.mandant,
  [sven.id]: tokens.sachbearbeitung,
  [paula.id]: tokens.partner,
};
const ki = new MockProvider(mockRegeln(DEMO_STICHTAG));

let supabase: TestApp;
let memory: TestApp;
beforeAll(async () => {
  const retriever = await wissensSuche();
  supabase = createApp({
    auth: createSupabaseAuth(options),
    stores: createSupabaseStores(options),
    kiDienst: createSupabaseKiDienst(options, async () => tokens.kiDienst),
    ai: ki,
    retriever,
    heute: () => DEMO_STICHTAG,
  });
  memory = (await makeTriageApp()).app;
});

const angelegt: string[] = [];
afterAll(async () => {
  if (angelegt.length > 0) await admin.from('anfragen').delete().in('id', angelegt);
});

type User = { id: string };
type Methode = 'GET' | 'POST';

function anfrageAn(app: TestApp, token: string, methode: Methode, pfad: string, body?: unknown) {
  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  if (body !== undefined) headers['content-type'] = 'application/json';
  return app.request(`/api${pfad}`, {
    method: methode,
    headers,
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
}

/** Über Supabase mit dem echten Token. */
const sb = (user: User, methode: Methode, pfad: string, body?: unknown) =>
  anfrageAn(supabase, tokenVon[user.id]!, methode, pfad, body);

/** Kennungen, Nummern und Zeiten unterscheiden sich zwischen den Speichern; der Rest nicht. */
function normalisiere(wert: unknown): unknown {
  if (Array.isArray(wert)) return wert.map(normalisiere);
  if (wert === null || typeof wert !== 'object') return wert;
  const o = wert as Record<string, unknown>;
  const istPerson = 'rolle' in o;
  return Object.fromEntries(
    Object.entries(o).map(([k, v]) => {
      if (k === 'id' && !istPerson) return [k, 'ID'];
      if (k === 'anfrageId') return [k, 'ID'];
      if (['erstelltAm', 'zeit', 'entschiedenAm'].includes(k)) return [k, 'ZEIT'];
      if (k === 'nummer') return [k, 'NUMMER'];
      return [k, normalisiere(v)];
    }),
  );
}

/** NDJSON des Exports: Zeilen zur Anfrage, normalisiert. */
function exportZeilen(text: string, anfrageId: string) {
  return text
    .trimEnd()
    .split('\n')
    .filter((z) => z !== '')
    .map((z) => JSON.parse(z) as { meta: { anfrageId: string } })
    .filter((z) => z.meta.anfrageId === anfrageId)
    .map(normalisiere);
}

describe('Gleichlauf mit dem Memory-Store (Anlegen → Triage → Öffnen → Entscheiden → Export)', () => {
  const ids = { memory: '', supabase: '' };

  /** Schickt dieselbe Anfrage an beide Apps, prüft beide gegen den Vertrag und vergleicht sie. */
  async function beide(
    user: User,
    methode: Methode,
    pfad: (id: string) => string,
    operationId: string,
    body?: unknown,
  ) {
    const mem = await anfrageAn(memory, `demo:${user.id}`, methode, pfad(ids.memory), body);
    const sup = await sb(user, methode, pfad(ids.supabase), body);
    const memBody = await expectContract(mem, operationId);
    const supBody = await expectContract(sup, operationId);
    expect({ status: sup.status, body: normalisiere(supBody) }).toEqual({
      status: mem.status,
      body: normalisiere(memBody),
    });
    // Auch dieselbe Reihenfolge der Felder (jsonb sortiert Schlüssel um): byte-gleiches JSON.
    expect(JSON.stringify(normalisiere(supBody))).toBe(JSON.stringify(normalisiere(memBody)));
    return { status: sup.status, body: supBody as AnfrageDetail };
  }

  it('Mara legt „Vorabinformation“ an: 201 in ihrer Ansicht, Status neu, ohne KI-Felder', async () => {
    const body = beispiel('vorabinformation');
    const mem = await anfrageAn(memory, `demo:${mara.id}`, 'POST', '/anfragen', body);
    const sup = await sb(mara, 'POST', '/anfragen', body);
    expect(sup.status, await sup.clone().text()).toBe(201);
    const memBody = (await expectContract(mem, 'createAnfrage')) as AnfrageDetail;
    const supBody = (await expectContract(sup, 'createAnfrage')) as AnfrageDetail;
    ids.memory = memBody.id;
    ids.supabase = supBody.id;
    angelegt.push(supBody.id);
    expect(normalisiere(supBody)).toEqual(normalisiere(memBody));
    expect(supBody).toMatchObject({ status: 'neu', unternehmen: 'Musterwerke GmbH' });
    expect(supBody.nummer).toMatch(/^A-\d{4}-\d{4}$/);
    expect(supBody).not.toHaveProperty('triage');
  });

  it('Sven sieht die Triage des KI-Dienstes und den Verlauf; der Status bleibt neu', async () => {
    const { body } = await beide(sven, 'GET', (id) => `/anfragen/${id}`, 'getAnfrage');
    expect(body.status).toBe('neu');
    expect(body.triage).toMatchObject({ gueltig: true, rechtsgebiet: 'vergaberecht' });
    expect(body.verlauf?.map((v) => v.art)).toEqual(['eingegangen', 'triage']);
  });

  it('Sven öffnet (in_pruefung), Paula öffnet danach: geoeffnetVon bleibt Sven', async () => {
    const erst = await beide(sven, 'POST', (id) => `/anfragen/${id}/oeffnen`, 'openAnfrage');
    expect(erst.body).toMatchObject({ status: 'in_pruefung', geoeffnetVon: { id: sven.id } });
    await beide(sven, 'POST', (id) => `/anfragen/${id}/oeffnen`, 'openAnfrage');
    const dann = await beide(paula, 'POST', (id) => `/anfragen/${id}/oeffnen`, 'openAnfrage');
    expect(dann.body.geoeffnetVon?.id).toBe(sven.id);
    expect(dann.body.verlauf?.map((v) => v.art)).toEqual([
      'eingegangen',
      'triage',
      'geoeffnet',
      'geoeffnet',
    ]);
  });

  it('Sven startet die Triage neu: 200, der Status bleibt', async () => {
    const { status } = await beide(sven, 'POST', (id) => `/anfragen/${id}/triage`, 'startTriage');
    expect(status).toBe(200);
    const d = await beide(sven, 'GET', (id) => `/anfragen/${id}`, 'getAnfrage');
    expect(d.body.status).toBe('in_pruefung');
  });

  it('Mara: eigene Anfrage ohne KI-Felder, Liste ohne Einordnung, Klassifikationsfilter 403', async () => {
    const d = await beide(mara, 'GET', (id) => `/anfragen/${id}`, 'getAnfrage');
    for (const feld of ['triage', 'entscheidungen', 'verlauf', 'geoeffnetVon']) {
      expect(d.body).not.toHaveProperty(feld);
    }
    await beide(mara, 'GET', () => '/anfragen?rechtsgebiet=vergaberecht', 'listAnfragen');
    const res = await sb(mara, 'GET', '/anfragen');
    const { eintraege } = (await expectContract(res, 'listAnfragen')) as {
      eintraege: Record<string, unknown>[];
    };
    const eigener = eintraege.find((e) => e.id === ids.supabase);
    expect(Object.keys(eigener ?? {}).sort()).toEqual([
      'betreff',
      'erstelltAm',
      'id',
      'nummer',
      'status',
      'unternehmen',
    ]);
  });

  it('Sven darf nicht weiterleiten (403); Paula leitet an Sven weiter (201)', async () => {
    const weiter = { aktion: 'weiterleiten', an: sven.id };
    const pfad = (id: string) => `/anfragen/${id}/entscheidungen`;
    expect((await beide(sven, 'POST', pfad, 'createEntscheidung', weiter)).status).toBe(403);
    const { status, body } = await beide(paula, 'POST', pfad, 'createEntscheidung', weiter);
    expect(status).toBe(201);
    expect(body).toMatchObject({ status: 'weitergeleitet', zugewiesenAn: { id: sven.id } });
    expect(body.entscheidungen?.[0]).toMatchObject({
      vorher: { rechtsgebiet: 'vergaberecht', dringlichkeit: 'mittel' },
    });
    expect(body.verlauf?.at(-1)?.text).toBe('Weitergeleitet an Sven Sachbearbeiter');
  });

  it('danach: zweite Entscheidung 409, neue Triage 409, erneutes Öffnen ändert nichts', async () => {
    const zweite = await beide(
      sven,
      'POST',
      (id) => `/anfragen/${id}/entscheidungen`,
      'createEntscheidung',
      { aktion: 'annehmen' },
    );
    expect(zweite.status).toBe(409);
    expect(zweite.body).toMatchObject({ detail: 'Diese Anfrage ist bereits entschieden.' });
    expect(
      (await beide(sven, 'POST', (id) => `/anfragen/${id}/triage`, 'startTriage')).status,
    ).toBe(409);
    const offen = await beide(sven, 'POST', (id) => `/anfragen/${id}/oeffnen`, 'openAnfrage');
    expect(offen.body.status).toBe('weitergeleitet');
  });

  it('Kanzlei-Liste: Zeile mit Einordnung und Personen, auch über Filter', async () => {
    const zeile = async (app: TestApp, token: string, id: string, query: string) => {
      const res = await anfrageAn(app, token, 'GET', `/anfragen${query}`);
      const { eintraege } = (await expectContract(res, 'listAnfragen')) as {
        eintraege: { id: string }[];
      };
      return normalisiere(eintraege.find((e) => e.id === id));
    };
    for (const query of [
      '',
      '?status=weitergeleitet',
      '?rechtsgebiet=vergaberecht&dringlichkeit=mittel',
    ]) {
      const sup = await zeile(supabase, tokens.sachbearbeitung, ids.supabase, query);
      expect(sup, query).toBeDefined();
      expect(sup).toEqual(await zeile(memory, `demo:${sven.id}`, ids.memory, query));
    }
    expect(
      await zeile(supabase, tokens.sachbearbeitung, ids.supabase, '?status=neu'),
    ).toBeUndefined();
  });

  it('Paula exportiert: die weitergeleitete Anfrage fehlt, in beiden Speichern gleich', async () => {
    const mem = await anfrageAn(memory, `demo:${paula.id}`, 'GET', '/training/export');
    const sup = await sb(paula, 'GET', '/training/export');
    expect(sup.status).toBe(200);
    const memZeilen = exportZeilen(
      (await expectContract(mem, 'exportTraining')) as string,
      ids.memory,
    );
    const supZeilen = exportZeilen(
      (await expectContract(sup, 'exportTraining')) as string,
      ids.supabase,
    );
    // Weiterleiten bestätigt keine Einordnung: keine Zeile.
    expect(supZeilen).toEqual([]);
    expect(supZeilen).toEqual(memZeilen);
  });

  it('Personen der Kanzlei (Paula) und /api/me mit Unternehmen (Mara) wie in der Demo', async () => {
    const personen = await beide(paula, 'GET', () => '/personen', 'listPersonen');
    expect(personen.status).toBe(200);
    expect((await beide(sven, 'GET', () => '/personen', 'listPersonen')).status).toBe(403);
    const me = await beide(mara, 'GET', () => '/me', 'getMe');
    expect(me.body).toMatchObject({ unternehmen: 'Musterwerke GmbH' });
  });
});

describe('Beschädigte Triage in der Datenbank', () => {
  it('direkt eingefügt mit falscher Form: Eingang und Detail laufen, die Triage gilt als ungültig', async () => {
    const { data } = await admin
      .from('anfragen')
      .insert({
        mandant_id: erika.id,
        betreff: 'Kaputte Triage',
        text: beispiel('kuendigung').text,
      })
      .select('id')
      .single();
    angelegt.push(data!.id);
    const { error } = await admin.from('triagen').insert({
      anfrage_id: data!.id,
      gueltig: true,
      // Besteht die grobe Prüfung der Datenbank (Werte des Vertrags), nicht das Schema der App.
      ergebnis: { antwort: { rechtsgebiet: 'arbeitsrecht', dringlichkeit: 'hoch' } },
      treffer: [{ passage: 'kaputt' }],
      pruefungen: {},
      modell: 'x',
      herkunft: 'live',
      versuche: 1,
    });
    expect(error).toBeNull();
    const liste = await sb(sven, 'GET', '/anfragen');
    expect(liste.status).toBe(200);
    const { eintraege } = (await expectContract(liste, 'listAnfragen')) as {
      eintraege: { id: string; kiStatus?: string; rechtsgebiet?: string }[];
    };
    const zeile = eintraege.find((e) => e.id === data!.id);
    expect(zeile).toMatchObject({ kiStatus: 'ungueltig' });
    expect(zeile).not.toHaveProperty('rechtsgebiet');
    const d = await sb(sven, 'GET', `/anfragen/${data!.id}`);
    expect(d.status).toBe(200);
    const detail = (await expectContract(d, 'getAnfrage')) as AnfrageDetail;
    expect(detail.triage).toMatchObject({
      gueltig: false,
      fehler: ['Die gespeicherte Triage hat ein ungültiges Format.'],
      treffer: [],
      versuche: 1,
    });
  });
});

describe('Rechte und Konflikte über Supabase', () => {
  async function anlegen(user: User = mara) {
    const res = await sb(user, 'POST', '/anfragen', beispiel('kuendigung'));
    expect(res.status, await res.clone().text()).toBe(201);
    const body = (await expectContract(res, 'createAnfrage')) as AnfrageDetail;
    angelegt.push(body.id);
    return body;
  }

  it('Mara: fremde Anfrage 404 (wie unbekannt), eigene 200', async () => {
    const { data } = await admin
      .from('anfragen')
      .insert({
        mandant_id: erika.id,
        betreff: 'Fremde Anfrage',
        text: beispiel('kuendigung').text,
      })
      .select('id')
      .single();
    angelegt.push(data!.id);
    const fremd = await sb(mara, 'GET', `/anfragen/${data!.id}`);
    expect(fremd.status).toBe(404);
    await expectContract(fremd, 'getAnfrage');
    expect((await sb(sven, 'GET', `/anfragen/${data!.id}`)).status).toBe(200);
    const eigene = await anlegen();
    expect((await sb(mara, 'GET', `/anfragen/${eigene.id}`)).status).toBe(200);
  });

  it('zwei gleichzeitige Entscheidungen: eine 201, eine 409', async () => {
    const a = await anlegen();
    const pfad = `/anfragen/${a.id}/entscheidungen`;
    const antworten = await Promise.all([
      sb(sven, 'POST', pfad, { aktion: 'annehmen' }),
      sb(paula, 'POST', pfad, { aktion: 'ablehnen', begruendung: 'Kein Mandat.' }),
    ]);
    expect(antworten.map((r) => r.status).sort()).toEqual([201, 409]);
    for (const r of antworten) await expectContract(r, 'createEntscheidung');
    const { count } = await admin
      .from('entscheidungen')
      .select('*', { count: 'exact', head: true })
      .eq('anfrage_id', a.id);
    expect(count).toBe(1);
  });

  it('ohne KI: startTriage 503, die Anfrage bleibt ohne Triage', async () => {
    const ohneKi = createApp({
      auth: createSupabaseAuth(options),
      stores: createSupabaseStores(options),
    });
    const a = await anlegen();
    const res = await anfrageAn(ohneKi, tokens.sachbearbeitung, 'POST', `/anfragen/${a.id}/triage`);
    expect(res.status).toBe(503);
    await expectContract(res, 'startTriage');
  });

  it('ohne KI-Dienst: startTriage 503, auch mit KI (die Kanzlei schreibt nie selbst)', async () => {
    const ohneDienst = createApp({
      auth: createSupabaseAuth(options),
      stores: createSupabaseStores(options),
      ai: ki,
      retriever: await wissensSuche(),
      heute: () => DEMO_STICHTAG,
    });
    const a = await anlegen();
    const vorher = await admin
      .from('triagen')
      .select('*', { count: 'exact', head: true })
      .eq('anfrage_id', a.id);
    const res = await anfrageAn(
      ohneDienst,
      tokens.sachbearbeitung,
      'POST',
      `/anfragen/${a.id}/triage`,
    );
    expect(res.status).toBe(503);
    await expectContract(res, 'startTriage');
    const nachher = await admin
      .from('triagen')
      .select('*', { count: 'exact', head: true })
      .eq('anfrage_id', a.id);
    expect(nachher.count).toBe(vorher.count);
  });

  it('KI-Dienst mit Maras Token: RLS lehnt ab, die Anfrage bleibt ohne Triage gespeichert', async () => {
    const fehler = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const falsch = createApp({
        auth: createSupabaseAuth(options),
        stores: createSupabaseStores(options),
        kiDienst: createSupabaseKiDienst(options, async () => tokens.mandant),
        ai: ki,
        retriever: await wissensSuche(),
        heute: () => DEMO_STICHTAG,
      });
      const res = await anfrageAn(
        falsch,
        tokens.mandant,
        'POST',
        '/anfragen',
        beispiel('rueckruf'),
      );
      expect(res.status).toBe(201);
      const body = (await expectContract(res, 'createAnfrage')) as AnfrageDetail;
      angelegt.push(body.id);
      expect(fehler).toHaveBeenCalledWith(
        'Triage beim Anlegen fehlgeschlagen, die Anfrage ist gespeichert:',
        expect.any(Error),
      );
      const d = await sb(sven, 'GET', `/anfragen/${body.id}`);
      const detail = (await expectContract(d, 'getAnfrage')) as AnfrageDetail;
      expect(detail).not.toHaveProperty('triage');
      expect(detail.verlauf?.map((v) => v.art)).toEqual(['eingegangen']);
    } finally {
      fehler.mockRestore();
    }
  });
});

describe('Supabase-Speicher direkt (Fehler wie im Memory-Store)', () => {
  const ctx = { now: () => new Date() };
  const stores = createSupabaseStores(options);
  const speicher = (user: typeof mara) => stores(user, tokenVon[user.id]!, ctx);
  const kiDienst = createSupabaseKiDienst(options, async () => tokens.kiDienst)(ctx);
  const ergebnis: TriageErgebnis = {
    gueltig: false,
    fehler: ['Anbieter nicht erreichbar'],
    treffer: [],
    modell: 'claude',
    herkunft: 'live',
    versuche: 2,
    pruefungen: {
      formatGueltig: false,
      zitate: { woertlich: 0, gesamt: 0 },
      quellen: { ausSuche: 0, gesamt: 0 },
    },
  };

  async function neueAnfrage() {
    const row = await speicher(mara).anfragen.create(mara.id, {
      betreff: 'Direkt angelegt',
      text: 'Ein Anliegen mit genug Text für die Prüfung.',
      unternehmen: null,
    });
    angelegt.push(row.id);
    return row;
  }

  it('verbotene Wege werfen wie im Memory-Store, bevor die Datenbank gefragt wird', async () => {
    const a = await neueAnfrage();
    await expect(
      speicher(mara).anfragen.create(erika.id, { betreff: 'abc', text: 'x'.repeat(20) }),
    ).rejects.toThrow('Keine Berechtigung im Speicher: Anfrage für eine andere Person anlegen.');
    await expect(speicher(mara).anfragen.oeffnen(a.id, mara.id)).rejects.toThrow(
      'Keine Berechtigung im Speicher: Anfrage öffnen.',
    );
    await expect(speicher(sven).anfragen.oeffnen(a.id, paula.id)).rejects.toThrow(
      'Keine Berechtigung im Speicher: Anfrage öffnen.',
    );
    // Triagen schreibt nur der KI-Dienst: Der Speicher hat dafür gar keinen Weg.
    expect(Object.keys(speicher(sven).triagen)).toEqual(['current']);
    const basis = {
      anfrageId: a.id,
      rechtsgebiet: null,
      dringlichkeit: null,
      begruendung: null,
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
        entschiedenVon: paula.id,
      }),
    ).rejects.toThrow('Keine Berechtigung im Speicher: Entscheidung „annehmen“.');
  });

  it('Mara liest weder Triage noch Entscheidungen noch Verlauf, Personen nur sich selbst', async () => {
    const a = await neueAnfrage();
    await kiDienst.speichereTriage(a.id, ergebnis);
    const m = speicher(mara);
    expect(await m.triagen.current(a.id)).toBeNull();
    expect(await m.entscheidungen.list(a.id)).toEqual([]);
    expect(await m.entscheidungen.listAll()).toEqual([]);
    expect(await m.verlauf.list(a.id)).toEqual([]);
    expect(await m.personen.list()).toEqual([
      { id: mara.id, name: mara.name, rolle: 'mandant', unternehmen: 'Musterwerke GmbH' },
    ]);
    expect(await m.personen.get(sven.id)).toBeNull();
    expect(await m.anfragen.get('keine-uuid')).toBeNull();
  });

  it('KI-Dienst: Triage gespeichert wie übergeben; nach der Entscheidung KonfliktError', async () => {
    const a = await neueAnfrage();
    const row = await kiDienst.speichereTriage(a.id, ergebnis);
    expect(row).toMatchObject({ ...ergebnis, anfrageId: a.id });
    const gespeichert = await speicher(sven).triagen.current(a.id);
    expect(gespeichert).toEqual({
      ...ergebnis,
      id: row.id,
      anfrageId: a.id,
      erstelltAm: expect.any(String),
    });
    await speicher(sven).entscheidungen.create({
      anfrageId: a.id,
      aktion: 'ablehnen',
      rechtsgebiet: null,
      dringlichkeit: null,
      begruendung: 'Kein Mandat.',
      an: null,
      entschiedenVon: sven.id,
    });
    await expect(kiDienst.speichereTriage(a.id, ergebnis)).rejects.toBeInstanceOf(KonfliktError);
  });

  it('Bearbeitung (geöffnet von, weitergeleitet an): Kanzlei liest sie, Mara auch für die eigene nicht', async () => {
    const a = await neueAnfrage();
    expect(await speicher(sven).anfragen.oeffnen(a.id, sven.id)).toMatchObject({
      status: 'in_pruefung',
      geoeffnetVon: sven.id,
      zugewiesenAn: null,
    });
    await speicher(paula).entscheidungen.create({
      anfrageId: a.id,
      aktion: 'weiterleiten',
      rechtsgebiet: null,
      dringlichkeit: null,
      begruendung: null,
      an: sven.id,
      entschiedenVon: paula.id,
    });
    const bearbeitung = { geoeffnetVon: sven.id, zugewiesenAn: sven.id };
    expect(await speicher(paula).anfragen.get(a.id)).toMatchObject(bearbeitung);
    expect(await speicher(sven).anfragen.list({ alle: true, mandantId: sven.id })).toContainEqual(
      expect.objectContaining({ id: a.id, ...bearbeitung }),
    );
    const ohne = { geoeffnetVon: null, zugewiesenAn: null };
    expect(await speicher(mara).anfragen.get(a.id)).toMatchObject({
      status: 'weitergeleitet',
      ...ohne,
    });
    expect(await speicher(mara).anfragen.list({ alle: false, mandantId: mara.id })).toContainEqual(
      expect.objectContaining({ id: a.id, ...ohne }),
    );
  });

  it('Entscheidung: fehlende Werte und vorher aus derselben (neuesten) Triage, wie im Memory-Store', async () => {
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
    const a = await neueAnfrage();
    await kiDienst.speichereTriage(a.id, gueltig);
    const row = await speicher(sven).entscheidungen.create({
      anfrageId: a.id,
      aktion: 'korrigieren',
      rechtsgebiet: null,
      dringlichkeit: 'niedrig',
      begruendung: null,
      an: null,
      entschiedenVon: sven.id,
    });
    const vorschlag = { rechtsgebiet: 'vergaberecht', dringlichkeit: 'hoch' };
    expect(row).toMatchObject({
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'niedrig',
      vorher: vorschlag,
    });
    const b = await neueAnfrage();
    await kiDienst.speichereTriage(b.id, gueltig);
    await expect(
      speicher(sven).entscheidungen.create({
        anfrageId: b.id,
        aktion: 'korrigieren',
        rechtsgebiet: null,
        dringlichkeit: null,
        begruendung: null,
        an: null,
        entschiedenVon: sven.id,
      }),
    ).rejects.toThrow(/korrigieren/);
  });

  it('unbekannte Anfrage: Fehler beim Speichern der Triage, null beim Öffnen', async () => {
    const unbekannt = crypto.randomUUID();
    await expect(kiDienst.speichereTriage(unbekannt, ergebnis)).rejects.toThrow(
      `Anfrage ${unbekannt} nicht gefunden.`,
    );
    expect(await speicher(sven).anfragen.oeffnen(unbekannt, sven.id)).toBeNull();
  });
});
