import Anthropic from '@anthropic-ai/sdk';
import { transformJSONSchema } from '@anthropic-ai/sdk/lib/transform-json-schema';
import { parseJsonAnswer, withTimeout } from './timeout.ts';
import {
  ProviderError,
  type AiProvider,
  type ProviderAnswer,
  type StructuredRequest,
} from './types.ts';

export interface ClaudeProviderOptions {
  apiKey: string;
  /** Standard: `claude-sonnet-5-5`. */
  model?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

const DEFAULT_MODEL = 'claude-sonnet-5-5';
const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * Claude über die Messages API mit strukturierter Ausgabe (`output_config.format` = json_schema).
 * Das Schema geht durch `transformJSONSchema` aus dem SDK: Die API kennt nur einen Teil von JSON
 * Schema (kein `$schema`, `minLength`, `minimum`/`maximum` …); solche Grenzen landen in der
 * Beschreibung und werden danach von `generateChecked` mit zod geprüft.
 * Kein `temperature`: Claude Sonnet 5.5 lehnt abweichende Sampling-Parameter ab. Lehnt das Modell aus
 * Sicherheitsgründen ab, versucht der Server per `fallbacks: 'default'` ein Ersatzmodell.
 */
export class ClaudeProvider implements AiProvider {
  readonly name = 'claude';
  private readonly client: Anthropic;
  private readonly model: string;
  private readonly timeoutMs: number;

  constructor(opts: ClaudeProviderOptions) {
    this.model = opts.model ?? DEFAULT_MODEL;
    this.timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    // Wiederholungen übernimmt `generateChecked`, nicht das SDK.
    this.client = new Anthropic({
      apiKey: opts.apiKey,
      maxRetries: 0,
      ...(opts.fetch && { fetch: opts.fetch }),
    });
  }

  async generate(req: StructuredRequest): Promise<ProviderAnswer> {
    let message;
    try {
      message = await withTimeout(this.timeoutMs, (signal) =>
        this.client.beta.messages.create(
          {
            model: this.model,
            max_tokens: 16_000,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            system: req.system,
            messages: [{ role: 'user', content: req.user }],
            output_config: {
              format: { type: 'json_schema', schema: transformJSONSchema(req.jsonSchema) },
            },
          },
          { signal },
        ),
      );
    } catch (error) {
      if (error instanceof ProviderError) throw error;
      throw new ProviderError(
        `Anfrage an Claude fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }

    if (message.stop_reason === 'refusal') {
      throw new ProviderError('Claude hat die Anfrage abgelehnt');
    }
    if (message.stop_reason === 'max_tokens') {
      throw new ProviderError('Die Antwort von Claude wurde abgeschnitten (max_tokens)');
    }
    const text = message.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('');
    return { data: parseJsonAnswer(text), model: message.model || this.model, source: 'live' };
  }
}
