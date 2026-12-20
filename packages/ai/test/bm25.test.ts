import { describe, expect, it } from 'vitest';
import { Bm25Retriever, type Passage } from '../src/index.ts';

const p = (id: string, text: string, titel = id): Passage => ({
  id,
  dokument: 'doc',
  titel,
  art: 'anleitung',
  text,
});

const corpus = [
  p('a', 'Rollen steuern den Zugriff auf Akten.'),
  p('b', 'Die Kündigung braucht eine Frist und eine Begründung.'),
  p('c', 'Akten werden in der Datenbank gespeichert.'),
];

describe('Bm25Retriever', () => {
  it('stellt die Passage mit dem seltenen Begriff nach vorn', async () => {
    const hits = await new Bm25Retriever(corpus).retrieve('Kündigungen Akten', 3);
    expect(hits[0]?.passage.id).toBe('b');
    expect(hits.map((h) => h.rank)).toEqual([1, 2, 3]);
    expect(hits[0]?.method).toBe('bm25');
    expect(hits[0]?.ranks).toEqual({ bm25: 1 });
  });
  it('nennt die getroffenen Suchbegriffe', async () => {
    const hits = await new Bm25Retriever(corpus).retrieve('Kündigung Akten Zugriff', 5);
    const byId = new Map(hits.map((h) => [h.passage.id, h]));
    expect(byId.get('a')?.matchedTerms).toEqual(['akten', 'zugriff']);
    expect(byId.get('b')?.matchedTerms).toEqual(['kundig']);
  });
  it('findet nichts bei reinen Stoppwörtern, unbekannten Begriffen oder k = 0', async () => {
    const r = new Bm25Retriever(corpus);
    expect(await r.retrieve('der die und', 3)).toEqual([]);
    expect(await r.retrieve('Quantenphysik', 3)).toEqual([]);
    expect(await r.retrieve('Akten', 0)).toEqual([]);
  });
  it('begrenzt die Treffer auf k', async () => {
    expect(await new Bm25Retriever(corpus).retrieve('Akten', 1)).toHaveLength(1);
  });
  it('verträgt ein leeres Korpus und doppelte ids', async () => {
    expect(await new Bm25Retriever([]).retrieve('Akten', 3)).toEqual([]);
    const dup = new Bm25Retriever([p('x', 'Akten eins'), p('x', 'Akten zwei')]);
    expect(await dup.retrieve('Akten', 5)).toHaveLength(2);
  });
  it('wertet den Titel mit', async () => {
    const r = new Bm25Retriever([p('t', 'nichts', 'Kündigung'), p('u', 'nichts')]);
    expect((await r.retrieve('Kündigung', 3)).map((h) => h.passage.id)).toEqual(['t']);
  });
});
