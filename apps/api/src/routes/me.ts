import { Hono } from 'hono';
import type { AppEnv } from '../deps.ts';

export function meRoutes() {
  return new Hono<AppEnv>().get('/me', (c) => {
    const { id, email, name, role } = c.var.user;
    return c.json({ id, email, name, rolle: role });
  });
}
