import { describe, expect, it } from 'vitest';
import { evaluate, type Hit, type Retriever } from '../src/index.ts';

const lists: Record<string, string[]> = {
  q1: ['a', 'x', 'y'],
  q2: ['x', 'b', 'y'],
  q3: ['x', 'y', 'z', 'w', 'c'],
  q4: ['x', 'y'],
  q5: ['x', 'y', 'z', 'w', 'v', 'u', 't', 's', 'r', 'q', 'd'],
};
const stub: Retriever = {
  method: 'bm25',
  async retrieve(q, k) {
    return (lists[q] ?? []).slice(0, k).map((id, i): Hit => ({
      passage: { id, dokument: 'd', titel: id, art: 'x', text: id },
      score: 1,
      rank: i + 1,
      method: 'bm25',
      matchedTerms: [],
      ranks: { bm25: i + 1 },
    }));
  },
};

describe('evaluate', () => {
  it('berechnet Hit@k und MRR (Top 10)', async () => {
    const report = await evaluate(stub, [
      { id: '1', anfrage: 'q1', erwartet: ['a'] },
      { id: '2', anfrage: 'q2', erwartet: ['b', 'zz'] },
      { id: '3', anfrage: 'q3', erwartet: ['c'] },
      { id: '4', anfrage: 'q4', erwartet: ['nope'] },
      { id: '5', anfrage: 'q5', erwartet: ['d'] },
    ]);
    expect(report.method).toBe('bm25');
    expect(report.k).toBe(3);
    expect(report.cases.map((c) => c.firstRelevantRank)).toEqual([1, 2, 5, null, null]);
    expect(report.hitAtK).toBeCloseTo(2 / 5, 12);
    expect(report.mrr).toBeCloseTo((1 + 0.5 + 0.2) / 5, 12);
  });
  it('liefert 0 bei keinen Fällen', async () => {
    expect(await evaluate(stub, [])).toMatchObject({ hitAtK: 0, mrr: 0, cases: [] });
  });
});
