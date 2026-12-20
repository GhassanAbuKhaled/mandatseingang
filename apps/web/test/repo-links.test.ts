import { describe, expect, it } from 'vitest';
import { kurzerCommit, repoLinks } from '../src/lib/repo-links.ts';

describe('repoLinks', () => {
  it('liefert nichts ohne Repository-Adresse', () => {
    expect(repoLinks('')).toBeNull();
  });

  it('baut die Links auf README, Checkliste, Review-Protokoll und Commit', () => {
    const links = repoLinks('https://github.com/beispiel/prototyp-starter/');
    expect(links).toEqual({
      dokumentation: 'https://github.com/beispiel/prototyp-starter#readme',
      checkliste:
        'https://github.com/beispiel/prototyp-starter/blob/main/docs/prototyp-zu-produktion.md',
      reviewProtokoll:
        'https://github.com/beispiel/prototyp-starter/blob/main/docs/review-protokoll.md',
      commit: expect.any(Function),
    });
    expect(links!.commit('0123456789abcdef')).toBe(
      'https://github.com/beispiel/prototyp-starter/commit/0123456789abcdef',
    );
  });

  it('kürzt Commits auf sieben Zeichen', () => {
    expect(kurzerCommit('0123456789abcdef')).toBe('0123456');
  });
});
