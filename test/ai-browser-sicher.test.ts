import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { importGraph, nodeModule } from './import-graph.ts';

const EINSTIEG = resolve(import.meta.dirname, '../packages/ai/src/index.ts');

describe('@plattform/ai: Haupteinstieg ist browser-sicher', () => {
  const { dateien, module } = importGraph(EINSTIEG);

  it('lädt den ganzen Baum (mehr als nur den Einstieg)', () => {
    expect(dateien.size).toBeGreaterThan(5);
  });

  it('importiert weder node:-Module noch Node-Bibliotheken', () => {
    expect(nodeModule(module)).toEqual([]);
  });

  it('importiert das Anthropic-SDK nicht', () => {
    expect([...module].filter((m) => m.startsWith('@anthropic-ai/'))).toEqual([]);
  });

  it('erreicht weder server.ts noch node.ts noch die Netzwerk-Anbieter', () => {
    const verboten = [...dateien].filter((d) =>
      /\/(server|node)\.ts$|\/providers\/(claude|openai-compatible)\.ts$/.test(d),
    );
    expect(verboten).toEqual([]);
  });
});
