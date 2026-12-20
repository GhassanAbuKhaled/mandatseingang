import { can } from '@plattform/auth';
import type { ContractValidator } from '@plattform/contract';
import { Hono } from 'hono';
import type { AppDeps, AppEnv, NotizNeu } from '../deps.ts';
import { allow } from '../middleware/auth.ts';
import { validBody } from '../middleware/validate.ts';
import { problem } from '../problem.ts';

export function notizenRoutes(deps: AppDeps, validator: ContractValidator) {
  const store = (c: { var: AppEnv['Variables'] }) => deps.stores(c.var.user, c.var.token).notizen;

  return new Hono<AppEnv>()
    .get('/notizen', allow('notiz:lesen:eigene'), async (c) => {
      const eintraege = await store(c).list({
        alle: can(c.var.user, 'notiz:lesen:alle'),
        besitzerId: c.var.user.id,
      });
      return c.json({ eintraege });
    })
    .post('/notizen', allow('notiz:erstellen'), validBody(validator, 'createNotiz'), async (c) => {
      // Der Besitzer kommt nur aus der Anmeldung, nie aus dem Body.
      const notiz = await store(c).create(c.var.user.id, c.var.body as NotizNeu);
      return c.json(notiz, 201);
    })
    .delete('/notizen/:id', allow('notiz:loeschen'), async (c) => {
      const removed = await store(c).remove(c.req.param('id'));
      return removed ? c.body(null, 204) : problem(c, 404, 'Nicht gefunden');
    });
}
