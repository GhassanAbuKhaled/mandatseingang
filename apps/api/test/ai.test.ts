import { MockProvider, RecordedProvider, requestKey } from '@plattform/ai';
import { ClaudeProvider, OpenAICompatibleProvider } from '@plattform/ai/server';
import { describe, expect, it } from 'vitest';
import { createAiProvider } from '../src/ai.ts';
import { loadConfig } from '../src/config.ts';
import { buildPrompt } from '../src/domain/prompt.ts';

const basis = { SUPABASE_URL: 'http://127.0.0.1:55431', SUPABASE_PUBLISHABLE_KEY: 'sb_dummy' };
const req = { system: 's', user: 'u', schemaName: 'x', jsonSchema: {} };

describe('createAiProvider', () => {
  it('mock (Standard): MockProvider mit den Regeln des Mandatseingangs', async () => {
    const provider = createAiProvider(loadConfig(basis));
    expect(provider).toBeInstanceOf(MockProvider);
    expect(await provider.generate(req)).toMatchObject({
      data: { rechtsgebiet: 'sonstiges', dringlichkeit: 'niedrig', fristen: [] },
      source: 'regelbasiert',
    });
  });

  it('mock fragt „heute“ bei jedem Aufruf neu (echter Server ohne Stichtag)', async () => {
    let heute = new Date('2026-12-20T09:00:00+01:00');
    const provider = createAiProvider(loadConfig(basis), {}, () => heute);
    const { system, user } = buildPrompt(
      { betreff: 'Frist', text: 'Die Frist endet am 24.12.2026, bitte prüfen Sie das.' },
      [],
      heute,
    );
    const frage = { system, user, schemaName: 'triage', jsonSchema: {} };
    expect(await provider.generate(frage)).toMatchObject({ data: { dringlichkeit: 'hoch' } });
    heute = new Date('2027-02-01T09:00:00+01:00');
    expect(await provider.generate(frage)).toMatchObject({ data: { dringlichkeit: 'mittel' } });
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
