/** Alle Rollen; zur Laufzeit eingefroren wie die Rechte-Matrix. */
export const ROLES = Object.freeze(['mandant', 'sachbearbeitung', 'partner'] as const);

export type Role = (typeof ROLES)[number];

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}
