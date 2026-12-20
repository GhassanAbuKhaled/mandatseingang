import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Sparkles, TriangleAlert, X } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { ApiFehler, problemDetail, type Triage } from '../lib/anfragen.ts';
import { inTagen } from '../lib/eingang.ts';
import { formatTag } from '../lib/format.ts';
import { useHeute } from '../lib/heute.ts';
import { DRINGLICHKEIT_LABEL, RECHTSGEBIET_LABEL } from '../lib/labels.ts';
import { kurzeQuelle, qNummer } from '../lib/quellen.ts';
import { useApi } from '../lib/session.ts';
import { tageZwischen } from 'api/browser';
import { Button } from '../ui/button.tsx';
import { HerkunftHinweis } from './herkunft-hinweis.tsx';

const mehrzahl = (n: number, eins: string, viele: string) => (n === 1 ? eins : viele);

/** Die drei Prüfungen als Leiste: Format, wörtliche Zitate, Quellen aus der Suche. */
function Pruefleiste({ pruefungen: p }: { pruefungen: Triage['pruefungen'] }) {
  const { zitate, quellen } = p;
  const eintraege: { ok: boolean; text: string }[] = p.formatGueltig
    ? [
        { ok: true, text: 'Antwortformat gültig' },
        {
          ok: zitate.woertlich === zitate.gesamt,
          text:
            zitate.gesamt === 0
              ? 'Keine Zitate im Vorschlag'
              : `${zitate.woertlich} von ${zitate.gesamt} ${mehrzahl(zitate.gesamt, 'Zitat', 'Zitaten')} wörtlich im Text`,
        },
        {
          ok: quellen.ausSuche === quellen.gesamt,
          text:
            quellen.gesamt === 0
              ? 'Keine Quellen im Vorschlag'
              : `${quellen.ausSuche} von ${quellen.gesamt} ${mehrzahl(quellen.gesamt, 'Quelle', 'Quellen')} aus der Suche`,
        },
      ]
    : [{ ok: false, text: 'Antwortformat ungültig' }];
  return (
    <ul
      aria-label="Prüfungen der KI-Antwort"
      className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 border-b border-border-soft bg-ki-bg px-6 py-3.5 text-[13px]"
    >
      {eintraege.map((e) => (
        <li
          key={e.text}
          className={`flex items-center gap-1.5 ${e.ok ? 'text-ki' : 'font-medium text-danger'}`}
        >
          {e.ok ? (
            <Check aria-hidden="true" size={16} strokeWidth={2.4} />
          ) : (
            <X aria-hidden="true" size={16} strokeWidth={2.4} />
          )}
          {e.text}
        </li>
      ))}
    </ul>
  );
}

const KLEIN = 'text-xs font-semibold tracking-[.04em] uppercase';

function Kachel({
  titel,
  wert,
  warm,
  children,
}: {
  titel: string;
  wert: string;
  warm?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      className={`flex flex-col gap-1.5 rounded-tile border p-4 ${warm ? 'border-hinweis-border bg-hinweis-bg' : 'border-border-soft'}`}
    >
      <span className={`${KLEIN} ${warm ? 'text-hinweis-titel' : 'text-muted'}`}>{titel}</span>
      <span className={`text-xl font-heading ${warm ? 'text-dringlichkeit-hoch' : ''}`}>
        {wert}
      </span>
      {children}
    </div>
  );
}

