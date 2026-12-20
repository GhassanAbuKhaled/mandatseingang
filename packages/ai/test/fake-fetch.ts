/** Fake-`fetch` für die Anbieter-Tests: kein Netzwerk. Merkt sich Anfragen und liefert Antworten der Reihe nach. */
export interface Call {
  url: string;
  headers: Headers;
  body: Record<string, unknown>;
}

export function fakeFetch(...replies: Array<() => Response | Promise<Response>>) {
  const calls: Call[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    calls.push({
      url,
      headers: new Headers(init?.headers),
      body: JSON.parse(String(init?.body ?? 'null')),
    });
    const reply = replies[Math.min(calls.length - 1, replies.length - 1)];
    if (!reply) throw new Error('keine Antwort vorbereitet');
    return reply();
  }) as typeof fetch;
  return { fetch: fn, calls };
}

export const json =
  (body: unknown, status = 200) =>
  () =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Antwortet nie. */
export const never = () => new Promise<Response>(() => {});
