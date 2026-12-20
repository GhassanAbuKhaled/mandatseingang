import { describe, expect, it } from 'vitest';
import {
  MockProvider,
  RecordedProvider,
  recordingWrapper,
  requestKey,
  type Recordings,
} from '../src/index.ts';
import { req } from './fixtures.ts';

const fallback = new MockProvider(() => ({ aus: 'fallback' }));

describe('requestKey', () => {
  it('ist stabil, ein SHA-256-Hex und ändert sich mit user', async () => {
    const a = await requestKey(req);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await requestKey({ ...req })).toBe(a);
    expect(await requestKey({ ...req, user: 'Andere Frage' })).not.toBe(a);
    // Schema und Temperatur gehören nicht zum Schlüssel.
    expect(await requestKey({ ...req, temperature: 1, jsonSchema: {} })).toBe(a);
  });
});

describe('RecordedProvider', () => {
  it('antwortet bei einem Treffer mit der Aufzeichnung', async () => {
    const recordings: Recordings = {
      [await requestKey(req)]: {
        model: 'claude-x',
        recordedAt: '2026-12-01T10:00:00.000Z',
        data: { a: 1 },
      },
    };
    const provider = new RecordedProvider(recordings, fallback);
    expect(provider.name).toBe('recorded');
    expect(await provider.generate(req)).toEqual({
      data: { a: 1 },
      model: 'claude-x',
      source: 'aufgezeichnet',
      recordedAt: '2026-12-01T10:00:00.000Z',
    });
  });

  it('gibt ohne Treffer die Antwort des Fallbacks unverändert zurück', async () => {
    const provider = new RecordedProvider({}, fallback);
    expect(await provider.generate(req)).toEqual(await fallback.generate(req));
    expect((await provider.generate(req)).source).toBe('regelbasiert');
  });
});

describe('recordingWrapper', () => {
  it('zeichnet Antworten auf, die ein RecordedProvider danach abspielt', async () => {
    const { provider, recordings } = recordingWrapper(fallback);
    expect(provider.name).toBe('mock');
    await provider.generate(req);
    const entry = recordings[await requestKey(req)];
    expect(entry).toMatchObject({ model: 'regelbasiert', data: { aus: 'fallback' } });
    expect(Number.isNaN(Date.parse(entry!.recordedAt))).toBe(false);

    const replay = await new RecordedProvider(recordings, new MockProvider(() => 'nie')).generate(
      req,
    );
    expect(replay).toMatchObject({ source: 'aufgezeichnet', data: { aus: 'fallback' } });
  });
});
