import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildEnvAdmin,
  buildEnvLocal,
  parseStatusEnv,
  secretKeyWarning,
} from '../scripts/lib/env.mjs';

const root = join(import.meta.dirname, '..');

// Format wie `supabase status -o env`: Werte in doppelten Anführungszeichen (Schlüssel sind Dummys).
const STATUS = `ANON_KEY="eyJdummy.anon.key"
API_URL="http://127.0.0.1:55431"
DB_URL="postgresql://postgres:postgres@127.0.0.1:55432/postgres"
PUBLISHABLE_KEY="sb_publishable_dummy"
SECRET_KEY="sb_secret_dummy"
JWT_SECRET="super-secret"
`;

describe('parseStatusEnv', () => {
  it('liest KEY="Wert" und entfernt die Anführungszeichen', () => {
    const status = parseStatusEnv(STATUS);
    expect(status.API_URL).toBe('http://127.0.0.1:55431');
    expect(status.PUBLISHABLE_KEY).toBe('sb_publishable_dummy');
    expect(status.SECRET_KEY).toBe('sb_secret_dummy');
    expect(status.DB_URL).toBe('postgresql://postgres:postgres@127.0.0.1:55432/postgres');
  });

  it('kommt mit unquotierten Werten, Leerzeilen, Kommentaren und CRLF zurecht', () => {
    expect(parseStatusEnv('# Hinweis\r\nA=1\r\n\r\nB="zwei=2"\r\nkaputt\r\n')).toEqual({
      A: '1',
      B: 'zwei=2',
    });
  });
});

describe('buildEnvLocal', () => {
  const text = buildEnvLocal(parseStatusEnv(STATUS));
  const lines = text.split('\n');

  it('enthält die fünf Variablen für API und Web mit den Werten aus dem Status', () => {
    // Zeilenweise: `VITE_…`-Zeilen dürfen die unpräfixierten nicht miterfüllen.
    expect(lines).toContain('SUPABASE_URL=http://127.0.0.1:55431');
    expect(lines).toContain('SUPABASE_PUBLISHABLE_KEY=sb_publishable_dummy');
    expect(lines).toContain('VITE_SUPABASE_URL=http://127.0.0.1:55431');
    expect(lines).toContain('VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_dummy');
  });

  it('Mandatseingang: aufgezeichnete KI-Antworten und der Stichtag der Beispiele', () => {
    expect(lines).toContain('AI_PROVIDER=recorded');
    expect(lines).toContain('STICHTAG=2026-12-20');
    expect(lines).not.toContain('AI_PROVIDER=mock');
  });

  it('erzeugt ein zufälliges Passwort für den KI-Dienst, je Aufruf ein anderes', () => {
    const passwort = (text: string) =>
      text
        .split('\n')
        .find((l) => l.startsWith('KI_DIENST_PASSWORT='))
        ?.split('=')[1];
    const erstes = passwort(text);
    expect(erstes).toMatch(/^[A-Za-z0-9_-]{32,}$/);
    expect(passwort(buildEnvLocal(parseStatusEnv(STATUS)))).not.toBe(erstes);
    expect(buildEnvLocal(parseStatusEnv(STATUS), '', () => 'fest').split('\n')).toContain(
      'KI_DIENST_PASSWORT=fest',
    );
  });

  it('behält ein vorhandenes KI-Dienst-Passwort, einen eigenen Stichtag und Anbieter', () => {
    const next = buildEnvLocal(
      parseStatusEnv(STATUS),
      'KI_DIENST_PASSWORT=bleibt\nSTICHTAG=2027-01-15\nAI_PROVIDER=mock\n',
      () => 'neu',
    ).split('\n');
    expect(next).toContain('KI_DIENST_PASSWORT=bleibt');
    expect(next).not.toContain('KI_DIENST_PASSWORT=neu');
    expect(next).toContain('STICHTAG=2027-01-15');
    expect(next).not.toContain('STICHTAG=2026-12-20');
    expect(next).toContain('AI_PROVIDER=mock');
    expect(next.filter((l) => l.startsWith('KI_DIENST_PASSWORT='))).toHaveLength(1);
  });

  it('nennt im Kopf, dass das Setup die lokale Datenbank zurücksetzt', () => {
    expect(lines[1]).toContain('supabase db reset');
  });

  it('behält fremde Schlüssel (ANTHROPIC_API_KEY, AI_PROVIDER) und ersetzt die verwalteten', () => {
    const next = buildEnvLocal(
      parseStatusEnv(STATUS),
      '# alt\nSUPABASE_URL=http://alt\nVITE_SUPABASE_URL=http://alt\nAI_PROVIDER=claude\nANTHROPIC_API_KEY=sk-dummy\n',
    ).split('\n');
    expect(next).toContain('ANTHROPIC_API_KEY=sk-dummy');
    expect(next).toContain('AI_PROVIDER=claude');
    expect(next).not.toContain('AI_PROVIDER=recorded');
    expect(next).toContain('SUPABASE_URL=http://127.0.0.1:55431');
    expect(next).toContain('VITE_SUPABASE_URL=http://127.0.0.1:55431');
    expect(next).not.toContain('SUPABASE_URL=http://alt');
    expect(next.filter((l) => l.startsWith('SUPABASE_URL='))).toHaveLength(1);
  });

  it('beginnt mit dem deutschen Hinweis und verrät nicht mehr als nötig', () => {
    expect(text.startsWith('# Lokal, nicht einchecken')).toBe(true);
    expect(text).not.toContain('super-secret');
    expect(text).not.toContain('VITE_SUPABASE_SECRET');
    // Der geheime Schlüssel gehört nicht in die Datei, die der API-Prozess lädt.
    expect(text).not.toContain('SUPABASE_SECRET_KEY');
    expect(text).not.toContain('sb_secret_dummy');
  });

  it('nennt fehlende Status-Werte', () => {
    expect(() => buildEnvLocal({ API_URL: 'x' })).toThrow(/PUBLISHABLE_KEY/);
  });

  it('entfernt geheime Schlüssel aus einer alten .env.local, behält den Rest', () => {
    const alt =
      'SUPABASE_SECRET_KEY=sb_secret_abc\nANTHROPIC_API_KEY=sk-dummy\n  SUPABASE_SERVICE_ROLE_KEY=eyJ.alt\n';
    const next = buildEnvLocal(parseStatusEnv(STATUS), alt);
    expect(next).not.toContain('SUPABASE_SECRET_KEY');
    expect(next).not.toContain('sb_secret_abc');
    expect(next).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
    expect(next.split('\n')).toContain('ANTHROPIC_API_KEY=sk-dummy');
  });
});

