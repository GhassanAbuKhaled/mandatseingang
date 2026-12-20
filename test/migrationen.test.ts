import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Regeln für jede Migration (AGENTS.md: neue Tabelle = RLS + Policy + Integrationstest). Was die
// Datenbank daraus macht, prüfen die Integrationstests; hier nur, dass keine Regel vergessen wird.
const ordner = join(import.meta.dirname, '../supabase/migrations');
const dateien = readdirSync(ordner)
  .filter((d) => d.endsWith('.sql'))
  .sort();
const sql = dateien.map((d) => readFileSync(join(ordner, d), 'utf8')).join('\n');
// Ohne Kommentare, damit erklärender Text nicht als Anweisung zählt.
const anweisungen = sql.replace(/--[^\n]*/g, '');

interface Funktion {
  name: string;
  kopf: string;
}

/** Kopf jeder Funktion: alles zwischen `create function name(` und dem Körper `as $$`. */
const funktionen: Funktion[] = [
  ...anweisungen.matchAll(/create (?:or replace )?function\s+([\w.]+)\s*\(([\s\S]*?)\bas \$\$/gi),
].map((m) => ({ name: m[1]!, kopf: m[2]! }));

describe('Migrationen', () => {
  it('sind in der richtigen Reihenfolge: aktuelle_rolle() vor den Fachtabellen', () => {
    expect(dateien.findIndex((d) => d.endsWith('_rollen.sql'))).toBe(0);
    expect(dateien.findIndex((d) => d.endsWith('_mandatseingang.sql'))).toBeGreaterThan(0);
  });

  it('jede Funktion setzt search_path auf leer', () => {
    expect(funktionen.length).toBeGreaterThan(5);
    for (const f of funktionen) expect(f.kopf, f.name).toMatch(/set search_path = ''/i);
  });

  it('jede Funktion: PUBLIC und anon dürfen sie nicht ausführen', () => {
    for (const { name } of funktionen) {
      const schema = name.split('.')[0]!;
      const einzeln = new RegExp(
        `revoke execute on function ${name.replace('.', '\\.')}\\([^)]*\\) from public, anon`,
        'i',
      );
      const ganzesSchema = new RegExp(
        `revoke execute on all functions in schema ${schema} from public, anon`,
        'i',
      );
      expect(einzeln.test(anweisungen) || ganzesSchema.test(anweisungen), name).toBe(true);
    }
  });

  it('security definer nur, wo nötig: Trigger und anfrage_oeffnen()', () => {
    const definer = funktionen.filter((f) => /security definer/i.test(f.kopf)).map((f) => f.name);
    expect(definer.every((n) => n.startsWith('intern.') || n === 'public.anfrage_oeffnen')).toBe(
      true,
    );
  });

  it('jede Tabelle hat RLS, und anon bekommt keine Rechte', () => {
    const tabellen = [...anweisungen.matchAll(/create table (public\.\w+)/gi)].map((m) => m[1]!);
    expect(tabellen.length).toBeGreaterThan(0);
    for (const t of tabellen) {
      expect(anweisungen, t).toMatch(new RegExp(`alter table ${t} enable row level security`, 'i'));
      expect(anweisungen, t).toMatch(new RegExp(`revoke all on[^;]*\\b${t}\\b[^;]*from anon`, 'i'));
      expect(anweisungen, t).not.toMatch(
        new RegExp(`grant [^;]*on[^;]*\\b${t}\\b[^;]*to anon`, 'i'),
      );
      expect(anweisungen, `${t}: kein UPDATE/DELETE für Clients`).not.toMatch(
        new RegExp(`grant[^;]*(update|delete)[^;]*on[^;]*\\b${t}\\b`, 'i'),
      );
    }
  });
});
