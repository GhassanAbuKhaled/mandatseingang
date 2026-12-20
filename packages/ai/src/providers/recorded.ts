import { requestKey } from '../hash.ts';
import type { AiProvider, ProviderAnswer, StructuredRequest } from './types.ts';

export type Recordings = Record<string, { model: string; recordedAt: string; data: unknown }>;

/** Spielt aufgezeichnete Antworten ab; ohne Treffer antwortet `fallback` unverändert. */
export class RecordedProvider implements AiProvider {
  readonly name = 'recorded';

  constructor(
    private readonly recordings: Recordings,
    private readonly fallback: AiProvider,
  ) {}

  async generate(req: StructuredRequest): Promise<ProviderAnswer> {
    const key = await requestKey(req);
    const hit = Object.hasOwn(this.recordings, key) ? this.recordings[key] : undefined;
    if (!hit) return this.fallback.generate(req);
    return {
      data: hit.data,
      model: hit.model,
      source: 'aufgezeichnet',
      recordedAt: hit.recordedAt,
    };
  }
}

/** Reicht Anfragen an `provider` durch und merkt sich jede Antwort als Aufzeichnung. */
export function recordingWrapper(provider: AiProvider): {
  provider: AiProvider;
  recordings: Recordings;
} {
  const recordings: Recordings = {};
  return {
    recordings,
    provider: {
      name: provider.name,
      async generate(req) {
        const answer = await provider.generate(req);
        recordings[await requestKey(req)] = {
          model: answer.model,
          recordedAt: new Date().toISOString(),
          data: answer.data,
        };
        return answer;
      },
    },
  };
}
