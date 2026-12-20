import { MockProvider, RecordedProvider, type AiProvider, type Recordings } from '@plattform/ai';
import { ClaudeProvider, OpenAICompatibleProvider } from '@plattform/ai/server';
import type { Config } from './config.ts';
import { AUFNAHMEN } from './domain/aufnahmen.ts';
import { mockRegeln } from './domain/mock-regeln.ts';

/**
 * Wählt den KI-Anbieter nach `AI_PROVIDER`. Der Mock (Testmodus) antwortet mit den Regeln des
 * Mandatseingangs (`mockRegeln`), „heute“ fragt er bei jeder Anfrage neu ab; `recorded` spielt
 * `recordings` ab (Standard: die aufgezeichneten Antworten zu den Beispielen) und fällt auf den
 * Mock zurück.
 */
export function createAiProvider(
  config: Config,
  recordings: Recordings = AUFNAHMEN,
  heute: () => Date = () => new Date(),
): AiProvider {
  const mock = new MockProvider((req) => mockRegeln(heute())(req));
  switch (config.aiProvider) {
    case 'mock':
      return mock;
    case 'recorded':
      return new RecordedProvider(recordings, mock);
    case 'claude':
      if (!config.anthropicApiKey)
        throw new Error('ANTHROPIC_API_KEY fehlt für AI_PROVIDER=claude.');
      return new ClaudeProvider({ apiKey: config.anthropicApiKey });
    case 'openai-compatible':
      if (!config.openaiCompatUrl || !config.openaiCompatModel) {
        throw new Error(
          'OPENAI_COMPAT_URL und OPENAI_COMPAT_MODEL fehlen für AI_PROVIDER=openai-compatible.',
        );
      }
      return new OpenAICompatibleProvider({
        baseUrl: config.openaiCompatUrl,
        model: config.openaiCompatModel,
        ...(config.openaiCompatKey && { apiKey: config.openaiCompatKey }),
      });
  }
}
