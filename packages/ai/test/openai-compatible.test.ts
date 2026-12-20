import { describe, expect, it } from 'vitest';
import { OpenAICompatibleProvider, ProviderError } from '../src/server.ts';
import { fakeFetch, json, never } from './fake-fetch.ts';
import { req } from './fixtures.ts';

const completion = (content: string) =>
  json({ choices: [{ message: { role: 'assistant', content } }] });
const opts = { baseUrl: 'http://modell.test/v1', model: 'lora-triage' };

describe('OpenAICompatibleProvider (Fake-fetch, kein Netzwerk)', () => {
  it('postet an /chat/completions mit json_schema und parst choices[0].message.content', async () => {
    const { fetch, calls } = fakeFetch(completion('{"a":1}'));
    const provider = new OpenAICompatibleProvider({ ...opts, apiKey: 'geheim', fetch });
    expect(provider.name).toBe('openai-compatible');
    const answer = await provider.generate({ ...req, temperature: 0.2 });
    expect(answer).toEqual({ data: { a: 1 }, model: 'lora-triage', source: 'live' });

    const [call] = calls;
    expect(call!.url).toBe('http://modell.test/v1/chat/completions');
    expect(call!.headers.get('authorization')).toBe('Bearer geheim');
    expect(call!.body).toEqual({
      model: 'lora-triage',
      messages: [
        { role: 'system', content: 'System' },
        { role: 'user', content: 'Frage' },
      ],
      temperature: 0.2,
      response_format: {
        type: 'json_schema',
        // Ohne `strict`: zod lässt optionale Felder aus `required` weg, das lehnt der strikte
        // Modus von OpenAI ab. Ziel sind vLLM und andere OpenAI-kompatible Server.
        json_schema: { name: 'antwort', schema: { type: 'object' } },
      },
    });
  });

  it('kommt ohne Schlüssel aus und verträgt einen Schrägstrich am Ende der Adresse', async () => {
    const { fetch, calls } = fakeFetch(completion('{}'));
    await new OpenAICompatibleProvider({
      ...opts,
      baseUrl: 'http://modell.test/v1/',
      fetch,
    }).generate(req);
    expect(calls[0]!.url).toBe('http://modell.test/v1/chat/completions');
    expect(calls[0]!.headers.get('authorization')).toBeNull();
  });

  it('wirft ProviderError bei HTTP 500', async () => {
    const { fetch } = fakeFetch(json({ error: 'kaputt' }, 500));
    const error = await new OpenAICompatibleProvider({ ...opts, fetch })
      .generate(req)
      .catch((e) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect(error.message).toContain('500');
  });

  it('wirft ProviderError bei Netzwerkfehler', async () => {
    const { fetch } = fakeFetch(() => Promise.reject(new TypeError('fetch failed')));
    await expect(
      new OpenAICompatibleProvider({ ...opts, fetch }).generate(req),
    ).rejects.toBeInstanceOf(ProviderError);
  });

  it('wirft ProviderError nach der Zeitüberschreitung', async () => {
    const { fetch } = fakeFetch(never);
    const provider = new OpenAICompatibleProvider({ ...opts, fetch, timeoutMs: 10 });
    await expect(provider.generate(req)).rejects.toThrow(/Zeitüberschreitung/);
  });

  it('wirft ProviderError bei Inhalt ohne JSON oder ohne choices', async () => {
    const kein = fakeFetch(completion('Hallo'));
    await expect(
      new OpenAICompatibleProvider({ ...opts, fetch: kein.fetch }).generate(req),
    ).rejects.toThrow(/JSON/);
    const leer = fakeFetch(json({ choices: [] }));
    await expect(
      new OpenAICompatibleProvider({ ...opts, fetch: leer.fetch }).generate(req),
    ).rejects.toBeInstanceOf(ProviderError);
  });
});
