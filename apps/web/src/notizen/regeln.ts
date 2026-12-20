import { can, type Role } from '@plattform/auth';
import { DEMO_USERS } from 'api/demo-users';
import type { Me } from '../lib/session.ts';

/** Kurzfassung der Rechte-Matrix in `packages/auth/src/policy.ts`. */
export const RECHTE_HINWEIS =
  'Rechte: Mandant liest und schreibt eigene Notizen, Sachbearbeitung liest alle, Partner darf zusätzlich löschen.';

/** Grenzen aus dem Vertrag (`NotizNeu` in openapi.yaml). */
export const TITEL_MAX = 200;
export const INHALT_MAX = 10_000;

/** Prüft den Titel wie der Vertrag; liefert die deutsche Meldung oder `null`. */
export function pruefeTitel(titel: string): string | null {
  const t = titel.trim();
  if (!t) return 'Bitte geben Sie einen Titel ein.';
  if (t.length > TITEL_MAX) return `Der Titel darf höchstens ${TITEL_MAX} Zeichen lang sein.`;
  return null;
}

export function pruefeInhalt(inhalt: string): string | null {
  return inhalt.length > INHALT_MAX
    ? `Der Inhalt darf höchstens ${INHALT_MAX.toLocaleString('de-DE')} Zeichen lang sein.`
    : null;
}

/**
 * Rolle der Person, der die Notiz gehört: die eigene oder die eines Demo-Kontos (dieselben IDs
 * im Demo-Modus und im lokalen Supabase). Bei anderen Konten unbekannt (`null`).
 */
export function besitzerRolle(besitzerId: string, me: Me | null): Role | null {
  if (me && besitzerId === me.id) return me.rolle;
  return DEMO_USERS.find((u) => u.id === besitzerId)?.role ?? null;
}

/** Darf `me` Notizen löschen? Dieselbe Matrix wie im Server (`@plattform/auth`). */
export const darfLoeschen = (me: Me | null) =>
  me !== null && can({ role: me.rolle }, 'notiz:loeschen');
