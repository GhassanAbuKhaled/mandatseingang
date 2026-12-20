export interface Passage {
  id: string;
  dokument: string;
  titel: string;
  abschnitt?: string;
  art: string;
  text: string;
  quelleUrl?: string;
}

export interface Hit {
  passage: Passage;
  score: number;
  /** Beginnt bei 1. */
  rank: number;
  method: 'bm25' | 'vektor' | 'hybrid';
  /** Getroffene Suchbegriffe (normalisiert); leer bei reiner Vektorsuche. */
  matchedTerms: string[];
  /** Rang in den einzelnen Verfahren (beim Hybrid-Treffer beide, soweit vorhanden). */
  ranks: { bm25?: number; vektor?: number };
}

export interface Retriever {
  readonly method: Hit['method'];
  retrieve(query: string, k: number): Promise<Hit[]>;
}

export interface EmbeddingProvider {
  readonly model: string;
  readonly dimensions: number;
  embed(texts: string[], kind: 'query' | 'passage'): Promise<number[][]>;
}
