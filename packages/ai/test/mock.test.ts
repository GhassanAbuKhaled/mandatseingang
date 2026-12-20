import { describe, expect, it } from 'vitest';
import { MockProvider } from '../src/index.ts';
import { req } from './fixtures.ts';

describe('MockProvider', () => {
  it('liefert die Ausgabe der Regel mit Quelle regelbasiert', async () => {
    const mock = new MockProvider((r) => ({ echo: r.user }));
    expect(mock.name).toBe('mock');
    expect(await mock.generate(req)).toEqual({
      data: { echo: 'Frage' },
      model: 'regelbasiert',
      source: 'regelbasiert',
    });
  });
});
