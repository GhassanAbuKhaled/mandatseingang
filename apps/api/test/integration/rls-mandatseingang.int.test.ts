import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { BEISPIEL_MANDANTEN } from '../../src/domain/beispiele.ts';
import { personenIndex, verlaufText } from '../../src/domain/mapper.ts';
import type { PersonRow, VerlaufRow } from '../../src/domain/types.ts';
import { mara, paula, sven } from '../helpers.ts';
import { adminClient, anonClient, TEST_USERS, userClient } from './supabase.ts';

// Die Datenbank allein muss schützen, auch bei direktem Zugriff über PostgREST mit gültigem Token:
// Mandant:innen lesen weder Triage noch Entscheidungen, Bearbeitung oder Verlauf und ändern keinen
// Status; nur der KI-Dienst fügt Triagen ein, nur für offene Anfragen; den Verlauf schreiben nur
// Trigger. Wer abgelehnt wird, löst keine Arbeit der Trigger aus (Sperre, Suche, Nummer) und
// erfährt nichts über fremde Anfragen (immer 42501, nie „nicht gefunden“ oder „entschieden“).
const tokens = inject('supabaseTokens');
const admin = adminClient();
const als = {
  mara: userClient(tokens.mandant),
  sven: userClient(tokens.sachbearbeitung),
  paula: userClient(tokens.partner),
  kiDienst: userClient(tokens.kiDienst),
  ohneRolle: userClient(tokens.ohneRolle),
  anon: anonClient(),
};
const erika = BEISPIEL_MANDANTEN[0]!;
const KONFLIKT = 'PT409';
const KEIN_RECHT = '42501';
const TABELLEN = [
  'personen',
  'anfragen',
  'anfragen_bearbeitung',
  'triagen',
  'entscheidungen',
  'verlauf',
] as const;

const angelegt: string[] = [];
afterAll(async () => {
  // Triagen, Entscheidungen und Verlauf hängen mit `on delete cascade` an der Anfrage.
  if (angelegt.length > 0) await admin.from('anfragen').delete().in('id', angelegt);
});

const TEXT = 'Ein Anliegen mit genug Text für die Prüfung der Mindestlänge.';

interface AnfrageDb {
  id: string;
  nummer: string;
  mandant_id: string;
  status: string;
}

/** Anfrage mit dem geheimen Schlüssel anlegen (Trigger laufen wie bei jeder Einfügung). */
async function anfrageFuer(mandantId: string, betreff = 'Testanfrage RLS'): Promise<AnfrageDb> {
  const { data, error } = await admin
    .from('anfragen')
    .insert({ mandant_id: mandantId, betreff, text: TEXT })
    .select()
    .single();
  expect(error).toBeNull();
  angelegt.push(data!.id);
  return data as AnfrageDb;
}

/** Zeile für `triagen`, wie sie der Speicher schreibt. */
function triageZeile(anfrageId: string, gueltig = true) {
  const pruefungen = {
    formatGueltig: gueltig,
    zitate: { woertlich: 0, gesamt: 0 },
    quellen: { ausSuche: 0, gesamt: 0 },
  };
  return {
    anfrage_id: anfrageId,
    ergebnis: gueltig
      ? {
          antwort: {
            rechtsgebiet: 'vergaberecht',
            dringlichkeit: 'hoch',
            dringlichkeitGrund: 'Frist läuft.',
            zusammenfassung: 'Zusammenfassung.',
            fristen: [],
            offeneFragen: [],
            quellen: [],
          },
        }
      : { fehler: ['Anbieter nicht erreichbar'] },
    treffer: [],
    pruefungen,
    gueltig,
    modell: 'regelbasiert',
    herkunft: 'regelbasiert',
    versuche: 1,
  };
}

async function anfrageDb(id: string): Promise<AnfrageDb> {
  const { data, error } = await admin.from('anfragen').select().eq('id', id).single();
  expect(error).toBeNull();
  return data as AnfrageDb;
}

async function bearbeitungDb(anfrageId: string) {
  const { data, error } = await admin
    .from('anfragen_bearbeitung')
    .select('geoeffnet_von, zugewiesen_an')
    .eq('anfrage_id', anfrageId)
    .single();
  expect(error).toBeNull();
  return data as { geoeffnet_von: string | null; zugewiesen_an: string | null };
}

const nr = (x: AnfrageDb) => Number(x.nummer.slice(-4));

interface VerlaufDb {
  art: VerlaufRow['art'];
  text: string;
  person_id: string | null;
  quellen: number | null;
  gueltig: boolean | null;
  aktion: string | null;
  an: string | null;
}

async function verlaufDb(anfrageId: string): Promise<VerlaufDb[]> {
  const { data, error } = await admin
    .from('verlauf')
    .select('art, text, person_id, quellen, gueltig, aktion, an')
    .eq('anfrage_id', anfrageId)
    .order('zeit')
    .order('lfd');
  expect(error).toBeNull();
  return data as VerlaufDb[];
}

async function anzahl(tabelle: (typeof TABELLEN)[number], anfrageId: string) {
  const spalte = tabelle === 'anfragen' ? 'id' : 'anfrage_id';
  const { count, error } = await admin
    .from(tabelle)
    .select('*', { count: 'exact', head: true })
    .eq(spalte, anfrageId);
  expect(error).toBeNull();
  return count;
}

