import { parseJsonAnswer, withTimeout } from './timeout.ts';
import {
  ProviderError,
  type AiProvider,
  type ProviderAnswer,
  type StructuredRequest,
} from './types.ts';

export interface OpenAICompatibleOptions {
  baseUrl: string;
  model: string;
  apiKey?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 30_000;

/** Beliebiger Server mit OpenAI-kompatibler `/chat/completions`-Schnittstelle, z. B. ein selbst gehostetes LoRA-Modell. */
export class OpenAICompatibleProvider implements AiProvider {
  readonly name = 'openai-compatible';
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly opts: OpenAICompatibleOptions) {
    this.fetchFn = opts.fetch ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async generate(req: StructuredRequest): Promise<ProviderAnswer> {
    const url = `${this.opts.baseUrl.replace(/\/+$/, '')}/chat/completions`;
    const body = {
      model: this.opts.model,
      messages: [
        { role: 'system', content: req.system },
        { role: 'user', content: req.user },
      ],
      ...(req.temperature !== undefined && { temperature: req.temperature }),
      // Bewusst ohne `strict: true`: zod lässt optionale Felder aus `required` weg, das lehnt der
      // strikte Modus von OpenAI ab. Ziel sind vLLM und andere OpenAI-kompatible Server, die das
      // Schema auch so beachten; `generateChecked` prüft die Antwort ohnehin mit zod.
      response_format: {
        type: 'json_schema',
        json_schema: { name: req.schemaName, schema: req.jsonSchema },
      },
    };

    const content = await withTimeout(this.timeoutMs, async (signal) => {
      let response: Response;
      try {
        response = await this.fetchFn(url, {
          method: 'POST',
          signal,
          headers: {
            'content-type': 'application/json',
            ...(this.opts.apiKey && { authorization: `Bearer ${this.opts.apiKey}` }),
          },
          body: JSON.stringify(body),
        });
      } catch (error) {
        throw new ProviderError(
          `Anfrage an ${url} fehlgeschlagen: ${error instanceof Error ? error.message : String(error)}`,
          { cause: error },
        );
      }
      if (!response.ok)
        throw new ProviderError(`Der Anbieter antwortete mit Status ${response.status}`);
      const payload: unknown = await response.json().catch(() => undefined);
      const message = (
        payload as { choices?: Array<{ message?: { content?: unknown } }> } | undefined
      )?.choices?.[0]?.message;
      if (typeof message?.content !== 'string') {
        throw new ProviderError(
          'Die Antwort des Anbieters enthält keinen Text (choices[0].message.content)',
        );
      }
      return message.content;
    });

    return { data: parseJsonAnswer(content), model: this.opts.model, source: 'live' };
  }
}
