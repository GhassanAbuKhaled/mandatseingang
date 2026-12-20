import { describe, expect, inject, it } from 'vitest';
import { anonClient, userClient } from './supabase.ts';

// `public.aktuelle_rolle()` ist die Grundlage aller späteren RLS-Policies: Sie liest nur
// app_metadata.role aus dem JWT, nie user_metadata.
const tokens = inject('supabaseTokens');

describe('public.aktuelle_rolle()', () => {
  it.each([
    ['mandant', tokens.mandant],
    ['sachbearbeitung', tokens.sachbearbeitung],
    ['partner', tokens.partner],
  ])('liefert für den Benutzer mit Rolle %s diese Rolle', async (rolle, token) => {
    const { data, error } = await userClient(token).rpc('aktuelle_rolle');
    expect(error).toBeNull();
    expect(data).toBe(rolle);
  });

  it('ignoriert eine selbst in user_metadata geschriebene Rolle', async () => {
    const { data, error } = await userClient(tokens.ohneRolle).rpc('aktuelle_rolle');
    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  it('liefert für eine unbekannte Rolle den Text unverändert (die Prüfung gegen ROLES macht die API)', async () => {
    const { data } = await userClient(tokens.unbekannteRolle).rpc('aktuelle_rolle');
    expect(data).toBe('chef');
  });

  it('anon darf die Funktion nicht aufrufen', async () => {
    const { data, error } = await anonClient().rpc('aktuelle_rolle');
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });
});
