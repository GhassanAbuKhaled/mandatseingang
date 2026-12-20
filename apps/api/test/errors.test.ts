import { afterEach, describe, expect, it, vi } from 'vitest';
import { bearer, failingAuth, makeApp, mara } from './helpers.ts';

afterEach(() => vi.restoreAllMocks());

describe('Fehlerantworten', () => {
  it('Body über 100 KB: 413 Problem', async () => {
    const { app } = makeApp();
    const res = await app.request('/api/me', {
      method: 'POST',
      headers: { ...bearer(mara), 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'a'.repeat(101 * 1024) }),
    });
    expect(res.status).toBe(413);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(await res.json()).toMatchObject({ title: 'Anfrage zu groß', status: 413 });
  });

  it('unbekannte Route: 404 Problem', async () => {
    const { app } = makeApp();
    const res = await app.request('/api/gibt-es-nicht', { headers: bearer(mara) });
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(await res.json()).toMatchObject({ title: 'Nicht gefunden', status: 404 });
  });

  it('Fehler im Anmeldeanbieter: 500 Problem ohne Stack und Fehlertext', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app } = makeApp({ auth: failingAuth });
    const res = await app.request('/api/me', { headers: bearer(mara) });
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({
      type: 'about:blank',
      title: 'Interner Fehler',
      status: 500,
    });
    expect(text).not.toMatch(/geheim|stack|at /i);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(log).toHaveBeenCalledOnce();
  });

  it('setzt CORS nur, wenn corsOrigin gesetzt ist', async () => {
    const { app } = makeApp({ corsOrigin: 'https://beispiel.test' });
    const res = await app.request('/api/health', { headers: { origin: 'https://beispiel.test' } });
    expect(res.headers.get('access-control-allow-origin')).toBe('https://beispiel.test');
    const plain = await makeApp().app.request('/api/health', {
      headers: { origin: 'https://beispiel.test' },
    });
    expect(plain.headers.get('access-control-allow-origin')).toBeNull();
  });
});
