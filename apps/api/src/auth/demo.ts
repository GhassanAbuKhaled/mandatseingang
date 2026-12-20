import { isRole, type AuthUser } from '@plattform/auth';
import type { AuthProvider } from '../deps.ts';

const PREFIX = 'demo:';

/** Demo-Anmeldung ohne Passwort: Das Token ist `demo:<userId>`. Nur für Demo und Tests. */
export function createDemoAuth(users: readonly AuthUser[]): AuthProvider {
  return {
    async authenticate(bearerToken) {
      if (!bearerToken.startsWith(PREFIX)) return null;
      const user = users.find((u) => u.id === bearerToken.slice(PREFIX.length));
      return user && isRole(user.role) ? user : null;
    },
  };
}
