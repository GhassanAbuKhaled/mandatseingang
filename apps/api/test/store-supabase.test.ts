import { describe, expect, it } from 'vitest';
import { createApp, createDemoAuth } from '../src/index.ts';
import { DEMO_ANMELDUNGEN } from '../src/domain/personen.ts';
import { createSupabaseStores } from '../src/store/supabase.ts';
import { bearer, expectContract, mara } from './helpers.ts';

const opts = { url: 'http://127.0.0.1:54321', publishableKey: 'sb_publishable_test' };

describe('Supabase-Speicher bis Task 18', () => {
  it('ohne Verbindungsdaten: deutliche Meldung', () => {
    expect(() => createSupabaseStores({ url: '', publishableKey: '' })).toThrow(
      'Supabase-Speicher: URL und Publishable Key fehlen.',
    );
  });

  it('Fachmethoden melden, dass sie mit Task 18 folgen', () => {
    const store = createSupabaseStores(opts)(mara, 'token', { now: () => new Date() });
    expect(() => store.anfragen.list({ alle: false, mandantId: mara.id })).toThrow(
      /anfragen\.list folgt mit den Fachtabellen/,
    );
  });

  it('/api/me läuft weiter (Unternehmen erst mit der Profiltabelle)', async () => {
    const app = createApp({
      auth: createDemoAuth(DEMO_ANMELDUNGEN),
      stores: createSupabaseStores(opts),
    });
    const res = await app.request('/api/me', { headers: bearer(mara) });
    expect(res.status).toBe(200);
    expect(await expectContract(res, 'getMe')).toEqual({
      id: mara.id,
      email: mara.email,
      name: mara.name,
      rolle: 'mandant',
    });
  });
});
