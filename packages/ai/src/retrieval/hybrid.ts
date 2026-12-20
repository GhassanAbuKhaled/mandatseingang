import type { Hit, Passage, Retriever } from './types.ts';

/** Reciprocal Rank Fusion: Summe aus 1 / (rrfK + Rang) über die besten `candidates` jedes Verfahrens. */
export class HybridRetriever implements Retriever {
  readonly method = 'hybrid' as const;
  private readonly rrfK: number;
  private readonly candidates: number;

  constructor(
    private readonly retrievers: Retriever[],
    opts: { rrfK?: number; candidates?: number } = {},
  ) {
    this.rrfK = opts.rrfK ?? 60;
    this.candidates = opts.candidates ?? 20;
  }

  async retrieve(query: string, k: number): Promise<Hit[]> {
    if (k <= 0) return [];
    const lists = await Promise.all(this.retrievers.map((r) => r.retrieve(query, this.candidates)));
    const merged = new Map<
      string,
      { passage: Passage; score: number; terms: Set<string>; ranks: Hit['ranks'] }
    >();
    for (const list of lists) {
      for (const hit of list.slice(0, this.candidates)) {
        const entry = merged.get(hit.passage.id) ?? {
          passage: hit.passage,
          score: 0,
          terms: new Set<string>(),
          ranks: {},
        };
        entry.score += 1 / (this.rrfK + hit.rank);
        for (const t of hit.matchedTerms) entry.terms.add(t);
        if (hit.method !== 'hybrid') entry.ranks[hit.method] = hit.rank;
        merged.set(hit.passage.id, entry);
      }
    }
    return [...merged.values()]
      .sort((x, y) => y.score - x.score)
      .slice(0, k)
      .map((e, i) => ({
        passage: e.passage,
        score: e.score,
        rank: i + 1,
        method: 'hybrid' as const,
        matchedTerms: [...e.terms],
        ranks: e.ranks,
      }));
  }
}
