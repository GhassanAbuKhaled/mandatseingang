import type { components } from '@plattform/contract';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi, useSession } from '../lib/session.ts';

export type Notiz = components['schemas']['Notiz'];
export type NotizNeu = components['schemas']['NotizNeu'];
type Problem = components['schemas']['Problem'];

const NOTIZEN = ['notizen'] as const;

function meldung(aktion: string, problem: Problem | undefined, status: number): Error {
  const grund = problem?.title ?? `Status ${status}`;
  return new Error(`${aktion}: ${grund}.`);
}

/** Netzwerkfehler (API nicht erreichbar) mit deutscher Meldung statt „Failed to fetch“. */
async function abrufen<T>(aktion: string, anfrage: () => Promise<T>): Promise<T> {
  try {
    return await anfrage();
  } catch {
    throw new Error(`${aktion}: Die API ist nicht erreichbar.`);
  }
}

const LADEN = 'Die Notizen konnten nicht geladen werden';
const SPEICHERN = 'Die Notiz wurde nicht gespeichert';
const LOESCHEN = 'Die Notiz wurde nicht gelöscht';

/** Die für die angemeldete Person sichtbaren Notizen (die API entscheidet, welche). */
export function useNotizen() {
  const api = useApi();
  const { me } = useSession();
  return useQuery({
    queryKey: [...NOTIZEN, me?.id ?? null],
    enabled: me !== null,
    queryFn: async () => {
      const { data, error, response } = await abrufen(LADEN, () => api.GET('/notizen'));
      if (!data) throw meldung(LADEN, error, response.status);
      return data.eintraege;
    },
  });
}

export function useNotizAnlegen() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (neu: NotizNeu) => {
      const { data, error, response } = await abrufen(SPEICHERN, () =>
        api.POST('/notizen', { body: neu }),
      );
      if (!data) throw meldung(SPEICHERN, error, response.status);
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NOTIZEN }),
  });
}

export function useNotizLoeschen() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error, response } = await abrufen(LOESCHEN, () =>
        api.DELETE('/notizen/{id}', { params: { path: { id } } }),
      );
      if (!response.ok) throw meldung(LOESCHEN, error, response.status);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NOTIZEN }),
  });
}
