import type { ContractValidator } from '@plattform/contract';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../deps.ts';
import { problem } from '../problem.ts';

/** Liest den JSON-Body, prüft ihn gegen den Vertrag und setzt `body`. */
export function validBody(validator: ContractValidator, operationId: string) {
  return createMiddleware<AppEnv>(async (c, next) => {
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return problem(c, 400, 'Ungültige Anfrage', 'Der Body ist kein gültiges JSON.');
    }
    const result = validator.validateRequestBody(operationId, body);
    if (!result.ok) return problem(c, 400, 'Ungültige Anfrage', result.errors.join('; '));
    c.set('body', body);
    await next();
  });
}