describe('secretKeyWarning', () => {
  it('warnt auf Deutsch und nennt die entfernten Schlüssel', () => {
    const warnung = secretKeyWarning(
      'SUPABASE_SECRET_KEY=sb_secret_abc\nSUPABASE_SERVICE_ROLE_KEY=x\n',
    );
    expect(warnung).toMatch(
      /^\.env\.local enthielt SUPABASE_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY/,
    );
    expect(warnung).toContain('.env.admin.local');
    expect(warnung).not.toContain('sb_secret_abc');
  });

  it('schweigt ohne geheime Schlüssel', () => {
    expect(secretKeyWarning('ANTHROPIC_API_KEY=sk\n# SUPABASE_SECRET_KEY=alt\n')).toBeNull();
    expect(secretKeyWarning('')).toBeNull();
  });
});

describe('Env-Vorlagen', () => {
  const beispiel = readFileSync(join(root, '.env.example'), 'utf8');
  const admin = readFileSync(join(root, '.env.admin.example'), 'utf8');
  const variablen = (text: string) =>
    [...text.matchAll(/^#?\s*([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]);

  it('.env.example enthält den geheimen Schlüssel nicht, .env.admin.example nur ihn', () => {
    expect(variablen(beispiel)).not.toContain('SUPABASE_SECRET_KEY');
    expect(variablen(admin)).toEqual(['SUPABASE_SECRET_KEY']);
    expect(admin).toContain('nur in .env.admin.local');
  });

  it('.env.example nennt die Build-Variablen der Web-App', () => {
    for (const name of ['VITE_DEMO', 'VITE_BASE', 'VITE_REPO_URL', 'VITE_VERSION', 'VITE_COMMIT']) {
      expect(variablen(beispiel), name).toContain(name);
    }
  });

  it('beide Vorlagen sind eingecheckt (nicht von .gitignore erfasst)', () => {
    const ignoriert = (datei: string) => {
      try {
        execFileSync('git', ['check-ignore', '-q', datei], { cwd: root });
        return true;
      } catch {
        return false;
      }
    };
    expect(ignoriert('.env.example')).toBe(false);
    expect(ignoriert('.env.admin.example')).toBe(false);
    expect(ignoriert('.env.admin.local')).toBe(true);
  });
});

describe('buildEnvAdmin', () => {
  it('enthält nur den geheimen Schlüssel, mit deutschem Hinweis', () => {
    const text = buildEnvAdmin(parseStatusEnv(STATUS));
    expect(text.startsWith('# Lokal, nicht einchecken')).toBe(true);
    expect(text).toContain('SUPABASE_SECRET_KEY=sb_secret_dummy\n');
    expect(text).not.toContain('SUPABASE_URL');
    expect(text).not.toContain('PUBLISHABLE');
  });

  it('nennt einen fehlenden geheimen Schlüssel', () => {
    expect(() => buildEnvAdmin({ API_URL: 'x' })).toThrow(/SECRET_KEY/);
  });
});