/** Liest als Benutzer; ein Fehler (z. B. fehlendes Recht) zählt wie „nichts gesehen“. */
async function sieht(client: SupabaseClient, tabelle: string, spalte?: string, wert?: string) {
  const query = client.from(tabelle).select('*');
  const { data } = await (spalte && wert ? query.eq(spalte, wert) : query);
  return (data ?? []) as Record<string, unknown>[];
}

/** `ergebnis` eines gültigen Vorschlags mit geänderten Feldern der Antwort. */
function mitAntwort(felder: Record<string, unknown>) {
  const { ergebnis } = triageZeile('x', true) as { ergebnis: { antwort: object } };
  return { antwort: { ...ergebnis.antwort, ...felder } };
}

function entscheidung(anfrageId: string, von: string, extra: Record<string, unknown> = {}) {
  return { anfrage_id: anfrageId, aktion: 'annehmen', entschieden_von: von, ...extra };
}

describe('anfragen', () => {
  it('Mara legt eine eigene Anfrage an: Status neu, fortlaufende Nummer, Verlauf „eingegangen“', async () => {
    const { data, error } = await als.mara
      .from('anfragen')
      .insert({ mandant_id: mara.id, betreff: 'Eigene Anfrage', text: TEXT, unternehmen: 'X' })
      .select()
      .single();
    expect(error).toBeNull();
    angelegt.push(data!.id);
    expect(data).toMatchObject({ mandant_id: mara.id, status: 'neu' });
    // Bearbeitung (geöffnet von, weitergeleitet an) steht nicht in ihrer Zeile.
    expect(Object.keys(data!)).not.toEqual(expect.arrayContaining(['geoeffnet_von']));
    expect(Object.keys(data!)).not.toEqual(expect.arrayContaining(['zugewiesen_an']));
    expect(data!.nummer).toMatch(/^A-\d{4}-\d{4}$/);
    expect(await verlaufDb(data!.id)).toEqual([
      expect.objectContaining({
        art: 'eingegangen',
        text: 'Anfrage eingegangen',
        person_id: mara.id,
      }),
    ]);
  });

  it('Nummern laufen fort; Jahr der Nummer = Eingangsjahr in Berlin', async () => {
    const a = await anfrageFuer(mara.id);
    const b = await anfrageFuer(mara.id);
    expect(nr(b)).toBe(nr(a) + 1);
    const { data } = await admin.from('anfragen').select('erstellt_am').eq('id', a.id).single();
    const jahr = new Intl.DateTimeFormat('de-DE', {
      timeZone: 'Europe/Berlin',
      year: 'numeric',
    }).format(new Date(data!.erstellt_am as string));
    expect(a.nummer.slice(2, 6)).toBe(jahr);
  });

  it.each([
    ['für eine andere Person', { mandant_id: erika.id }],
    ['mit anderem Status', { status: 'angenommen' }],
    ['mit eigener Nummer', { nummer: 'A-2026-9999' }],
    ['mit eigenem Eingangsdatum', { erstellt_am: '2020-01-01T00:00:00Z' }],
  ])('Mara legt keine Anfrage %s an', async (_, extra) => {
    const { error } = await als.mara
      .from('anfragen')
      .insert({ mandant_id: mara.id, betreff: 'Fälschung', text: TEXT, ...extra });
    expect(error).not.toBeNull();
  });

  it('Kanzlei, KI-Dienst, ohne Rolle und anon legen keine Anfragen an', async () => {
    for (const client of [als.sven, als.paula, als.kiDienst, als.ohneRolle, als.anon]) {
      const { error } = await client
        .from('anfragen')
        .insert({ mandant_id: mara.id, betreff: 'Fremd angelegt', text: TEXT });
      expect(error).not.toBeNull();
    }
  });

  it('abgelehnte Versuche ziehen keine Nummer (der Trigger prüft vor nextval)', async () => {
    const a = await anfrageFuer(mara.id);
    const versuche: [SupabaseClient, string][] = [
      [als.sven, mara.id],
      [als.paula, mara.id],
      [als.kiDienst, mara.id],
      [als.ohneRolle, mara.id],
      [als.mara, erika.id],
    ];
    for (const [client, mandantId] of versuche) {
      const { error } = await client
        .from('anfragen')
        .insert({ mandant_id: mandantId, betreff: 'Nummer ziehen', text: TEXT });
      expect(error?.code).toBe(KEIN_RECHT);
    }
    const b = await anfrageFuer(mara.id);
    expect(nr(b)).toBe(nr(a) + 1);
  });

  it('Nummern haben genau vier Stellen (wie im Vertrag), auch beim Ändern mit dem Schlüssel', async () => {
    const a = await anfrageFuer(mara.id);
    const { error } = await admin
      .from('anfragen')
      .update({ nummer: `${a.nummer.slice(0, 7)}12345` })
      .eq('id', a.id);
    expect(error?.code).toBe('23514');
  });

  it('Mara legt keine Anfrage nur aus Leerzeichen an (Betreff, Text), auch nicht über PostgREST', async () => {
    for (const werte of [
      { betreff: '     ', text: TEXT },
      { betreff: 'Gültiger Betreff', text: ' '.repeat(30) },
      { betreff: 'Gültiger Betreff', text: `kurz${' '.repeat(30)}` },
      { betreff: 'Gültiger Betreff', text: '\n\t'.repeat(15) },
      { betreff: '\n\nab\n\n', text: TEXT },
    ]) {
      const { error } = await als.mara.from('anfragen').insert(werte);
      expect(error?.code).toBe('23514');
    }
  });

  it('Mara sieht nur eigene Anfragen, die Kanzlei alle, sonst niemand etwas', async () => {
    const fremd = await anfrageFuer(erika.id);
    const eigene = await anfrageFuer(mara.id);
    const maras = await sieht(als.mara, 'anfragen');
    expect(maras.map((a) => a.id)).toContain(eigene.id);
    expect(maras.every((a) => a.mandant_id === mara.id)).toBe(true);
    expect(await sieht(als.mara, 'anfragen', 'id', fremd.id)).toEqual([]);
    expect(await sieht(als.sven, 'anfragen', 'id', fremd.id)).toHaveLength(1);
    expect(await sieht(als.paula, 'anfragen', 'id', eigene.id)).toHaveLength(1);
    for (const client of [als.kiDienst, als.ohneRolle, als.anon]) {
      expect(await sieht(client, 'anfragen')).toEqual([]);
    }
  });

  it('niemand ändert oder löscht Anfragen direkt (Status nur über Funktion und Trigger)', async () => {
    const a = await anfrageFuer(mara.id);
    for (const client of [als.mara, als.sven, als.paula, als.kiDienst]) {
      await client.from('anfragen').update({ status: 'angenommen' }).eq('id', a.id);
      await client.from('anfragen').delete().eq('id', a.id);
    }
    expect(await anfrageDb(a.id)).toMatchObject({ status: 'neu' });
  });
});

