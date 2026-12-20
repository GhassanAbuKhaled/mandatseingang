import { z } from 'zod';
import { ProviderError } from './providers/types.ts';
import type { AiProvider, ProviderAnswer } from './providers/types.ts';

export type CheckedResult<T> =
  | {
      ok: true;
      value: T;
      attempts: 1 | 2;
      model: string;
      source: ProviderAnswer['source'];
      recordedAt?: string;
    }
  | {
      ok: false;
      errors: string[];
      attempts: 1 | 2;
      model?: string;
      source?: ProviderAnswer['source'];
      /** Nur wenn der letzte Versuch das Schema erfüllte und erst an `check` scheiterte. */
      lastValue?: T;
    };

export interface CheckedRequest<T> {
  system: string;
  user: string;
  schemaName: string;
  schema: z.ZodType<T>;
  temperature?: number;
}

function retryPrompt(user: string, errors: string[]): string {
  return `${user}\n\nIhre letzte Antwort war ungültig:\n${errors.map((e) => `- ${e}`).join('\n')}\nAntworten Sie erneut, ausschließlich mit gültigem JSON nach dem Schema.`;
}

/**
 * Fragt den Anbieter nach strukturierter Ausgabe, prüft sie gegen das Zod-Schema und `check`
 * (fachliche Prüfungen, liefert Fehlertexte) und fragt bei Fehlern genau einmal mit den
 * Fehlern nach. Ein `ProviderError` zählt als Versuch. Scheitert auch der zweite Versuch nur an
 * `check`, liegt seine Antwort in `lastValue` (z. B. um die Prüfungen anzuzeigen).
 */
export async function generateChecked<T>(
  provider: AiProvider,
  req: CheckedRequest<T>,
  check: (value: T) => string[],
): Promise<CheckedResult<T>> {
  const jsonSchema = z.toJSONSchema(req.schema) as Record<string, unknown>;
  let errors: string[] = [];
  let last: ProviderAnswer | undefined;
  let lastValue: T | undefined;

  for (const attempts of [1, 2] as const) {
    const user = attempts === 1 ? req.user : retryPrompt(req.user, errors);
    lastValue = undefined;
    let answer: ProviderAnswer;
    try {
      answer = await provider.generate({
        system: req.system,
        user,
        schemaName: req.schemaName,
        jsonSchema,
        ...(req.temperature !== undefined && { temperature: req.temperature }),
      });
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      errors = [`Anbieter nicht erreichbar: ${error.message}`];
      continue;
    }
    last = answer;

    const parsed = req.schema.safeParse(answer.data);
    errors = parsed.success
      ? check(parsed.data)
      : parsed.error.issues.map((i) => `${i.path.join('.') || '(Wurzel)'}: ${i.message}`);
    if (parsed.success && errors.length === 0) {
      return {
        ok: true,
        value: parsed.data,
        attempts,
        model: answer.model,
        source: answer.source,
        ...(answer.recordedAt !== undefined && { recordedAt: answer.recordedAt }),
      };
    }
    if (parsed.success) lastValue = parsed.data;
  }

  return {
    ok: false,
    errors,
    attempts: 2,
    ...(last && { model: last.model, source: last.source }),
    ...(lastValue !== undefined && { lastValue }),
  };
}
