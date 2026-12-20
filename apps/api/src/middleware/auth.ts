import { can, isRole, type Action } from '@plattform/auth';
import { createMiddleware } from 'hono/factory';
import type { AppEnv, AuthProvider } from '../deps.ts';
import { problem } from '../problem.ts';

/** Verlangt `Authorization: Bearer <token>` und setzt `user` und `token`. */
export function requireUser(auth: AuthProvider) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const match = /^Bearer\s+(\S+)$/i.exec(c.req.header('authorization') ?? '');
    const token = match?.[1];
    const user = token ? await auth.authenticate(token) : null;
    // Die Rollenprüfung gilt für jeden Anbieter, nicht nur für den Demo-Login.
    if (!token || !user || !isRole(user.role)) return problem(c, 401, 'Nicht angemeldet');
    c.set('user', user);
    c.set('token', token);
    await next();
  });
}

/** Prüft die Berechtigung gegen die Matrix in `@plattform/auth`. Nach `requireUser`. */
export function allow(action: Action) {
  return createMiddleware<AppEnv>(async (c, next) => {
    if (!can(c.var.user, action)) return problem(c, 403, 'Keine Berechtigung');
    await next();
  });
}
