import type { Retriever } from '../retrieval/types.ts';

export interface EvalCase {
  id: string;
  anfrage: string;
  /** Ids der Passagen, die als Treffer gelten. */
  erwartet: string[];
  rechtsgebiet?: string;
}

export interface EvalReport {
  method: string;
  k: number;
  hitAtK: number;
  mrr: number;
  cases: { id: string; firstRelevantRank: number | null }[];
}

const MRR_DEPTH = 10;

/** Hit@k und MRR (über die ersten 10 Treffer); ein Fall ohne Treffer zählt 0. */
export async function evaluate(
  retriever: Retriever,
  cases: EvalCase[],
  k = 3,
): Promise<EvalReport> {
  const results: EvalReport['cases'] = [];
  for (const c of cases) {
    const hits = await retriever.retrieve(c.anfrage, Math.max(k, MRR_DEPTH));
    const wanted = new Set(c.erwartet);
    const first = hits.slice(0, MRR_DEPTH).find((h) => wanted.has(h.passage.id));
    results.push({ id: c.id, firstRelevantRank: first ? first.rank : null });
  }
  const n = results.length || 1;
  const hit = results.filter((r) => r.firstRelevantRank !== null && r.firstRelevantRank <= k);
  const rr = results.reduce(
    (sum, r) => sum + (r.firstRelevantRank ? 1 / r.firstRelevantRank : 0),
    0,
  );
  return { method: retriever.method, k, hitAtK: hit.length / n, mrr: rr / n, cases: results };
}
