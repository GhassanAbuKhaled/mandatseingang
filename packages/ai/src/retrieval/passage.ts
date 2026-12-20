import type { Passage } from './types.ts';

const REQUIRED = ['id', 'dokument', 'titel', 'art'] as const;

function unquote(value: string): string {
  const m = /^(["'])(.*)\1$/.exec(value);
  return m?.[2] ?? value;
}

/**
 * Gehört die Datei zur Wissensbasis? Ja für `*.md`; nein für Dokumentation mit Namen in
 * Großbuchstaben wie `QUELLEN.md` oder `README.md`. Pfade sind erlaubt (z. B. aus `import.meta.glob`).
 */
export function istPassagenDatei(pfad: string): boolean {
  const name = pfad.split('/').pop() ?? '';
  return name.endsWith('.md') && !/^[A-Z0-9_-]+\.md$/.test(name);
}

/** Liest eine Markdown-Datei mit einfachem Kopfbereich (`schlüssel: wert`) zwischen `---`-Zeilen. */
export function parsePassage(fileName: string, raw: string): Passage {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/.exec(
    raw.replace(/^\uFEFF/, ''),
  );
  if (!m) throw new Error(`${fileName}: Der Kopfbereich zwischen "---" fehlt.`);
  const fields = new Map<string, string>();
  for (const line of (m[1] ?? '').split(/\r?\n/)) {
    const kv = /^([a-z_]+):\s*(.*?)\s*$/.exec(line);
    if (kv?.[1]) fields.set(kv[1], unquote(kv[2] ?? ''));
  }
  for (const key of REQUIRED) {
    if (!fields.get(key))
      throw new Error(`${fileName}: Pflichtfeld "${key}" fehlt im Kopfbereich.`);
  }
  const text = (m[2] ?? '').trim();
  if (!text) throw new Error(`${fileName}: Der Text unter dem Kopfbereich ist leer.`);
  const passage: Passage = {
    id: fields.get('id')!,
    dokument: fields.get('dokument')!,
    titel: fields.get('titel')!,
    art: fields.get('art')!,
    text,
  };
  const abschnitt = fields.get('abschnitt');
  if (abschnitt) passage.abschnitt = abschnitt;
  const quelleUrl = fields.get('quelle_url');
  if (quelleUrl) passage.quelleUrl = quelleUrl;
  return passage;
}
