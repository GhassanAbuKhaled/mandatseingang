import { describe, expect, it } from 'vitest';
import { HybridRetriever, type Hit, type Retriever } from '../src/index.ts';

function stub(method: 'bm25' | 'vektor', ids: string[]): Retriever {
  return {
    method,
    async retrieve(_q, k) {
      return ids.slice(0, k).map((id, i): Hit => ({
        passage: { id, dokument: 'd', titel: id, art: 'x', text: id },
        score: 10 - i,
        rank: i + 1,
        method,
        matchedTerms: method === 'bm25' ? [`t${id}`] : [],
        ranks: { [method]: i + 1 },
      }));
    },
  };
}

describe('HybridRetriever', () => {
  const make = (opts?: { rrfK?: number; candidates?: number }) =>
    new HybridRetriever([stub('bm25', ['A', 'B', 'C']), stub('vektor', ['C', 'A', 'D'])], opts);

  it('verschmilzt per Reciprocal Rank Fusion', async () => {
    const hits = await make().retrieve('q', 10);
    expect(hits.map((h) => h.passage.id)).toEqual(['A', 'C', 'B', 'D']);
    expect(hits[0]?.score).toBeCloseTo(1 / 61 + 1 / 62, 12);
    expect(hits[1]?.score).toBeCloseTo(1 / 63 + 1 / 61, 12);
    expect(hits[2]?.score).toBeCloseTo(1 / 62, 12);
    expect(hits[3]?.score).toBeCloseTo(1 / 63, 12);
    expect(hits[0]).toMatchObject({ method: 'hybrid', rank: 1, ranks: { bm25: 1, vektor: 2 } });
    expect(hits[1]?.ranks).toEqual({ bm25: 3, vektor: 1 });
    expect(hits[3]?.ranks).toEqual({ vektor: 3 });
    expect(hits[0]?.matchedTerms).toEqual(['tA']);
  });
  it('begrenzt auf k und achtet rrfK und candidates', async () => {
    expect(await make().retrieve('q', 2)).toHaveLength(2);
    expect(await make().retrieve('q', 0)).toEqual([]);
    const hits = await make({ rrfK: 10, candidates: 2 }).retrieve('q', 10);
    expect(hits.map((h) => h.passage.id)).toEqual(['A', 'C', 'B']);
    expect(hits[0]?.score).toBeCloseTo(1 / 11 + 1 / 12, 12);
  });
  it('verträgt keine Anbieter und leere Ergebnisse', async () => {
    expect(await new HybridRetriever([]).retrieve('q', 3)).toEqual([]);
    expect(await new HybridRetriever([stub('bm25', [])]).retrieve('q', 3)).toEqual([]);
  });
});
