// Browser-sicherer Einstieg (der Demo-Modus bündelt ihn): Typen, Mock, Aufzeichnung, geprüfte
// Generierung. Keine Node-Importe, kein Anthropic-SDK. Die Netzwerk-Anbieter stehen in `./server.ts`.
export { generateChecked, type CheckedRequest, type CheckedResult } from './checked.ts';
export { requestKey } from './hash.ts';
export { MockProvider } from './providers/mock.ts';
export { RecordedProvider, recordingWrapper, type Recordings } from './providers/recorded.ts';
export {
  ProviderError,
  type AiProvider,
  type ProviderAnswer,
  type StructuredRequest,
} from './providers/types.ts';
export type { EmbeddingProvider, Hit, Passage, Retriever } from './retrieval/types.ts';
export { tokenize } from './retrieval/tokenize.ts';
export { Bm25Retriever } from './retrieval/bm25.ts';
export { VectorRetriever } from './retrieval/vector.ts';
export { HybridRetriever } from './retrieval/hybrid.ts';
export { istPassagenDatei, parsePassage } from './retrieval/passage.ts';
export { evaluate, type EvalCase, type EvalReport } from './eval/evaluate.ts';
export {
  jsonPfadZu,
  messungJson,
  messungMarkdown,
  messungTabelle,
  standBerlin,
  type Messung,
} from './eval/messung.ts';
