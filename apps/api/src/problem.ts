import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** RFC-9457-Antwort (`application/problem+json`), passend zum Schema `Problem` im Vertrag. */
export function problem(c: Context, status: number, title: string, detail?: string): Response {
  return c.newResponse(
    JSON.stringify({ type: 'about:blank', title, status, ...(detail ? { detail } : {}) }),
    status as ContentfulStatusCode,
    { 'content-type': 'application/problem+json' },
  );
}
