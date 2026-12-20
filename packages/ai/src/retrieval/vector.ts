import type { EmbeddingProvider, Hit, Passage, Retriever } from './types.ts';

function cosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

/** Kosinus-Suche im Speicher. Vorberechnete Vektoren (id → Vektor) sparen das Einbetten. */
export class VectorRetriever implements Retriever {
  readonly method = 'vektor' as const;
  private vectors?: Promise<number[][]>;

  constructor(
    private readonly passages: Passage[],
    private readonly embeddings: EmbeddingProvider,
    private readonly precomputed?: ReadonlyMap<string, number[]>,
  ) {}

  private passageVectors(): Promise<number[][]> {
    this.vectors ??= (async () => {
      const missing = this.passages.filter((p) => !this.precomputed?.has(p.id));
      const embedded =
        missing.length > 0
          ? await this.embeddings.embed(
              missing.map((p) => [p.titel, p.text].join('\n')),
              'passage',
            )
          : [];
      const byId = new Map(missing.map((p, i) => [p, embedded[i] ?? []] as const));
      return this.passages.map((p) => this.precomputed?.get(p.id) ?? byId.get(p) ?? []);
    })();
    // Ein Fehlschlag soll nicht dauerhaft gemerkt werden.
    this.vectors.catch(() => (this.vectors = undefined));
    return this.vectors;
  }

  async retrieve(query: string, k: number): Promise<Hit[]> {
    if (k <= 0 || this.passages.length === 0) return [];
    const vectors = await this.passageVectors();
    const [q] = await this.embeddings.embed([query], 'query');
    if (!q) return [];
    return this.passages
      .map((passage, i) => ({ passage, score: cosine(q, vectors[i] ?? []) }))
      .filter((s) => s.score > 0)
      .sort((x, y) => y.score - x.score)
      .slice(0, k)
      .map((s, i) => ({
        passage: s.passage,
        score: s.score,
        rank: i + 1,
        method: 'vektor' as const,
        matchedTerms: [],
        ranks: { vektor: i + 1 },
      }));
  }
}
