import { useQuery } from '@tanstack/react-query';
import { useApi } from '../lib/session.ts';

/** Platzhalter, bis die Produktseiten kommen; zeigt nur, ob die API antwortet. */
export function StartSeite() {
  const api = useApi();
  const health = useQuery({
    queryKey: ['health'],
    queryFn: async () => {
      const { data } = await api.GET('/health');
      if (!data) throw new Error('Die API antwortet nicht.');
      return data;
    },
  });

  return (
    <div className="flex flex-col gap-3">
      <title>Mandatseingang</title>
      <h1 className="m-0 text-[32px] font-heading tracking-[-0.02em]">
        Mandatseingang – im Aufbau
      </h1>
      <p className="m-0 text-[15px] text-muted">
        Prototyp der Musterkanzlei: Anfragen von Mandantinnen, KI-Vorschläge mit Quellen und die
        Entscheidung der Kanzlei. Die Seiten folgen.
      </p>
      <p className="m-0 text-sm text-muted" role="status">
        {health.isPending
          ? 'API wird geprüft …'
          : health.isError
            ? 'API nicht erreichbar'
            : 'API läuft'}
      </p>
    </div>
  );
}
