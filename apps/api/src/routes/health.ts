import { Hono } from 'hono';
import type { AppDeps, AppEnv } from '../deps.ts';

export function healthRoutes(deps: AppDeps) {
  return new Hono<AppEnv>().get('/health', (c) =>
    c.json({ status: 'ok' as const, ki: deps.ai?.name ?? ('keine' as const) }),
  );
}
