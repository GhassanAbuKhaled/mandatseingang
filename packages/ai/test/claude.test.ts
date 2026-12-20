import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ClaudeProvider, ProviderError } from '../src/server.ts';
import { fakeFetch, json, never } from './fake-fetch.ts';
import { req } from './fixtures.ts';

const message = (text: string, extra: Record<string, unknown> = {}) =>
  json({
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-sonnet-5-5',
    content: [{ type: 'text', text }],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
    ...extra,
  });

const jsonSchema = {
  type: 'object',
  properties: { a: { type: 'number' } },
  additionalProperties: false,
};

/** Alle Schlüssel eines JSON-Werts, auch verschachtelt. */
function alleSchluessel(wert: unknown): string[] {
  if (Array.isArray(wert)) return wert.flatMap(alleSchluessel);
  if (wert && typeof wert === 'object') {
    return Object.entries(wert).flatMap(([k, v]) => [k, ...alleSchluessel(v)]);
  }
  return [];
}

describe('ClaudeProvider (Fake-fetch, kein Netzwerk)', () => {
  it('sendet Modell, System, Nutzertext und Schema und parst die Antwort', async () => {
    const { fetch, calls } = fakeFetch(message('{"a":1}'));
    const provider = new ClaudeProvider({ apiKey: 'sk-test', fetch });
    expect(provider.name).toBe('claude');
    const answer = await provider.generate({ ...req, jsonSchema });
    expect(answer).toEqual({ data: { a: 1 }, model: 'claude-sonnet-5-5', source: 'live' });

    const [call] = calls;
    expect(call!.url).toContain('/v1/messages');
    expect(call!.headers.get('authorization')).toBe('Bearer sk-test');
    expect(call!.headers.get('anthropic-beta')).toContain('server-side-fallback');
    expect(call!.body).toMatchObject({
      model: 'claude-sonnet-5-5',
      system: 'System',
      messages: [{ role: 'user', content: 'Frage' }],
      output_config: { format: { type: 'json_schema', schema: jsonSchema } },
    });
    // Claude Sonnet 5.5 lehnt abweichende Sampling-Parameter ab.
    expect(call!.body).not.toHaveProperty('temperature');
  });

  it('sendet nur den Schema-Teil, den die API unterstützt (Grenzen prüft danach zod)', async () => {
    // Wie in generateChecked: zod erzeugt $schema, minLength, minimum/maximum (int) und mehr.
    const schema = z.toJSONSchema(
      z.object({ titel: z.string().min(1).max(200), anzahl: z.number().int() }),
    ) as Record<string, unknown>;
    expect(alleSchluessel(schema)).toEqual(
      expect.arrayContaining(['$schema', 'minLength', 'maximum']),
    );
    const { fetch, calls } = fakeFetch(message('{"titel":"x","anzahl":1}'));
    await new ClaudeProvider({ apiKey: 'k', fetch }).generate({ ...req, jsonSchema: schema });

    const gesendet = (calls[0]!.body.output_config as { format: { schema: unknown } }).format
      .schema;
    const schluessel = alleSchluessel(gesendet);
    for (const verboten of ['$schema', 'minLength', 'maxLength', 'minimum', 'maximum']) {
      expect(schluessel).not.toContain(verboten);
    }
    expect(gesendet).toMatchObject({
      type: 'object',
      properties: { titel: { type: 'string' }, anzahl: { type: 'integer' } },
      required: ['titel', 'anzahl'],
      additionalProperties: false,
    });
  });

  it('nimmt ein anderes Modell aus den Optionen', async () => {
    const { fetch, calls } = fakeFetch(message('{}', { model: 'claude-x' }));
    await new ClaudeProvider({ apiKey: 'k', model: 'claude-x', fetch }).generate(req);
    expect(calls[0]!.body.model).toBe('claude-x');
  });

  it('wirft ProviderError bei HTTP 500', async () => {
    const { fetch } = fakeFetch(
      json({ type: 'error', error: { type: 'api_error', message: 'kaputt' } }, 500),
    );
    await expect(new ClaudeProvider({ apiKey: 'k', fetch }).generate(req)).rejects.toBeInstanceOf(
      ProviderError,
    );
  });

  it('wirft ProviderError nach der Zeitüberschreitung', async () => {
    const { fetch } = fakeFetch(never);
    const provider = new ClaudeProvider({ apiKey: 'k', fetch, timeoutMs: 10 });
    await expect(provider.generate(req)).rejects.toThrow(/Zeitüberschreitung/);
  });

  it('wirft ProviderError, wenn der Text kein JSON ist', async () => {
    const { fetch } = fakeFetch(message('Das ist kein JSON'));
    await expect(new ClaudeProvider({ apiKey: 'k', fetch }).generate(req)).rejects.toThrow(/JSON/);
  });

  it('wirft ProviderError bei einer Ablehnung (stop_reason refusal)', async () => {
    const { fetch } = fakeFetch(message('', { stop_reason: 'refusal', content: [] }));
    await expect(new ClaudeProvider({ apiKey: 'k', fetch }).generate(req)).rejects.toThrow(
      /abgelehnt/,
    );
  });
});
