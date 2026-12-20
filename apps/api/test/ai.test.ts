import { MockProvider, RecordedProvider, requestKey } from '@plattform/ai';
import { ClaudeProvider, OpenAICompatibleProvider } from '@plattform/ai/server';
import { describe, expect, it } from 'vitest';
import { createAiProvider } from '../src/ai.ts';
import { loadConfig } from '../src/config.ts';

const basis = { SUPABASE_URL: 'http://127.0.0.1:55421', SUPABASE_PUBLISHABLE_KEY: 'sb_dummy' };
const req = { system: 's', user: 'u', schemaName: 'x', jsonSchema: {} };

describe('createAiProvider', () => {
  it('mock (Standard): MockProvider mit Platzhalter-Antwort', async () => {
    const provider = createAiProvider(loadConfig(basis));
    expect(provider).toBeInstanceOf(MockProvider);
    expect(await provider.generate(req)).toMatchObject({ data: {}, source: 'regelbasiert' });
  });

  it('recorded: RecordedProvider mit Aufzeichnungen und Mock als Fallback', async () => {
    const config = loadConfig({ ...basis, AI_PROVIDER: 'recorded' });
    const provider = createAiProvider(config, {
      [await requestKey(req)]: {
        model: 'm',
        recordedAt: '2026-12-01T00:00:00.000Z',
        data: { ok: 1 },
      },
    });
    expect(provider).toBeInstanceOf(RecordedProvider);
    expect(await provider.generate(req)).toMatchObject({
      data: { ok: 1 },
      source: 'aufgezeichnet',
    });
    expect(await createAiProvider(config).generate(req)).toMatchObject({ source: 'regelbasiert' });
  });

  it('claude: ClaudeProvider', () => {
    const config = loadConfig({ ...basis, AI_PROVIDER: 'claude', ANTHROPIC_API_KEY: 'sk-dummy' });
    expect(createAiProvider(config)).toBeInstanceOf(ClaudeProvider);
  });

  it('openai-compatible: OpenAICompatibleProvider', () => {
    const config = loadConfig({
      ...basis,
      AI_PROVIDER: 'openai-compatible',
      OPENAI_COMPAT_URL: 'http://modell.test/v1',
      OPENAI_COMPAT_MODEL: 'lora',
    });
    expect(createAiProvider(config)).toBeInstanceOf(OpenAICompatibleProvider);
  });
});
