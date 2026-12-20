import { tokenize } from './tokenize.ts';
import type { Hit, Passage, Retriever } from './types.ts';

interface Doc {
  passage: Passage;
  tf: Map<string, number>;
  length: number;
}

/** BM25 über Titel, Abschnitt und Text; läuft ohne Netzwerk, auch im Browser. */
export class Bm25Retriever implements Retriever {
  readonly method = 'bm25' as const;
  private readonly docs: Doc[];
  private readonly df = new Map<string, number>();
  private readonly avgLength: number;
  private readonly k1: number;
  private readonly b: number;

  constructor(passages: Passage[], opts: { k1?: number; b?: number } = {}) {
    this.k1 = opts.k1 ?? 1.2;
    this.b = opts.b ?? 0.75;
    this.docs = passages.map((passage) => {
      const tokens = tokenize([passage.titel, passage.abschnitt ?? '', passage.text].join(' '));
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      for (const t of tf.keys()) this.df.set(t, (this.df.get(t) ?? 0) + 1);
      return { passage, tf, length: tokens.length };
    });
    this.avgLength = this.docs.reduce((sum, d) => sum + d.length, 0) / (this.docs.length || 1);
  }

  async retrieve(query: string, k: number): Promise<Hit[]> {
    if (k <= 0 || this.docs.length === 0) return [];
    const terms = [...new Set(tokenize(query))];
    const n = this.docs.length;
    const scored: { doc: Doc; score: number; matched: string[] }[] = [];
    for (const doc of this.docs) {
      let score = 0;
      const matched: string[] = [];
      for (const term of terms) {
        const f = doc.tf.get(term);
        if (!f) continue;
        const df = this.df.get(term) ?? 0;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        const norm = 1 - this.b + this.b * (doc.length / (this.avgLength || 1));
        score += (idf * f * (this.k1 + 1)) / (f + this.k1 * norm);
        matched.push(term);
      }
      if (score > 0) scored.push({ doc, score, matched });
    }
    // Stabil: bei gleichem Score gilt die Reihenfolge im Korpus.
    scored.sort((x, y) => y.score - x.score);
    return scored.slice(0, k).map((s, i) => ({
      passage: s.doc.passage,
      score: s.score,
      rank: i + 1,
      method: 'bm25',
      matchedTerms: s.matched,
      ranks: { bm25: i + 1 },
    }));
  }
}
