import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..');

function markdownIn(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return markdownIn(path);
    return path.endsWith('.md') ? [path] : [];
  });
}

const files = [
  join(root, 'README.md'),
  join(root, 'AGENTS.md'),
  ...(existsSync(join(root, 'docs')) ? markdownIn(join(root, 'docs')) : []),
];

/** Relative Ziele aller Markdown-Links `[Text](ziel)`, ohne Webadressen und reine Anker. */
function relativeLinks(markdown: string): string[] {
  const withoutCode = markdown.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  return [...withoutCode.matchAll(/\]\(([^)\s]+)\)/g)]
    .map((m) => m[1] ?? '')
    .filter((target) => !/^([a-z]+:|#)/i.test(target))
    .map((target) => target.split('#')[0] ?? '');
}

describe('Dokumentation', () => {
  it('enthält die vorgesehenen Dateien', () => {
    for (const file of [
      'README.md',
      'AGENTS.md',
      'CLAUDE.md',
      'docs/prototyp-zu-produktion.md',
      'docs/adr/0001-login-ueber-supabase.md',
      'docs/adr/0002-vertrag-zuerst.md',
      'docs/adr/0003-prompting-rag-oder-lora.md',
      'docs/adr/0004-freigaben-und-releases.md',
    ]) {
      expect(existsSync(join(root, file)), file).toBe(true);
    }
  });

  it('CLAUDE.md verweist nur auf AGENTS.md', () => {
    expect(readFileSync(join(root, 'CLAUDE.md'), 'utf8').trim()).toBe('@AGENTS.md');
  });

  it('AGENTS.md hat höchstens 80 Zeilen', () => {
    const lines = readFileSync(join(root, 'AGENTS.md'), 'utf8').trimEnd().split('\n');
    expect(lines.length).toBeLessThanOrEqual(80);
  });

  describe.each(files.map((file) => [relative(root, file), file] as const))('%s', (_name, file) => {
    it('verlinkt nur auf vorhandene Dateien', () => {
      const missing = relativeLinks(readFileSync(file, 'utf8')).filter(
        (target) => target !== '' && !existsSync(resolve(dirname(file), target)),
      );
      expect(missing).toEqual([]);
    });
  });
});
