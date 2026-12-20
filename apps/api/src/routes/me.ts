import { Hono } from 'hono';
import type { AppEnv } from '../deps.ts';

export function meRoutes() {
  return new Hono<AppEnv>().get('/me', async (c) => {
    const { id, email, name, role } = c.var.user;
    // Firma nur für Mandant:innen (Vorbelegung im Formular); die Kanzlei hat keine.
    const person = role === 'mandant' ? await c.var.store.personen.get(id) : null;
    return c.json({
      id,
      email,
      name,
      rolle: role,
      ...(person?.unternehmen && { unternehmen: person.unternehmen }),
    });
  });
}
