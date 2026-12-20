import { can } from '@plattform/auth';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef } from 'react';
import { Link, useParams } from 'react-router';
import { AnfrageText } from '../components/anfrage-text.tsx';
import { EntscheidungPanel } from '../components/entscheidung-panel.tsx';
import { KiVorschlag } from '../components/ki-vorschlag.tsx';
import { QuellenPanel } from '../components/quellen-panel.tsx';
import { StatusBadge } from '../components/status-badge.tsx';
import { Verlauf } from '../components/verlauf.tsx';
import { ApiFehler, problemDetail, schluessel } from '../lib/anfragen.ts';
import { formatDatum } from '../lib/format.ts';
import { findeMarkierungen } from '../lib/markierungen.ts';
import { useApi, useSession } from '../lib/session.ts';

const ZURUECK = (
  <Link to="/" className="self-start text-sm font-medium no-underline hover:underline">
    ← Zurück zum Eingang
  </Link>
);

/**
 * Anfrage im Detail (Bildschirm 2, nur Kanzlei): öffnet sie beim Laden einmal (Status „In
 * Prüfung“, Verlauf „Geöffnet“), zeigt Text mit Markierungen, KI-Vorschlag, Entscheidung, Quellen
 * und Verlauf.
 */
export function AnfrageDetailSeite() {
  const { id = '' } = useParams();
  const api = useApi();
  const { me } = useSession();
  const queryClient = useQueryClient();
  const anfrageTitel = useId();
  const key = schluessel.anfrage(me?.id, id);

  // Einmal je Person und Anfrage öffnen (auch im StrictMode, der Effekte doppelt ausführt).
  const geoeffnet = useRef<string | null>(null);
  const oeffnen = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.POST('/anfragen/{id}/oeffnen', {
        params: { path: { id } },
      });
      if (!data) throw new ApiFehler(response.status, problemDetail(error));
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      void queryClient.invalidateQueries({ queryKey: ['anfragen'] });
    },
  });
  const { mutate: oeffne } = oeffnen;
  const oeffnenSchluessel = `${me?.id}:${id}`;
  useEffect(() => {
    if (geoeffnet.current === oeffnenSchluessel) return;
    geoeffnet.current = oeffnenSchluessel;
    oeffne();
  }, [oeffnenSchluessel, oeffne]);

  const detail = useQuery({
    queryKey: key,
    // Erst nach dem Öffnen laden, sonst überholt eine ältere Antwort den geöffneten Stand.
    enabled: !oeffnen.isPending && !oeffnen.isIdle,
    queryFn: async () => {
      const { data, error, response } = await api.GET('/anfragen/{id}', {
        params: { path: { id } },
      });
      if (!data) throw new ApiFehler(response.status, problemDetail(error));
      return data;
    },
  });

  const anfrage = detail.data;
  if (!anfrage) {
    const nichtGefunden =
      (detail.error instanceof ApiFehler && detail.error.status === 404) ||
      (oeffnen.error instanceof ApiFehler && oeffnen.error.status === 404);
    return (
      <div className="flex flex-col gap-3">
        <title>Anfrage – Mandatseingang</title>
        {ZURUECK}
        {nichtGefunden ? (
          <p role="alert" className="m-0 text-[15px] text-muted-2">
            Diese Anfrage gibt es nicht.
          </p>
        ) : detail.isError ? (
          <p role="alert" className="m-0 text-[15px] font-medium text-danger">
            Die Anfrage konnte nicht geladen werden. Bitte laden Sie die Seite neu.
          </p>
        ) : (
          <p role="status" className="m-0 text-sm text-muted">
            Anfrage wird geladen …
          </p>
        )}
      </div>
    );
  }

  const triage = anfrage.triage;
  const zitate = triage?.gueltig ? triage.fristen.map((f) => f.zitat) : [];
  const markiert = findeMarkierungen(anfrage.text, zitate).length > 0;
  const rolle = me ? { role: me.rolle } : null;
  const offen = anfrage.status === 'neu' || anfrage.status === 'in_pruefung';

  return (
    <div className="flex flex-col gap-5">
      <title>{`${anfrage.betreff} – Mandatseingang`}</title>
      <div className="flex flex-col gap-2.5">
        {ZURUECK}
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5">
          <h1 className="m-0 text-2xl font-heading tracking-[-0.02em] sm:text-[28px]">
            {anfrage.betreff}
          </h1>
          <StatusBadge status={anfrage.status} />
        </div>
        <div className="flex flex-wrap gap-x-[18px] gap-y-1.5 text-sm text-muted">
          <span>{[anfrage.unternehmen, anfrage.mandant.name].filter(Boolean).join(' · ')}</span>
          <span>Eingegangen {formatDatum(anfrage.erstelltAm)}</span>
          <span className="font-mono text-[13px]">{anfrage.nummer}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-5">
          <section
            aria-labelledby={anfrageTitel}
            className="flex flex-col gap-3 rounded-card border border-border bg-surface px-4 py-5 sm:px-6 sm:py-[22px]"
          >
            <h2
              id={anfrageTitel}
              className="m-0 text-[13px] font-semibold tracking-[.04em] text-muted uppercase"
            >
              Anfrage im Wortlaut
            </h2>
            <AnfrageText text={anfrage.text} zitate={zitate} />
            {markiert && (
              <p className="m-0 text-xs text-muted">
                Markiert: Stellen, die der KI-Vorschlag wörtlich zitiert.
              </p>
            )}
          </section>
          <KiVorschlag
            anfrageId={anfrage.id}
            triage={triage}
            kannNeuStarten={offen && can(rolle, 'triage:neu_starten')}
          />
        </div>

        <div className="flex min-w-0 flex-[1_1_380px] flex-col gap-5">
          {/* Neuer KI-Vorschlag (andere Triage) → Entscheidungsformular beginnt neu. */}
          <EntscheidungPanel key={`${anfrage.id}:${triage?.id ?? 'ohne'}`} anfrage={anfrage} />
          {triage && (
            <QuellenPanel triage={triage} suchtext={`${anfrage.betreff}\n${anfrage.text}`} />
          )}
          {anfrage.verlauf && <Verlauf eintraege={anfrage.verlauf} />}
        </div>
      </div>
    </div>
  );
}
