import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { mara, paula, sven } from '../helpers.ts';
import { adminClient, anonClient, TEST_USERS, userClient } from './supabase.ts';

// Direkter Tabellenzugriff mit der Sitzung des jeweiligen Benutzers, an der API vorbei:
// Hier zeigt sich, ob die zweite Schicht (RLS) auch allein hält.
const tokens = inject('supabaseTokens');
const alsMara = userClient(tokens.mandant);
const alsSven = userClient(tokens.sachbearbeitung);
const alsPaula = userClient(tokens.partner);
const admin = adminClient();

const angelegt: string[] = [];

async function anlegen(client: typeof alsMara, besitzerId: string, titel: string) {
  const { data, error } = await client
    .from('notizen')
    .insert({ besitzer_id: besitzerId, titel })
    .select('id')
    .single();
  expect(error).toBeNull();
  angelegt.push(data!.id);
  return data!.id as string;
}

async function existiert(id: string) {
  const { data, error } = await admin.from('notizen').select('id').eq('id', id);
  expect(error).toBeNull();
  return data!.length === 1;
}

const ids = (rows: { id: string }[] | null) => (rows ?? []).map((r) => r.id);

let vonMara: string;
let vonSven: string;

beforeAll(async () => {
  vonMara = await anlegen(alsMara, mara.id, 'RLS: von Mara');
  vonSven = await anlegen(alsSven, sven.id, 'RLS: von Sven');
});

afterAll(async () => {
  if (angelegt.length > 0) await admin.from('notizen').delete().in('id', angelegt);
});

describe('RLS auf notizen', () => {
  it('Mara sieht nur ihre eigenen Zeilen', async () => {
    const { data, error } = await alsMara.from('notizen').select('id, besitzer_id');
    expect(error).toBeNull();
    expect(ids(data)).toContain(vonMara);
    expect(ids(data)).not.toContain(vonSven);
    expect(data!.every((n) => n.besitzer_id === mara.id)).toBe(true);
  });

  it('Spaltenrechte: id und erstellt_am lassen sich nicht vorgeben, ein normales Anlegen geht', async () => {
    const vorgegeben = await alsMara
      .from('notizen')
      .insert({
        besitzer_id: mara.id,
        titel: 'RLS: gewählte Zeit',
        erstellt_am: '2000-01-01T00:00:00Z',
      })
      .select('id');
    expect(vorgegeben.data).toBeNull();
    expect(vorgegeben.error?.code).toBe('42501');

    const gewaehlteId = await alsMara
      .from('notizen')
      .insert({ id: crypto.randomUUID(), besitzer_id: mara.id, titel: 'RLS: gewählte id' })
      .select('id');
    expect(gewaehlteId.data).toBeNull();
    expect(gewaehlteId.error?.code).toBe('42501');

    const normal = await anlegen(alsMara, mara.id, 'RLS: normal');
    expect(await existiert(normal)).toBe(true);
  });

  it('Mara kann keine Zeile mit Svens besitzer_id anlegen', async () => {
    const { data, error } = await alsMara
      .from('notizen')
      .insert({ besitzer_id: sven.id, titel: 'RLS: gefälscht' })
      .select('id');
    expect(data).toBeNull();
    expect(error?.code).toBe('42501');
    expect(error?.message).toContain('row-level security');
  });

  it('Sven sieht alle Zeilen, Paula auch', async () => {
    const { data: alle } = await admin.from('notizen').select('id');
    for (const client of [alsSven, alsPaula]) {
      const { data, error } = await client.from('notizen').select('id');
      expect(error).toBeNull();
      expect(ids(data)).toEqual(expect.arrayContaining([vonMara, vonSven]));
      expect(ids(data).sort()).toEqual(ids(alle).sort());
    }
  });

  it('Svens Löschen betrifft 0 Zeilen, Maras auch', async () => {
    for (const client of [alsSven, alsMara]) {
      const { data, error } = await client.from('notizen').delete().eq('id', vonMara).select('id');
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
    expect(await existiert(vonMara)).toBe(true);
  });

  it('Paula kann löschen', async () => {
    const id = await anlegen(alsMara, mara.id, 'RLS: Paula löscht');
    const { data, error } = await alsPaula.from('notizen').delete().eq('id', id).select('id');
    expect(error).toBeNull();
    expect(ids(data)).toEqual([id]);
    expect(await existiert(id)).toBe(false);
  });

  it('niemand kann ändern (keine Update-Policy, kein Update-Recht)', async () => {
    for (const client of [alsMara, alsSven, alsPaula]) {
      const { error } = await client
        .from('notizen')
        .update({ titel: 'RLS: geändert', besitzer_id: paula.id })
        .eq('id', vonMara)
        .select('id');
      expect(error?.code).toBe('42501');
    }
    const { data } = await admin.from('notizen').select('titel, besitzer_id').eq('id', vonMara);
    expect(data).toEqual([{ titel: 'RLS: von Mara', besitzer_id: mara.id }]);
  });

  it('anon: kein Zugriff auf die Tabelle', async () => {
    const anon = anonClient();
    const lesen = await anon.from('notizen').select('id');
    expect(lesen.error?.code).toBe('42501');
    expect(lesen.data).toBeNull();

    const anlegenAnon = await anon.from('notizen').insert({ besitzer_id: mara.id, titel: 'anon' });
    expect(anlegenAnon.error?.code).toBe('42501');

    const aendern = await anon.from('notizen').update({ titel: 'anon' }).eq('id', vonMara);
    expect(aendern.error?.code).toBe('42501');

    const loeschen = await anon.from('notizen').delete().eq('id', vonMara);
    expect(loeschen.error?.code).toBe('42501');
    expect(await existiert(vonMara)).toBe(true);
  });

  it.each(Object.keys(TEST_USERS) as (keyof typeof TEST_USERS)[])(
    'Benutzer %s kann weder anlegen noch lesen, auch keine eigenen Zeilen',
    async (name) => {
      const user = TEST_USERS[name];
      const client = userClient(tokens[name]);

      const versuch = await client
        .from('notizen')
        .insert({ besitzer_id: user.id, titel: 'RLS: ohne gültige Rolle' })
        .select('id');
      expect(versuch.error?.code).toBe('42501');

      // Eine Zeile, die ihm gehört, legt der Admin an: Auch die bleibt unsichtbar.
      const eigene = await anlegen(admin, user.id, 'RLS: gehört Benutzer ohne Rolle');
      const { data, error } = await client.from('notizen').select('id');
      expect(error).toBeNull();
      expect(data).toEqual([]);
      expect(await existiert(eigene)).toBe(true);
    },
  );
});
