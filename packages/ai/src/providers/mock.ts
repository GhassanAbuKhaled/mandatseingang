import type { AiProvider, ProviderAnswer, StructuredRequest } from './types.ts';

/** Regelbasierter Ersatz ohne Netzwerk: die Regel liefert die Antwort. */
export class MockProvider implements AiProvider {
  readonly name = 'mock';

  constructor(private readonly rules: (req: StructuredRequest) => unknown) {}

  async generate(req: StructuredRequest): Promise<ProviderAnswer> {
    return { data: this.rules(req), model: 'regelbasiert', source: 'regelbasiert' };
  }
}