describe('anfragen_bearbeitung (geöffnet von, weitergeleitet an)', () => {
  it('jede Anfrage hat genau eine Zeile; nur die Kanzlei liest sie, Mara auch für die eigene nicht', async () => {
    const a = await anfrageFuer(mara.id);
    await als.sven.rpc('anfrage_oeffnen', { p_id: a.id });
    await als.paula
      .from('entscheidungen')
      .insert(entscheidung(a.id, paula.id, { aktion: 'weiterleiten', an: sven.id }));
    expect(await anzahl('anfragen_bearbeitung', a.id)).toBe(1);
    expect(await bearbeitungDb(a.id)).toEqual({ geoeffnet_von: sven.id, zugewiesen_an: sven.id });
    expect(await sieht(als.mara, 'anfragen_bearbeitung')).toEqual([]);
    expect(await sieht(als.mara, 'anfragen_bearbeitung', 'anfrage_id', a.id)).toEqual([]);
    // Auch eingebettet nicht: Ihre Anfrage kommt ohne Bearbeitung.
    const { data: eigene } = await als.mara
      .from('anfragen')
      .select('*, anfragen_bearbeitung(*)')
      .eq('id', a.id)
      .single();
    expect(eigene).toMatchObject({ id: a.id, status: 'weitergeleitet' });
    expect([eigene!.anfragen_bearbeitung].flat().filter(Boolean)).toEqual([]);
    for (const client of [als.sven, als.paula]) {
      expect(await sieht(client, 'anfragen_bearbeitung', 'anfrage_id', a.id)).toEqual([
        { anfrage_id: a.id, geoeffnet_von: sven.id, zugewiesen_an: sven.id },
      ]);
    }
    for (const client of [als.kiDienst, als.ohneRolle, als.anon]) {
      expect(await sieht(client, 'anfragen_bearbeitung')).toEqual([]);
    }
  });

  it('niemand schreibt, ändert oder löscht sie direkt (nur Trigger und anfrage_oeffnen)', async () => {
    const a = await anfrageFuer(mara.id);
    const b = await anfrageFuer(mara.id);
    await admin.from('anfragen_bearbeitung').delete().eq('anfrage_id', b.id);
    for (const client of [als.mara, als.sven, als.paula, als.kiDienst, als.anon]) {
      const neu = await client
        .from('anfragen_bearbeitung')
        .insert({ anfrage_id: b.id, zugewiesen_an: sven.id });
      expect(neu.error).not.toBeNull();
      await client
        .from('anfragen_bearbeitung')
        .update({ zugewiesen_an: paula.id, geoeffnet_von: paula.id })
        .eq('anfrage_id', a.id);
      await client.from('anfragen_bearbeitung').delete().eq('anfrage_id', a.id);
    }
    expect(await bearbeitungDb(a.id)).toEqual({ geoeffnet_von: null, zugewiesen_an: null });
    expect(await anzahl('anfragen_bearbeitung', b.id)).toBe(0);
  });
});

