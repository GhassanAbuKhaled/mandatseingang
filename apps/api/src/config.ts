import { z } from 'zod';
import { istKalenderdatum } from './domain/stichtag.ts';

export interface Config {
  port: number;
  supabaseUrl: string;
  supabasePublishableKey: string;
  corsOrigin: string;
  aiProvider: 'mock' | 'recorded' | 'claude' | 'openai-compatible';
  anthropicApiKey?: string;
  openaiCompatUrl?: string;
  openaiCompatKey?: string;
  openaiCompatModel?: string;
  /** „Heute“ der Triage (`JJJJ-MM-TT`, 09:00 Uhr Berlin); ohne: echte Zeit. */
  stichtag?: string;
  /** Passwort des technischen Benutzers ki-dienst; ohne: keine Triage beim Anlegen. */
  kiDienstPasswort?: string;
}

// Leere Werte (`NAME=` in .env) zählen als nicht gesetzt, auch bei optionalen Variablen.
const leerAlsFehlend = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;
const text = z.preprocess(leerAlsFehlend, z.string());
const optionalText = z.preprocess(leerAlsFehlend, z.string().optional());

const schema = z
  .object({
    PORT: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.coerce.number().int().min(1).max(65535).default(3000),
    ),
    SUPABASE_URL: text.pipe(z.url()),
    SUPABASE_PUBLISHABLE_KEY: text,
    CORS_ORIGIN: text.default('http://localhost:5173'),
    AI_PROVIDER: text
      .pipe(z.enum(['mock', 'recorded', 'claude', 'openai-compatible']))
      .default('mock'),
    ANTHROPIC_API_KEY: optionalText,
    OPENAI_COMPAT_URL: optionalText,
    OPENAI_COMPAT_KEY: optionalText,
    OPENAI_COMPAT_MODEL: optionalText,
    STICHTAG: z.preprocess(leerAlsFehlend, z.string().trim().refine(istKalenderdatum).optional()),
    KI_DIENST_PASSWORT: optionalText,
  })
  .superRefine((env, ctx) => {
    const need = (name: string, value: string | undefined) => {
      if (!value) ctx.addIssue({ code: 'custom', path: [name], message: 'fehlt' });
    };
    if (env.AI_PROVIDER === 'claude') need('ANTHROPIC_API_KEY', env.ANTHROPIC_API_KEY);
    if (env.AI_PROVIDER === 'openai-compatible') {
      need('OPENAI_COMPAT_URL', env.OPENAI_COMPAT_URL);
      need('OPENAI_COMPAT_MODEL', env.OPENAI_COMPAT_MODEL);
    }
  });

/** Liest und prüft die Umgebungsvariablen. Wirft einen deutschen Fehler, der alle Probleme nennt. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    const fehlend: string[] = [];
    const ungueltig: string[] = [];
    for (const issue of result.error.issues) {
      const name = String(issue.path[0]);
      // Zod 4 liefert `input` nicht mit: Ob ein Wert fehlt, entscheidet die Umgebung selbst.
      const raw = env[name];
      const unset = raw === undefined || raw.trim() === '';
      const list = unset ? fehlend : ungueltig;
      if (!list.includes(name)) list.push(name);
    }
    const teile: string[] = [];
    if (fehlend.length > 0) teile.push(`Fehlende Umgebungsvariablen: ${fehlend.join(', ')}.`);
    if (ungueltig.length > 0) teile.push(`Ungültige Werte: ${ungueltig.join(', ')}.`);
    throw new Error(`${teile.join(' ')} Vorlage: .env.example, oder \`npm run setup\` ausführen.`);
  }
  const e = result.data;
  return {
    port: e.PORT,
    supabaseUrl: e.SUPABASE_URL,
    supabasePublishableKey: e.SUPABASE_PUBLISHABLE_KEY,
    corsOrigin: e.CORS_ORIGIN,
    aiProvider: e.AI_PROVIDER,
    ...(e.ANTHROPIC_API_KEY && { anthropicApiKey: e.ANTHROPIC_API_KEY }),
    ...(e.OPENAI_COMPAT_URL && { openaiCompatUrl: e.OPENAI_COMPAT_URL }),
    ...(e.OPENAI_COMPAT_KEY && { openaiCompatKey: e.OPENAI_COMPAT_KEY }),
    ...(e.OPENAI_COMPAT_MODEL && { openaiCompatModel: e.OPENAI_COMPAT_MODEL }),
    ...(e.STICHTAG && { stichtag: e.STICHTAG }),
    ...(e.KI_DIENST_PASSWORT && { kiDienstPasswort: e.KI_DIENST_PASSWORT }),
  };
}