/** Inhalt eines gültigen Vorschlags: Einordnung, Fristen, offene Fragen, Zusammenfassung. */
function Vorschlag({ triage }: { triage: Triage }) {
  const heute = useHeute();
  const quellenText = triage.quellen
    .map((id) => qNummer(triage, id))
    .filter((q): q is string => q !== null);
  const hoch = triage.dringlichkeit === 'hoch';
  return (
    <div className="flex flex-col gap-[22px] px-4 py-5 sm:px-6 sm:py-[22px]">
      <div className="grid gap-4 sm:grid-cols-2">
        <Kachel
          titel="Rechtsgebiet"
          wert={triage.rechtsgebiet ? RECHTSGEBIET_LABEL[triage.rechtsgebiet] : '–'}
        >
          {quellenText.length > 0 && (
            <span className="text-[13px] text-muted">
              {mehrzahl(quellenText.length, 'Quelle', 'Quellen')} {quellenText.join(', ')}
            </span>
          )}
        </Kachel>
        <Kachel
          titel="Dringlichkeit"
          wert={triage.dringlichkeit ? DRINGLICHKEIT_LABEL[triage.dringlichkeit] : '–'}
          warm={hoch}
        >
          {triage.dringlichkeitGrund && (
            <span
              className={`text-[13px] leading-normal ${hoch ? 'text-hinweis-text' : 'text-muted-2'}`}
            >
              {triage.dringlichkeitGrund}
            </span>
          )}
        </Kachel>
      </div>

      <div className="flex flex-col gap-2.5">
        <h3 className="m-0 text-[15px] font-heading">Fristen</h3>
        {triage.fristen.length === 0 ? (
          <p className="m-0 text-sm text-muted-2">Der Vorschlag nennt keine Frist.</p>
        ) : (
          <ul aria-label="Fristen" className="m-0 flex list-none flex-col gap-2.5 p-0">
            {triage.fristen.map((f, i) => {
              const treffer = f.quelleId
                ? triage.treffer.find((h) => h.passageId === f.quelleId)
                : undefined;
              const q = f.quelleId ? qNummer(triage, f.quelleId) : null;
              const tage = f.datum ? tageZwischen(heute, f.datum) : null;
              return (
                <li
                  key={i}
                  className="flex flex-wrap gap-x-[18px] gap-y-2 rounded-tile border border-border-soft p-4"
                >
                  <span className="flex flex-[0_0_120px] flex-col gap-0.5">
                    {f.datum ? (
                      <>
                        <span
                          className={`font-mono text-[15px] font-medium ${tage !== null && tage >= 0 && tage <= 7 ? 'text-dringlichkeit-hoch' : ''}`}
                        >
                          {formatTag(f.datum)}
                        </span>
                        {tage !== null && tage >= 0 && (
                          <span className="text-xs text-muted">{inTagen(tage)}</span>
                        )}
                      </>
                    ) : (
                      <span className="text-[15px] font-medium text-dringlichkeit-mittel">
                        Datum fehlt
                      </span>
                    )}
                  </span>
                  <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-1.5">
                    <strong className="text-[15px] font-semibold">{f.beschreibung}</strong>
                    <span className="text-sm leading-normal text-muted-2">Zitat: „{f.zitat}“</span>
                    {f.quelleId && (
                      <span className="text-xs text-muted">
                        Quelle {q ?? f.quelleId}
                        {treffer && ` · ${kurzeQuelle(treffer)}`}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {triage.offeneFragen.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <h3 className="m-0 text-[15px] font-heading">Offene Fragen an die Mandantschaft</h3>
          <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-[15px] leading-normal text-ink-2 marker:text-muted">
            {triage.offeneFragen.map((frage) => (
              <li key={frage}>{frage}</li>
            ))}
          </ul>
        </div>
      )}

      {triage.zusammenfassung && (
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-[15px] font-heading">Zusammenfassung</h3>
          <p className="m-0 text-[15px] leading-relaxed text-ink-2">{triage.zusammenfassung}</p>
        </div>
      )}
    </div>
  );
}

/**
 * KI-Vorschlag zur Anfrage: Herkunft, Prüfungen und Inhalt; ist er nicht verwendbar, die Fehler der
 * Prüfung. `kannNeuStarten`: Kanzlei mit Recht `triage:neu_starten` bei offener Anfrage.
 */
export function KiVorschlag({
  anfrageId,
  triage,
  kannNeuStarten,
}: {
  anfrageId: string;
  triage: Triage | undefined;
  kannNeuStarten: boolean;
}) {
  const titelId = useId();
  const api = useApi();
  const queryClient = useQueryClient();
  const neuStart = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.POST('/anfragen/{id}/triage', {
        params: { path: { id: anfrageId } },
      });
      if (!data) throw new ApiFehler(response.status, problemDetail(error));
      return data;
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['anfrage'] }),
        queryClient.invalidateQueries({ queryKey: ['anfragen'] }),
      ]),
  });

  const neuStartKnopf = (label: string) =>
    kannNeuStarten && (
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={() => neuStart.mutate()} disabled={neuStart.isPending}>
          {label}
        </Button>
        <span role="status" className="text-[13px] text-muted">
          {neuStart.isPending ? 'Neuer Vorschlag wird erstellt …' : ''}
        </span>
        {neuStart.isError && (
          <p role="alert" className="m-0 basis-full text-[13px] font-medium text-danger">
            {neuStart.error instanceof ApiFehler && neuStart.error.detail
              ? neuStart.error.detail
              : 'Der neue Vorschlag konnte nicht erstellt werden. Bitte versuchen Sie es erneut.'}
          </p>
        )}
      </div>
    );

  return (
    <section
      aria-labelledby={titelId}
      className="overflow-hidden rounded-card border border-border bg-surface"
    >
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 border-b border-border-soft px-4 py-5 sm:px-6">
        <Sparkles aria-hidden="true" size={22} strokeWidth={1.8} className="text-brand" />
        <h2 id={titelId} className="m-0 text-lg font-heading">
          KI-Vorschlag
        </h2>
        {triage && <HerkunftHinweis triage={triage} />}
        <span className="text-[13px] text-muted sm:ml-auto">
          Nur ein Vorschlag – die Kanzlei entscheidet.
        </span>
      </div>
      {!triage ? (
        <div className="flex flex-col gap-3 px-4 py-5 sm:px-6">
          <p className="m-0 text-[15px] text-muted-2">
            Für diese Anfrage gibt es noch keinen KI-Vorschlag. Eine Person ordnet sie selbst ein.
          </p>
          {neuStartKnopf('KI-Vorschlag erstellen')}
        </div>
      ) : (
        <>
          <Pruefleiste pruefungen={triage.pruefungen} />
          {triage.gueltig ? (
            <Vorschlag triage={triage} />
          ) : (
            <div className="flex flex-col gap-4 px-4 py-5 sm:px-6 sm:py-[22px]">
              <div className="flex flex-col gap-2 rounded-tile border border-hinweis-border bg-hinweis-bg p-4">
                <h3 className="m-0 flex items-center gap-2 text-[15px] font-heading text-hinweis-titel">
                  <TriangleAlert aria-hidden="true" size={18} strokeWidth={2} />
                  KI-Vorschlag nicht verwendbar
                </h3>
                <p className="m-0 text-sm leading-normal text-hinweis-text">
                  {triage.versuche > 0
                    ? `Die KI-Antwort hat die Prüfungen nach ${triage.versuche} ${mehrzahl(triage.versuche, 'Versuch', 'Versuchen')} nicht bestanden.`
                    : 'Die KI hat keine Antwort geliefert.'}{' '}
                  Eine Person ordnet die Anfrage selbst ein und prüft die Fristen.
                </p>
                <ul
                  aria-label="Fehler der Prüfung"
                  className="m-0 flex flex-col gap-1 pl-5 font-mono text-[13px] leading-normal text-hinweis-text"
                >
                  {triage.fehler.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
              {neuStartKnopf('Erneut versuchen')}
            </div>
          )}
        </>
      )}
    </section>
  );
}
