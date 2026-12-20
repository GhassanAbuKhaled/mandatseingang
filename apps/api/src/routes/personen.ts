import { Hono } from 'hono';
import type { AppEnv } from '../deps.ts';
import { allow } from '../middleware/auth.ts';

/** Personen der Kanzlei, z. B. als Auswahl für „Weiterleiten“. Mandant:innen stehen nie darin. */
export function personenRoutes() {
  return new Hono<AppEnv>().get('/personen', allow('personen:lesen'), async (c) => {
    const personen = await c.var.store.personen.list();
    return c.json({
      eintraege: personen
        .filter((p) => p.rolle !== 'mandant')
        .map(({ id, name, rolle }) => ({ id, name, rolle })),
    });
  });
}
