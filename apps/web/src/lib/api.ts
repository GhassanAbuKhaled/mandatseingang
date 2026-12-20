import type { paths } from '@plattform/contract';
import createClient, { type Client } from 'openapi-fetch';

export type ApiClient = Client<paths>;

export interface ApiClientOptions {
  /** Eigenes `fetch`, z. B. die Hono-App im Browser (Demo-Modus). Standard: das globale `fetch`. */
  fetch?: (req: Request) => Promise<Response>;
  /** Liefert das aktuelle Token; `null` = nicht angemeldet. */
  getToken: () => string | null;
}

/** Typisierter Client für den Vertrag in `packages/contract/openapi.yaml`, Basis `/api`. */
export function createApiClient(opts: ApiClientOptions): ApiClient {
  // `Request` braucht außerhalb des Browsers eine absolute Adresse; im Browser ist es dieselbe Origin.
  const origin = globalThis.location?.origin ?? 'http://localhost';
  const fetchImpl = opts.fetch ?? ((req: Request) => globalThis.fetch(req));
  const client = createClient<paths>({ baseUrl: `${origin}/api`, fetch: fetchImpl });
  client.use({
    onRequest({ request }) {
      const token = opts.getToken();
      // Ein ausdrücklich mitgegebenes Token (z. B. direkt nach der Anmeldung) hat Vorrang.
      if (token && !request.headers.has('Authorization')) {
        request.headers.set('Authorization', `Bearer ${token}`);
      }
      return request;
    },
  });
  return client;
}
