export interface StructuredRequest {
  system: string;
  user: string;
  schemaName: string;
  jsonSchema: Record<string, unknown>;
  temperature?: number;
}

export interface ProviderAnswer {
  data: unknown;
  model: string;
  source: 'live' | 'aufgezeichnet' | 'regelbasiert';
  /** Nur bei einem Treffer des `RecordedProvider`. */
  recordedAt?: string;
}

export interface AiProvider {
  readonly name: 'mock' | 'recorded' | 'claude' | 'openai-compatible';
  generate(req: StructuredRequest): Promise<ProviderAnswer>;
}

/** Netzwerk, Zeitüberschreitung, Status ≠ 2xx, Ablehnung oder keine gültige JSON-Antwort. */
export class ProviderError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ProviderError';
  }
}
