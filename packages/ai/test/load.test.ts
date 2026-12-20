import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadPassages } from '../src/node.ts';

const passage = (id: string, text = 'Inhalt') =>
  `---\nid: ${id}\ndokument: Test\ntitel: Titel ${id}\nart: anleitung\n---\n${text}\n`;

describe('loadPassages', () => {
  let ordner = '';
  beforeEach(async () => {
    ordner = await mkdtemp(join(tmpdir(), 'passagen-'));
  });
  afterEach(async () => {
    await rm(ordner, { recursive: true, force: true });
  });

  it('liest alle .md-Dateien nach Dateiname sortiert', async () => {
    await writeFile(join(ordner, 'b.md'), passage('zwei'));
    await writeFile(join(ordner, 'a.md'), passage('eins'));
    await writeFile(join(ordner, 'hinweis.txt'), 'kein Markdown');
    expect((await loadPassages(ordner)).map((p) => p.id)).toEqual(['eins', 'zwei']);
  });

  it('überspringt Dokumentation mit Großbuchstaben-Namen (QUELLEN.md, README.md)', async () => {
    await writeFile(join(ordner, 'a.md'), passage('eins'));
    await writeFile(join(ordner, 'QUELLEN.md'), '# Quellen\n\nKein Kopfbereich.\n');
    await writeFile(join(ordner, 'README.md'), '# Hinweis\n');
    expect((await loadPassages(ordner)).map((p) => p.id)).toEqual(['eins']);
  });

  it('lehnt doppelte IDs mit deutscher Meldung ab und nennt beide Dateien', async () => {
    await writeFile(join(ordner, 'erste.md'), passage('gleich'));
    await writeFile(join(ordner, 'zweite.md'), passage('gleich', 'Anderer Inhalt'));
    await expect(loadPassages(ordner)).rejects.toThrow(
      'Doppelte Passage-ID „gleich“ in erste.md und zweite.md.',
    );
  });
});
