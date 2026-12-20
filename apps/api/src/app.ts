import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { createMiddleware } from 'hono/factory';
import type { AppDeps, AppEnv } from './deps.ts';
import { requireUser } from './middleware/auth.ts';
import { problem } from './problem.ts';
import { anfragenRoutes } from './routes/anfragen.ts';
import { healthRoutes } from './routes/health.ts';
import { meRoutes } from './routes/me.ts';
import { personenRoutes } from './routes/personen.ts';
import { trainingRoutes } from './routes/training.ts';

const MAX_BODY_BYTES = 100 * 1024;

/** Läuft überall, wo `fetch` läuft (Node, Browser): keine Node-APIs hier. */
export function createApp(deps: AppDeps) {
  const api = new Hono<AppEnv>();

  if (deps.corsOrigin) api.use('*', cors({ origin: deps.corsOrigin }));
  api.use(
    '*',
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) => problem(c, 413, 'Anfrage zu groß'),
    }),
  );
  api.route('/', healthRoutes(deps));
  api.use('*', requireUser(deps.auth));
  // Fachspeicher des angemeldeten Benutzers (setzt selbst durch, was er sehen darf).
  const now = deps.now ?? (() => new Date());
  api.use(
    '*',
    createMiddleware<AppEnv>(async (c, next) => {
      c.set('store', deps.stores(c.var.user, c.var.token, { now }));
      await next();
    }),
  );
  api.route('/', meRoutes());
  api.route('/', anfragenRoutes(deps));
  api.route('/', personenRoutes());
  api.route('/', trainingRoutes(deps));

  const app = new Hono<AppEnv>();
  app.route('/api', api);
  app.notFound((c) => problem(c, 404, 'Nicht gefunden'));
  app.onError((error, c) => {
    console.error(error);
    return problem(c, 500, 'Interner Fehler');
  });
  return app;
}
