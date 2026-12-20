import { describe, expect, it } from 'vitest';
import { buildEnvAdmin, buildEnvLocal, parseStatusEnv } from '../scripts/lib/env.mjs';

// Format wie `supabase status -o env`: Werte in doppelten Anführungszeichen (Schlüssel sind Dummys).
const STATUS = `ANON_KEY="eyJdummy.anon.key"
API_URL="http://127.0.0.1:55421"
DB_URL="postgresql://postgres:postgres@127.0.0.1:55422/postgres"
PUBLISHABLE_KEY="sb_publishable_dummy"
SECRET_KEY="sb_secret_dummy"
JWT_SECRET="super-secret"
`;

describe('parseStatusEnv', () => {
  it('liest KEY="Wert" und entfernt die Anführungszeichen', () => {
    const status = parseStatusEnv(STATUS);
    expect(status.API_URL).toBe('http://127.0.0.1:55421');
    expect(status.PUBLISHABLE_KEY).toBe('sb_publishable_dummy');
    expect(status.SECRET_KEY).toBe('sb_secret_dummy');
    expect(status.DB_URL).toBe('postgresql://postgres:postgres@127.0.0.1:55422/postgres');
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

  it('enthält die fünf Variablen für API und Web mit den Werten aus dem Status', () => {
    expect(text).toContain('SUPABASE_URL=http://127.0.0.1:55421\n');
    expect(text).toContain('SUPABASE_PUBLISHABLE_KEY=sb_publishable_dummy\n');
    expect(text).toContain('VITE_SUPABASE_URL=http://127.0.0.1:55421\n');
    expect(text).toContain('VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_dummy\n');
    expect(text).toContain('AI_PROVIDER=mock\n');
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
