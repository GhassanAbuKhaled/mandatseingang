import type { components } from '@plattform/contract';
import { useQuery } from '@tanstack/react-query';
import { useApi, useSession } from './session.ts';

export type AnfrageKurz = components['schemas']['AnfrageKurz'];
export type AnfrageDetail = components['schemas']['AnfrageDetail'];
export type Triage = components['schemas']['Triage'];
export type Treffer = components['schemas']['Treffer'];
export type Person = components['schemas']['Person'];

/** Abfrage-Schlüssel; die Person gehört dazu, damit nach einem Rollenwechsel nichts Fremdes aufblitzt. */
export const schluessel = {
  anfragen: (personId: string | undefined) => ['anfragen', personId] as const,
  anfrage: (personId: string | undefined, id: string) => ['anfrage', personId, id] as const,
  me: (personId: string | undefined) => ['me', personId] as const,
  personen: (personId: string | undefined) => ['personen', personId] as const,
};

/** Fehler einer API-Antwort mit dem `detail` des Problems (deutsche Regel oder Meldung). */
export class ApiFehler extends Error {
  constructor(
    readonly status: number,
    readonly detail: string | undefined,
  ) {
    super(detail ?? `Die API antwortete mit Status ${status}.`);
  }
}

/** `detail` aus einer Problem-Antwort (`application/problem+json`), falls vorhanden. */
export function problemDetail(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'detail' in error) {
    const detail = (error as { detail: unknown }).detail;
    if (typeof detail === 'string' && detail.trim()) return detail;
  }
  return undefined;
}

/** Eingang (Kanzlei) bzw. eigene Anfragen (Mandant:in), in der Reihenfolge der API. */
export function useAnfragen() {
  const api = useApi();
  const { me } = useSession();
  return useQuery({
    queryKey: schluessel.anfragen(me?.id),
    queryFn: async () => {
      const { data, error, response } = await api.GET('/anfragen');
      if (!data) throw new ApiFehler(response.status, problemDetail(error));
      return data.eintraege;
    },
  });
}
