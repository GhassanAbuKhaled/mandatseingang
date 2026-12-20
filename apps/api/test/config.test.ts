import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.ts';

const basis = {
  SUPABASE_URL: 'http://127.0.0.1:55431',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_dummy',
};

describe('loadConfig', () => {
  it('setzt die Standardwerte', () => {
    expect(loadConfig(basis)).toEqual({
      port: 3000,
      supabaseUrl: 'http://127.0.0.1:55431',
      supabasePublishableKey: 'sb_publishable_dummy',
      corsOrigin: 'http://localhost:5173',
      aiProvider: 'mock',
    });
  });

  it('übernimmt gesetzte Werte', () => {
    const config = loadConfig({
      ...basis,
      PORT: '4000',
      CORS_ORIGIN: 'https://demo.example',
      AI_PROVIDER: 'claude',
      ANTHROPIC_API_KEY: 'sk-dummy',
    });
    expect(config).toMatchObject({
      port: 4000,
      corsOrigin: 'https://demo.example',
      aiProvider: 'claude',
      anthropicApiKey: 'sk-dummy',
    });
  });

  it('nennt alle fehlenden Variablen in einem Fehler', () => {
    expect(() => loadConfig({})).toThrow(
      'Fehlende Umgebungsvariablen: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY. Vorlage: .env.example, oder `npm run setup` ausführen.',
    );
  });

  it('behandelt leere Werte wie fehlende', () => {
    expect(() => loadConfig({ SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '  ' })).toThrow(
      /SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY/,
    );
  });

  it('claude ohne ANTHROPIC_API_KEY: Fehler', () => {
    expect(() => loadConfig({ ...basis, AI_PROVIDER: 'claude' })).toThrow(/ANTHROPIC_API_KEY/);
  });

  it('openai-compatible ohne URL und Modell: Fehler, der beides nennt', () => {
    expect(() => loadConfig({ ...basis, AI_PROVIDER: 'openai-compatible' })).toThrow(
      /OPENAI_COMPAT_URL, OPENAI_COMPAT_MODEL/,
    );
  });

  it('openai-compatible mit URL, Modell und Schlüssel ist gültig', () => {
    expect(
      loadConfig({
        ...basis,
        AI_PROVIDER: 'openai-compatible',
        OPENAI_COMPAT_URL: 'http://localhost:11434/v1',
        OPENAI_COMPAT_MODEL: 'llama',
        OPENAI_COMPAT_KEY: 'k',
      }),
    ).toMatchObject({
      aiProvider: 'openai-compatible',
      openaiCompatUrl: 'http://localhost:11434/v1',
      openaiCompatModel: 'llama',
      openaiCompatKey: 'k',
    });
  });

  it('lehnt einen unbekannten Anbieter und einen ungültigen Port ab', () => {
    expect(() => loadConfig({ ...basis, AI_PROVIDER: 'gpt' })).toThrow(/AI_PROVIDER/);
    expect(() => loadConfig({ ...basis, PORT: 'abc' })).toThrow(/^Ungültige Werte: PORT\./);
    expect(() => loadConfig({ ...basis, SUPABASE_URL: 'kein-url' })).toThrow(
      /^Ungültige Werte: SUPABASE_URL\./,
    );
  });

  it('Stichtag und Passwort des KI-Dienstes (beide optional)', () => {
    expect(
      loadConfig({ ...basis, STICHTAG: '2026-12-20', KI_DIENST_PASSWORT: 'geheim' }),
    ).toMatchObject({ stichtag: '2026-12-20', kiDienstPasswort: 'geheim' });
    const ohne = loadConfig({ ...basis, STICHTAG: ' ', KI_DIENST_PASSWORT: '' });
    expect(ohne).not.toHaveProperty('stichtag');
    expect(ohne).not.toHaveProperty('kiDienstPasswort');
  });

  it.each(['2026-02-30', '20.12.2026', 'morgen'])('ungültiger STICHTAG %s: Fehler', (tag) => {
    expect(() => loadConfig({ ...basis, STICHTAG: tag })).toThrow(/^Ungültige Werte: STICHTAG\./);
  });

  it('trennt fehlende und ungültige Werte in einer Meldung', () => {
    expect(() => loadConfig({ SUPABASE_URL: 'kein-url', PORT: '0' })).toThrow(
      /^Fehlende Umgebungsvariablen: SUPABASE_PUBLISHABLE_KEY\. Ungültige Werte: PORT, SUPABASE_URL\./,
    );
  });
});
