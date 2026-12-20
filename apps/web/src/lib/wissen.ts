import { istPassagenDatei, parsePassage, type Passage } from '@plattform/ai';

/**
 * Die Wissensbasis (`wissen/*.md`) im Bundle, nach Dateiname sortiert wie `loadPassages` auf dem
 * Server – gleiche Reihenfolge, gleiche Treffer, gleiche Prompts (Aufzeichnungen passen).
 * Dokumentation wie `QUELLEN.md` gehört nicht dazu.
 */
export const PASSAGEN: readonly Passage[] = Object.entries(
  // Dokumentation (Großbuchstaben, z. B. QUELLEN.md) gar nicht erst ins Bundle laden.
  import.meta.glob<string>(['../../../../wissen/*.md', '!../../../../wissen/[A-Z]*.md'], {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
)
  .map(([pfad, roh]) => ({ name: pfad.split('/').pop() ?? pfad, roh }))
  .filter(({ name }) => istPassagenDatei(name))
  .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  .map(({ name, roh }) => parsePassage(name, roh));
