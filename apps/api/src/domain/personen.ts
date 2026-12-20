import type { AuthUser } from '@plattform/auth';
import { DEMO_USERS } from '../auth/demo-users.ts';
import { BEISPIEL_MANDANTEN, MARA_ID } from './beispiele.ts';
import type { PersonRow } from './types.ts';

/** Firma der Demo-Benutzer (nur Mara hat eine; Vorbelegung im Formular). */
const FIRMA: Readonly<Record<string, string>> = { [MARA_ID]: 'Musterwerke GmbH' };

/**
 * Alle Personen der Demo: die drei Demo-Benutzer (Rollenwechsler) und die fiktiven Absender:innen
 * der Beispiele. Grundlage für `personen` im Memory-Store; Task 18 legt dieselben in Supabase an.
 */
export const DEMO_PERSONEN: readonly PersonRow[] = [
  ...DEMO_USERS.map((u) => ({
    id: u.id,
    name: u.name,
    rolle: u.role,
    unternehmen: FIRMA[u.id] ?? null,
  })),
  ...BEISPIEL_MANDANTEN.map((m) => ({
    id: m.id,
    name: m.name,
    rolle: 'mandant' as const,
    unternehmen: m.unternehmen,
  })),
];

/**
 * Wen der Demo-Login kennt: die drei Demo-Benutzer und die Beispiel-Mandant:innen. Diese stellen
 * beim Seed ihre Anfragen über die echte API; der Rollenwechsler zeigt weiter nur `DEMO_USERS`.
 */
export const DEMO_ANMELDUNGEN: readonly AuthUser[] = [
  ...DEMO_USERS,
  ...BEISPIEL_MANDANTEN.map((m) => ({
    id: m.id,
    email: m.email,
    name: m.name,
    role: 'mandant' as const,
  })),
];