describe('triagen', () => {
  it('Mara sieht keine Triage, auch nicht zur eigenen Anfrage; die Kanzlei schon', async () => {
    const a = await anfrageFuer(mara.id);
    expect((await admin.from('triagen').insert(triageZeile(a.id))).error).toBeNull();
    expect(await sieht(als.mara, 'triagen', 'anfrage_id', a.id)).toEqual([]);
    expect(await sieht(als.sven, 'triagen', 'anfrage_id', a.id)).toHaveLength(1);
    expect(await sieht(als.paula, 'triagen', 'anfrage_id', a.id)).toHaveLength(1);
  });

  it('Mara fügt keine Triage ein, auch nicht für die eigene Anfrage', async () => {
    const a = await anfrageFuer(mara.id);
    const { error } = await als.mara.from('triagen').insert(triageZeile(a.id));
    expect(error).not.toBeNull();
    expect(await anzahl('triagen', a.id)).toBe(0);
  });

  it('die Kanzlei fügt keine Triage ein, auch nicht für offene Anfragen: nur der KI-Dienst', async () => {
    const a = await anfrageFuer(mara.id);
    for (const client of [als.sven, als.paula, als.ohneRolle]) {
      const { error } = await client.from('triagen').insert(triageZeile(a.id));
      expect(error?.code).toBe(KEIN_RECHT);
      const mitLive = await client
        .from('triagen')
        .insert({ ...triageZeile(a.id), herkunft: 'live', modell: 'claude' });
      expect(mitLive.error?.code).toBe(KEIN_RECHT);
    }
    expect(await anzahl('triagen', a.id)).toBe(0);
    expect(await verlaufDb(a.id)).toHaveLength(1);
  });

  it('eine Triage lässt den Status neu und schreibt den Verlauf mit dem Text des Mappers', async () => {
    const a = await anfrageFuer(mara.id);
    const { error } = await als.kiDienst
      .from('triagen')
      .insert({ ...triageZeile(a.id, false), treffer: [{}] });
    expect(error).toBeNull();
    expect((await anfrageDb(a.id)).status).toBe('neu');
    const verlauf = await verlaufDb(a.id);
    expect(verlauf.map((v) => v.art)).toEqual(['eingegangen', 'triage']);
    expect(verlauf[1]).toMatchObject({
      person_id: null,
      quellen: 1,
      gueltig: false,
      text: 'KI-Triage erstellt · 1 Quelle gefunden, KI-Vorschlag nicht verwendbar',
    });
  });

  it('der KI-Dienst fügt eine Triage für eine offene Anfrage ein, ohne sie lesen zu können', async () => {
    const a = await anfrageFuer(mara.id);
    const { error } = await als.kiDienst
      .from('triagen')
      .insert({ id: crypto.randomUUID(), ...triageZeile(a.id) });
    expect(error).toBeNull();
    expect(await anzahl('triagen', a.id)).toBe(1);
    expect(await sieht(als.kiDienst, 'triagen', 'anfrage_id', a.id)).toEqual([]);
  });

  it('keine Triage für eine entschiedene Anfrage: KI-Dienst 409, alle anderen 42501', async () => {
    const a = await anfrageFuer(mara.id);
    expect(
      (await als.sven.from('entscheidungen').insert(entscheidung(a.id, sven.id))).error,
    ).toBeNull();
    const { error } = await als.kiDienst.from('triagen').insert(triageZeile(a.id));
    expect(error?.code).toBe(KONFLIKT);
    expect(error?.message).toBe('Diese Anfrage ist bereits entschieden.');
    for (const client of [als.sven, als.paula, als.mara]) {
      expect((await client.from('triagen').insert(triageZeile(a.id))).error?.code).toBe(KEIN_RECHT);
    }
    expect(await anzahl('triagen', a.id)).toBe(0);
  });

  it('kein Orakel: Wer nicht einfügen darf, erfährt nichts über Existenz oder Status', async () => {
    const entschieden = await anfrageFuer(erika.id);
    await als.sven.from('entscheidungen').insert(entscheidung(entschieden.id, sven.id));
    const unbekannt = crypto.randomUUID();
    for (const client of [als.mara, als.sven, als.ohneRolle]) {
      for (const id of [unbekannt, entschieden.id]) {
        const { error } = await client.from('triagen').insert(triageZeile(id));
        expect(error?.code).toBe(KEIN_RECHT);
      }
    }
    for (const id of [unbekannt, entschieden.id]) {
      const { error } = await als.mara.from('entscheidungen').insert(entscheidung(id, mara.id));
      expect(error?.code).toBe(KEIN_RECHT);
    }
    // Sven darf entscheiden, aber nicht weiterleiten: auch hier 42501 vor jeder Suche.
    const weiter = { aktion: 'weiterleiten', an: paula.id };
    for (const id of [unbekannt, entschieden.id]) {
      const { error } = await als.sven
        .from('entscheidungen')
        .insert(entscheidung(id, sven.id, weiter));
      expect(error?.code).toBe(KEIN_RECHT);
    }
    // Der KI-Dienst darf: Er bekommt die fachliche Antwort.
    const kiUnbekannt = await als.kiDienst.from('triagen').insert(triageZeile(unbekannt));
    expect(kiUnbekannt.error?.code).toBe('P0002');
  });

  it('keine Triage, wenn der Status nicht mehr offen ist (auch ohne Entscheidung)', async () => {
    const a = await anfrageFuer(mara.id);
    await admin.from('anfragen').update({ status: 'abgelehnt' }).eq('id', a.id);
    const { error } = await als.kiDienst.from('triagen').insert(triageZeile(a.id));
    expect(error?.code).toBe(KONFLIKT);
  });

  it('Zeitstempel setzt die Datenbank, ändern oder löschen darf niemand', async () => {
    const a = await anfrageFuer(mara.id);
    const gefaelscht = await als.kiDienst
      .from('triagen')
      .insert({ ...triageZeile(a.id), erstellt_am: '2099-01-01T00:00:00Z' });
    expect(gefaelscht.error).not.toBeNull();
    expect((await admin.from('triagen').insert(triageZeile(a.id))).error).toBeNull();
    for (const client of [als.sven, als.paula, als.kiDienst, als.mara]) {
      await client.from('triagen').update({ gueltig: false }).eq('anfrage_id', a.id);
      await client.from('triagen').delete().eq('anfrage_id', a.id);
    }
    const { data } = await admin.from('triagen').select('gueltig').eq('anfrage_id', a.id);
    expect(data).toEqual([{ gueltig: true }]);
  });

  it.each([
    ['gültig ohne Antwort-Objekt', { gueltig: true, ergebnis: 'antwort' }],
    ['gültig mit Fehlerliste', { gueltig: true, ergebnis: { fehler: [] } }],
    ['gültig ohne Modell', { gueltig: true, modell: null }],
    ['ungültig ohne Fehlerliste', { gueltig: false, ergebnis: { antwort: {} } }],
    ['Treffer keine Liste', { treffer: {} }],
    ['unbekannte Herkunft', { herkunft: 'geraten' }],
    [
      'gültig mit unbekanntem Rechtsgebiet',
      { ergebnis: mitAntwort({ rechtsgebiet: 'steuerrecht' }) },
    ],
    ['gültig mit unbekannter Dringlichkeit', { ergebnis: mitAntwort({ dringlichkeit: 'sofort' }) }],
    ['gültig ohne Rechtsgebiet', { ergebnis: mitAntwort({ rechtsgebiet: null }) }],
    ['gültig mit Dringlichkeit als Zahl', { ergebnis: mitAntwort({ dringlichkeit: 1 }) }],
  ])('die Datenbank prüft die Form grob: %s → Fehler', async (_, extra) => {
    const a = await anfrageFuer(mara.id);
    const { error } = await als.kiDienst.from('triagen').insert({ ...triageZeile(a.id), ...extra });
    expect(error?.code).toBe('23514');
    expect(await anzahl('triagen', a.id)).toBe(0);
  });

  it('der KI-Dienst liest nichts, auch nicht Personen', async () => {
    const a = await anfrageFuer(mara.id);
    await admin.from('triagen').insert(triageZeile(a.id));
    for (const tabelle of TABELLEN) {
      expect(await sieht(als.kiDienst, tabelle), tabelle).toEqual([]);
    }
  });
});

