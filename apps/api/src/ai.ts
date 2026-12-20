import { MockProvider, RecordedProvider, type AiProvider, type Recordings } from '@plattform/ai';
import { ClaudeProvider, OpenAICompatibleProvider } from '@plattform/ai/server';
import type { Config } from './config.ts';

/**
 * Wählt den KI-Anbieter nach `AI_PROVIDER`. Die Vorlage antwortet im Mock mit `{}`; ein Produkt
 * übergibt eigene Regeln (und `recordings` für den Anbieter `recorded`).
 */
export function createAiProvider(config: Config, recordings?: Recordings): AiProvider {
  const mock = new MockProvider(() => ({}));
  switch (config.aiProvider) {
    case 'mock':
      return mock;
    case 'recorded':
      return new RecordedProvider(recordings ?? {}, mock);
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
