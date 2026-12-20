import { describe, expect, it } from 'vitest';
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