describe('anfrage_oeffnen()', () => {
  it('Sven öffnet: in_pruefung, geoeffnet_von Sven, ein Verlaufseintrag; erneut öffnen ändert nichts', async () => {
    const a = await anfrageFuer(mara.id);
    const erst = await als.sven.rpc('anfrage_oeffnen', { p_id: a.id });
    expect(erst.error).toBeNull();
    expect(erst.data).toEqual([expect.objectContaining({ id: a.id, status: 'in_pruefung' })]);
    expect(await bearbeitungDb(a.id)).toEqual({ geoeffnet_von: sven.id, zugewiesen_an: null });
    expect((await als.sven.rpc('anfrage_oeffnen', { p_id: a.id })).error).toBeNull();
    const verlauf = await verlaufDb(a.id);
    expect(verlauf.map((v) => [v.art, v.person_id, v.text])).toEqual([
      ['eingegangen', mara.id, 'Anfrage eingegangen'],
      ['geoeffnet', sven.id, 'Geöffnet'],
    ]);
  });

  it('Paula öffnet danach: geoeffnet_von bleibt Sven, ein Eintrag mehr', async () => {
    const a = await anfrageFuer(mara.id);
    await als.sven.rpc('anfrage_oeffnen', { p_id: a.id });
    await als.paula.rpc('anfrage_oeffnen', { p_id: a.id });
    expect((await bearbeitungDb(a.id)).geoeffnet_von).toBe(sven.id);
    expect((await verlaufDb(a.id)).filter((v) => v.art === 'geoeffnet')).toHaveLength(2);
  });

  it('danach liest die Kanzlei die Bearbeitung eingebettet (so liest der Speicher)', async () => {
    const a = await anfrageFuer(mara.id);
    expect((await als.paula.rpc('anfrage_oeffnen', { p_id: a.id })).error).toBeNull();
    const { data, error } = await als.paula
      .from('anfragen')
      .select('id, status, anfragen_bearbeitung(geoeffnet_von, zugewiesen_an)')
      .eq('id', a.id);
    expect(error).toBeNull();
    expect(data).toEqual([
      {
        id: a.id,
        status: 'in_pruefung',
        anfragen_bearbeitung: { geoeffnet_von: paula.id, zugewiesen_an: null },
      },
    ]);
  });

  it('Mara (auch für die eigene Anfrage), der KI-Dienst, ohne Rolle und anon: Fehler, nichts ändert sich', async () => {
    const a = await anfrageFuer(mara.id);
    for (const client of [als.mara, als.kiDienst, als.ohneRolle, als.anon]) {
      const { data, error } = await client.rpc('anfrage_oeffnen', { p_id: a.id });
      expect(error).not.toBeNull();
      expect(data).toBeNull();
    }
    expect(await anfrageDb(a.id)).toMatchObject({ status: 'neu' });
    expect(await bearbeitungDb(a.id)).toEqual({ geoeffnet_von: null, zugewiesen_an: null });
    expect(await verlaufDb(a.id)).toHaveLength(1);
  });

  it('unbekannte Kennung: leeres Ergebnis', async () => {
    const { data, error } = await als.sven.rpc('anfrage_oeffnen', { p_id: crypto.randomUUID() });
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('eine entschiedene Anfrage bleibt unverändert, ohne neuen Eintrag', async () => {
    const a = await anfrageFuer(mara.id);
    await als.sven.from('entscheidungen').insert(entscheidung(a.id, sven.id));
    const { data } = await als.paula.rpc('anfrage_oeffnen', { p_id: a.id });
    expect(data).toEqual([expect.objectContaining({ status: 'angenommen' })]);
    expect((await bearbeitungDb(a.id)).geoeffnet_von).toBeNull();
    expect((await verlaufDb(a.id)).map((v) => v.art)).toEqual(['eingegangen', 'entschieden']);
  });
});

describe('entscheidungen', () => {
  it('Mara sieht keine Entscheidungen und trifft keine, auch nicht für die eigene Anfrage', async () => {
    const a = await anfrageFuer(mara.id);
    const { error } = await als.mara.from('entscheidungen').insert(entscheidung(a.id, mara.id));
    expect(error).not.toBeNull();
    await als.sven.from('entscheidungen').insert(entscheidung(a.id, sven.id));
    expect(await sieht(als.mara, 'entscheidungen', 'anfrage_id', a.id)).toEqual([]);
    expect(await sieht(als.sven, 'entscheidungen', 'anfrage_id', a.id)).toHaveLength(1);
  });

  it('Sven darf nicht weiterleiten; Paula schon: weitergeleitet, zugewiesen, Verlauf mit Namen', async () => {
    const a = await anfrageFuer(mara.id);
    const weiter = { aktion: 'weiterleiten', an: sven.id };
    const sv = await als.sven.from('entscheidungen').insert(entscheidung(a.id, sven.id, weiter));
    expect(sv.error?.code).toBe(KEIN_RECHT);
    expect((await anfrageDb(a.id)).status).toBe('neu');
    const pa = await als.paula.from('entscheidungen').insert(entscheidung(a.id, paula.id, weiter));
    expect(pa.error).toBeNull();
    expect((await anfrageDb(a.id)).status).toBe('weitergeleitet');
    expect((await bearbeitungDb(a.id)).zugewiesen_an).toBe(sven.id);
    expect((await verlaufDb(a.id)).at(-1)).toMatchObject({
      art: 'entschieden',
      aktion: 'weiterleiten',
      an: sven.id,
      person_id: paula.id,
      text: 'Weitergeleitet an Sven Sachbearbeiter',
    });
  });

  it('weiterleiten nur an eine Person der Kanzlei', async () => {
    const a = await anfrageFuer(mara.id);
    for (const an of [mara.id, erika.id, crypto.randomUUID()]) {
      const { error } = await als.paula
        .from('entscheidungen')
        .insert(entscheidung(a.id, paula.id, { aktion: 'weiterleiten', an }));
      expect(error).not.toBeNull();
    }
    expect((await anfrageDb(a.id)).status).toBe('neu');
  });

  it('entschieden_von ist immer die eigene Person', async () => {
    const a = await anfrageFuer(mara.id);
    const { error } = await als.sven.from('entscheidungen').insert(entscheidung(a.id, paula.id));
    expect(error?.code).toBe(KEIN_RECHT);
    expect(await anzahl('entscheidungen', a.id)).toBe(0);
  });

  it('eine zweite Entscheidung zur selben Anfrage scheitert (409), die erste bleibt', async () => {
    const a = await anfrageFuer(mara.id);
    expect(
      (await als.sven.from('entscheidungen').insert(entscheidung(a.id, sven.id))).error,
    ).toBeNull();
    const zweite = await als.paula
      .from('entscheidungen')
      .insert(entscheidung(a.id, paula.id, { aktion: 'ablehnen', begruendung: 'Nein.' }));
    expect(zweite.error?.code).toBe(KONFLIKT);
    expect(zweite.error?.message).toBe('Diese Anfrage ist bereits entschieden.');
    expect((await anfrageDb(a.id)).status).toBe('angenommen');
  });

  it('eine Entscheidung über eine abgelehnte Anfrage scheitert (409)', async () => {
    const a = await anfrageFuer(mara.id);
    await admin.from('anfragen').update({ status: 'abgelehnt' }).eq('id', a.id);
    const { error } = await als.sven.from('entscheidungen').insert(entscheidung(a.id, sven.id));
    expect(error?.code).toBe(KONFLIKT);
    expect(await anzahl('entscheidungen', a.id)).toBe(0);
  });

  it('auch aus in_pruefung erlaubt; Status und Verlaufstext je Aktion', async () => {
    const faelle = [
      ['annehmen', {}, 'angenommen', 'Angenommen'],
      ['korrigieren', { dringlichkeit: 'niedrig' }, 'angenommen', 'Korrigiert und angenommen'],
      ['ablehnen', { begruendung: 'Kein Mandat.' }, 'abgelehnt', 'Abgelehnt'],
    ] as const;
    for (const [aktion, extra, status, text] of faelle) {
      const a = await anfrageFuer(mara.id);
      await als.sven.rpc('anfrage_oeffnen', { p_id: a.id });
      const { error } = await als.sven
        .from('entscheidungen')
        .insert(entscheidung(a.id, sven.id, { aktion, ...extra }));
      expect(error, aktion).toBeNull();
      expect((await anfrageDb(a.id)).status).toBe(status);
      expect((await verlaufDb(a.id)).at(-1)).toMatchObject({ art: 'entschieden', text });
    }
  });

  it('Regeln gelten auch direkt: ablehnen braucht eine Begründung, korrigieren einen Wert', async () => {
    const a = await anfrageFuer(mara.id);
    // Auch mit gültigem Vorschlag: korrigieren heißt, die Person gibt selbst einen Wert an.
    await admin.from('triagen').insert(triageZeile(a.id, true));
    for (const extra of [
      { aktion: 'ablehnen' },
      { aktion: 'ablehnen', begruendung: '   ' },
      { aktion: 'korrigieren' },
      { aktion: 'annehmen', an: sven.id },
      { aktion: 'annehmen', rechtsgebiet: 'steuerrecht' },
    ]) {
      const { error } = await als.sven
        .from('entscheidungen')
        .insert(entscheidung(a.id, sven.id, extra));
      expect(error, JSON.stringify(extra)).not.toBeNull();
    }
    expect((await anfrageDb(a.id)).status).toBe('neu');
  });

  it('vorher bildet die Datenbank aus der neuesten Triage; selbst schicken geht nicht', async () => {
    const mitVorschlag = await anfrageFuer(mara.id);
    await admin.from('triagen').insert(triageZeile(mitVorschlag.id, true));
    const ungueltig = await anfrageFuer(mara.id);
    await admin.from('triagen').insert(triageZeile(ungueltig.id, true));
    await admin.from('triagen').insert(triageZeile(ungueltig.id, false));
    const ohne = await anfrageFuer(mara.id);

    const gefaelscht = await als.sven.from('entscheidungen').insert(
      entscheidung(ohne.id, sven.id, {
        vorher: { rechtsgebiet: 'energierecht', dringlichkeit: 'hoch' },
      }),
    );
    expect(gefaelscht.error).not.toBeNull();

    const vorher = async (id: string) => {
      const { data, error } = await als.sven
        .from('entscheidungen')
        .insert(entscheidung(id, sven.id))
        .select('vorher')
        .single();
      expect(error).toBeNull();
      return data!.vorher;
    };
    expect(await vorher(mitVorschlag.id)).toEqual({
      rechtsgebiet: 'vergaberecht',
      dringlichkeit: 'hoch',
    });
    expect(await vorher(ungueltig.id)).toEqual({ rechtsgebiet: null, dringlichkeit: null });
    expect(await vorher(ohne.id)).toEqual({ rechtsgebiet: null, dringlichkeit: null });
  });

  it.each([
    ['annehmen', {}, { rechtsgebiet: 'vergaberecht', dringlichkeit: 'hoch' }],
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
    ['weiterleiten', { an: sven.id }, { rechtsgebiet: 'vergaberecht', dringlichkeit: 'hoch' }],
    ['ablehnen', { begruendung: 'Kein Mandat.' }, { rechtsgebiet: null, dringlichkeit: null }],
    [
      'ablehnen',
      { begruendung: 'Nein.', dringlichkeit: 'niedrig' },
      { rechtsgebiet: null, dringlichkeit: 'niedrig' },
    ],
  ] as const)(
    '%s %o: fehlende Werte füllt die Datenbank aus vorher → %o',
    async (aktion, extra, werte) => {
      const a = await anfrageFuer(mara.id);
      await admin.from('triagen').insert(triageZeile(a.id, true));
      const { data, error } = await als.paula
        .from('entscheidungen')
        .insert(entscheidung(a.id, paula.id, { aktion, ...extra }))
        .select('rechtsgebiet, dringlichkeit, vorher')
        .single();
      expect(error).toBeNull();
      expect(data).toEqual({
        ...werte,
        vorher: { rechtsgebiet: 'vergaberecht', dringlichkeit: 'hoch' },
      });
    },
  );

  it('Entscheidungen ändert oder löscht niemand', async () => {
    const a = await anfrageFuer(mara.id);
    await als.sven.from('entscheidungen').insert(entscheidung(a.id, sven.id));
    for (const client of [als.sven, als.paula, als.mara, als.kiDienst]) {
      await client.from('entscheidungen').update({ aktion: 'ablehnen' }).eq('anfrage_id', a.id);
      await client.from('entscheidungen').delete().eq('anfrage_id', a.id);
    }
    const { data } = await admin.from('entscheidungen').select('aktion').eq('anfrage_id', a.id);
    expect(data).toEqual([{ aktion: 'annehmen' }]);
  });
});

describe('verlauf', () => {
  it('Mara sieht keinen Verlauf, auch nicht zur eigenen Anfrage; die Kanzlei schon', async () => {
    const a = await anfrageFuer(mara.id);
    expect(await sieht(als.mara, 'verlauf', 'anfrage_id', a.id)).toEqual([]);
    expect(await sieht(als.sven, 'verlauf', 'anfrage_id', a.id)).toHaveLength(1);
  });

  it('niemand schreibt, ändert oder löscht Verlaufseinträge direkt', async () => {
    const a = await anfrageFuer(mara.id);
    for (const client of [als.mara, als.sven, als.paula, als.kiDienst, als.anon]) {
      const { error } = await client
        .from('verlauf')
        .insert({ anfrage_id: a.id, art: 'geoeffnet', text: 'Geöffnet', person_id: sven.id });
      expect(error).not.toBeNull();
      await client.from('verlauf').update({ text: 'Gefälscht' }).eq('anfrage_id', a.id);
      await client.from('verlauf').delete().eq('anfrage_id', a.id);
    }
    expect(await verlaufDb(a.id)).toEqual([
      expect.objectContaining({ art: 'eingegangen', text: 'Anfrage eingegangen' }),
    ]);
  });

  it('die Texte der Trigger sind die Texte des Mappers', async () => {
    const a = await anfrageFuer(mara.id);
    await admin.from('triagen').insert({ ...triageZeile(a.id), treffer: [{}, {}, {}] });
    await admin.from('triagen').insert(triageZeile(a.id, false));
    await als.sven.rpc('anfrage_oeffnen', { p_id: a.id });
    await als.paula
      .from('entscheidungen')
      .insert(entscheidung(a.id, paula.id, { aktion: 'weiterleiten', an: sven.id }));
    const { data: personen } = await admin.from('personen').select('id, name, rolle, unternehmen');
    const index = personenIndex(personen as PersonRow[]);
    const zeilen = await verlaufDb(a.id);
    expect(zeilen).toHaveLength(5);
    for (const z of zeilen) {
      const row = {
        id: '',
        anfrageId: a.id,
        zeit: '',
        personId: z.person_id,
        art: z.art,
        quellen: z.quellen,
        gueltig: z.gueltig,
        aktion: z.aktion,
        an: z.an,
      } as VerlaufRow;
      expect(z.text).toBe(verlaufText(row, index));
    }
  });
});

describe('personen', () => {
  it('Mara sieht nur sich selbst (mit Unternehmen), die Kanzlei alle, der KI-Dienst niemanden', async () => {
    expect(await sieht(als.mara, 'personen')).toEqual([
      { id: mara.id, name: mara.name, rolle: 'mandant', unternehmen: 'Musterwerke GmbH' },
    ]);
    const kanzlei = await sieht(als.sven, 'personen');
    expect(kanzlei.map((p) => p.id)).toEqual(expect.arrayContaining([mara.id, paula.id, erika.id]));
    expect(await sieht(als.kiDienst, 'personen')).toEqual([]);
    expect(await sieht(als.anon, 'personen')).toEqual([]);
  });

  it('niemand schreibt Personen', async () => {
    for (const client of [als.mara, als.sven, als.paula]) {
      await client.from('personen').update({ rolle: 'partner', name: 'X' }).eq('id', mara.id);
      const { error } = await client
        .from('personen')
        .insert({ id: TEST_USERS.ohneRolle.id, name: 'Neu', rolle: 'partner' });
      expect(error).not.toBeNull();
    }
    const { data } = await admin.from('personen').select('name, rolle').eq('id', mara.id).single();
    expect(data).toEqual({ name: mara.name, rolle: 'mandant' });
  });
});

describe('Wettlauf: Triage des KI-Dienstes und Entscheidung gleichzeitig', () => {
  it('nie eine Triage nach der Entscheidung; vorher und Werte genau dann aus der Triage, wenn sie vorher kam', async () => {
    const vorschlag = { rechtsgebiet: 'vergaberecht', dringlichkeit: 'hoch' };
    const leer = { rechtsgebiet: null, dringlichkeit: null };
    for (let runde = 0; runde < 8; runde++) {
      const a = await anfrageFuer(mara.id);
      const [triage, entschieden] = await Promise.all([
        als.kiDienst.from('triagen').insert(triageZeile(a.id)),
        als.sven
          .from('entscheidungen')
          .insert(entscheidung(a.id, sven.id))
          .select('rechtsgebiet, dringlichkeit, vorher')
          .single(),
      ]);
      expect(entschieden.error).toBeNull();
      if (triage.error) expect(triage.error.code).toBe(KONFLIKT);
      const arten = (await verlaufDb(a.id)).map((v) => v.art);
      expect(arten.indexOf('entschieden')).toBe(arten.length - 1);
      expect(await anzahl('triagen', a.id)).toBe(triage.error ? 0 : 1);
      const erwartet = triage.error ? leer : vorschlag;
      expect(entschieden.data).toEqual({ ...erwartet, vorher: erwartet });
    }
  });
});

describe('anon', () => {
  it('sieht keine Zeile und schreibt nichts', async () => {
    for (const tabelle of TABELLEN) expect(await sieht(als.anon, tabelle), tabelle).toEqual([]);
    const a = await anfrageFuer(mara.id);
    const { error } = await als.anon.from('triagen').insert(triageZeile(a.id));
    expect(error).not.toBeNull();
  });
});
