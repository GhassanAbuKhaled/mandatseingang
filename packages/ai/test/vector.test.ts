import { describe, expect, it } from 'vitest';
import { VectorRetriever, type EmbeddingProvider, type Passage } from '../src/index.ts';

const p = (id: string): Passage => ({ id, dokument: 'd', titel: id, art: 'anleitung', text: id });
const vectors: Record<string, number[]> = {
  a: [1, 0],
  b: [0.7, 0.7],
  c: [0, 1],
  frage: [1, 0.1],
};
const calls: { texts: string[]; kind: string }[] = [];
const fake: EmbeddingProvider = {
  model: 'fake',
  dimensions: 2,
  async embed(texts, kind) {
    calls.push({ texts, kind });
    return texts.map((t) => vectors[t.split('\n')[0] ?? ''] ?? [0, 0]);
  },
};

describe('VectorRetriever', () => {
  it('sortiert nach Kosinus-Ähnlichkeit', async () => {
    calls.length = 0;
    const r = new VectorRetriever([p('a'), p('b'), p('c')], fake);
    const hits = await r.retrieve('frage', 2);
    expect(hits.map((h) => h.passage.id)).toEqual(['a', 'b']);
    expect(hits.map((h) => h.rank)).toEqual([1, 2]);
    expect(hits[0]?.method).toBe('vektor');
    expect(hits[0]?.ranks).toEqual({ vektor: 1 });
    expect(hits[0]?.score).toBeGreaterThan(hits[1]!.score);
    expect(calls.map((c) => c.kind)).toEqual(['passage', 'query']);
  });
  it('nutzt vorberechnete Vektoren und bettet Passagen nur einmal ein', async () => {
    calls.length = 0;
    const pre = new Map([
      ['a', [0, 1]],
      ['b', [1, 0]],
    ]);
    const r = new VectorRetriever([p('a'), p('b')], fake, pre);
    expect((await r.retrieve('frage', 1))[0]?.passage.id).toBe('b');
    await r.retrieve('frage', 1);
    expect(calls.map((c) => c.kind)).toEqual(['query', 'query']);
  });
  it('liefert nichts bei leerem Korpus, k = 0 oder Nullvektor', async () => {
    expect(await new VectorRetriever([], fake).retrieve('frage', 3)).toEqual([]);
    expect(await new VectorRetriever([p('a')], fake).retrieve('frage', 0)).toEqual([]);
    expect(await new VectorRetriever([p('a')], fake).retrieve('unbekannt', 3)).toEqual([]);
  });
});
