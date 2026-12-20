import { describe, expect, it, vi } from 'vitest';
import { checkSupabase } from '../src/supabase-check.ts';

const URL_ = 'http://127.0.0.1:55431';
// Wie `npm run setup`: die installierte Supabase CLI (`supabase …`), nicht `npx`.
const NICHT_ERREICHBAR = `Supabase läuft nicht unter ${URL_}. Starten Sie es mit: supabase start`;

describe('checkSupabase', () => {
  it('ok, wenn /auth/v1/health mit 200 antwortet', async () => {
    const urls: string[] = [];
    const fetchFn = (url: string) => {
      urls.push(url);
      return Promise.resolve(new Response('{}', { status: 200 }));
    };
    expect(await checkSupabase(URL_, fetchFn as typeof fetch)).toEqual({ ok: true });
    expect(urls[0]).toBe(`${URL_}/auth/v1/health`);
  });

  it('ignoriert einen Schrägstrich am Ende der URL', async () => {
    const urls: string[] = [];
    const fetchFn = (url: string) => {
      urls.push(url);
      return Promise.resolve(new Response('{}', { status: 200 }));
    };
    await checkSupabase(`${URL_}/`, fetchFn as typeof fetch);
    expect(urls[0]).toBe(`${URL_}/auth/v1/health`);
  });

  it('nicht ok mit genauer Meldung, wenn die Verbindung scheitert', async () => {
    const fetchFn = () => Promise.reject(new TypeError('fetch failed'));
    expect(await checkSupabase(URL_, fetchFn)).toEqual({ ok: false, message: NICHT_ERREICHBAR });
  });

  it('nicht ok bei einer Fehlerantwort', async () => {
    const fetchFn = () => Promise.resolve(new Response('', { status: 502 }));
    expect(await checkSupabase(URL_, fetchFn)).toEqual({ ok: false, message: NICHT_ERREICHBAR });
  });

  it('bricht nach 3 Sekunden ab', async () => {
    vi.useFakeTimers();
    try {
      const fetchFn = ((_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('x', 'AbortError')),
          );
        })) as unknown as typeof fetch;
      const result = checkSupabase(URL_, fetchFn);
      await vi.advanceTimersByTimeAsync(3000);
      expect(await result).toEqual({ ok: false, message: NICHT_ERREICHBAR });
    } finally {
      vi.useRealTimers();
    }
  });
});
