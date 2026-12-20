import { describe, expect, it } from 'vitest';
import { buildEnvLocal, parseStatusEnv } from '../scripts/lib/env.mjs';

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

  it('enthält alle sechs Variablen mit den Werten aus dem Status', () => {
    expect(text).toContain('SUPABASE_URL=http://127.0.0.1:55421\n');
    expect(text).toContain('SUPABASE_PUBLISHABLE_KEY=sb_publishable_dummy\n');
    expect(text).toContain('SUPABASE_SECRET_KEY=sb_secret_dummy\n');
    expect(text).toContain('VITE_SUPABASE_URL=http://127.0.0.1:55421\n');
    expect(text).toContain('VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_dummy\n');
    expect(text).toContain('AI_PROVIDER=mock\n');
  });

  it('beginnt mit dem deutschen Hinweis und verrät nicht mehr als nötig', () => {
    expect(text.startsWith('# Lokal, nicht einchecken')).toBe(true);
    expect(text).not.toContain('super-secret');
    expect(text).not.toContain('VITE_SUPABASE_SECRET');
  });

  it('nennt fehlende Status-Werte', () => {
    expect(() => buildEnvLocal({ API_URL: 'x' })).toThrow(/PUBLISHABLE_KEY, SECRET_KEY/);
  });
});
