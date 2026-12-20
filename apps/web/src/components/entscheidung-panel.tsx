import { can } from '@plattform/auth';
import type { components } from '@plattform/contract';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BEREITS_ENTSCHIEDEN, pruefeEntscheidung, REGEL_WEITERLEITEN } from 'api/browser';
import { Check } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { ApiFehler, problemDetail, schluessel, type AnfrageDetail } from '../lib/anfragen.ts';
import { formatDatum } from '../lib/format.ts';
import { DRINGLICHKEIT_LABEL, entscheidungLabel, RECHTSGEBIET_LABEL } from '../lib/labels.ts';
import { istTrainingsbeispiel } from '../lib/quellen.ts';
import { useApi, useSession } from '../lib/session.ts';
import { Button } from '../ui/button.tsx';
import { Field, Select, Textarea } from '../ui/field.tsx';

type EntscheidungNeu = components['schemas']['EntscheidungNeu'];
type Rechtsgebiet = components['schemas']['Rechtsgebiet'];
type Dringlichkeit = components['schemas']['Dringlichkeit'];
type Modus = 'korrigieren' | 'weiterleiten' | 'ablehnen';

const RECHTSGEBIETE = Object.keys(RECHTSGEBIET_LABEL) as Rechtsgebiet[];
const DRINGLICHKEITEN = Object.keys(DRINGLICHKEIT_LABEL) as Dringlichkeit[];

const ERGEBNIS_FARBE: Record<string, string> = {
  angenommen: 'bg-status-angenommen-bg text-status-angenommen',
  abgelehnt: 'bg-status-abgelehnt-bg text-status-abgelehnt',
  weitergeleitet: 'bg-status-weitergeleitet-bg text-status-weitergeleitet',
};

/**
 * Entscheidung der Kanzlei: annehmen, korrigieren, weiterleiten (nur Partnerin), ablehnen (mit
 * Begründung). Die Regeln prüft vor dem Senden dieselbe Funktion wie der Server; Meldungen des
 * Servers (Regel, 409) erscheinen wörtlich.
 */
export function EntscheidungPanel({ anfrage }: { anfrage: AnfrageDetail }) {
  const titelId = useId();
  const api = useApi();
  const { me } = useSession();
  const queryClient = useQueryClient();
  const [modus, setModus] = useState<Modus | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [feldFehler, setFeldFehler] = useState<string | null>(null);
  const ki = anfrage.triage?.gueltig ? anfrage.triage : undefined;
  const [rechtsgebiet, setRechtsgebiet] = useState<Rechtsgebiet | ''>(ki?.rechtsgebiet ?? '');
  const [dringlichkeit, setDringlichkeit] = useState<Dringlichkeit | ''>(ki?.dringlichkeit ?? '');
  const [begruendung, setBegruendung] = useState('');
  const [an, setAn] = useState('');
  const ersterFeldRef = useRef<HTMLSelectElement & HTMLTextAreaElement>(null);
  const ausloeser = useRef<Partial<Record<Modus, HTMLButtonElement | null>>>({});
  const ergebnisRef = useRef<HTMLDivElement>(null);

  const rolle = me ? { role: me.rolle } : null;
  const darfWeiterleiten = can(rolle, 'entscheidung:weiterleiten');
  const offen = anfrage.status === 'neu' || anfrage.status === 'in_pruefung';

  const personen = useQuery({
    queryKey: schluessel.personen(me?.id),
    enabled: modus === 'weiterleiten' && darfWeiterleiten,
    queryFn: async () => {
      const { data, error, response } = await api.GET('/personen');
      if (!data) throw new ApiFehler(response.status, problemDetail(error));
      return data.eintraege;
    },
  });
  const ziele = (personen.data ?? []).filter((p) => p.id !== me?.id);
  const anGewaehlt = an || ziele[0]?.id || '';

  useEffect(() => {
    if (modus) ersterFeldRef.current?.focus();
  }, [modus]);

  const senden = useMutation({
    mutationFn: async (body: EntscheidungNeu) => {
      const { data, error, response } = await api.POST('/anfragen/{id}/entscheidungen', {
        params: { path: { id: anfrage.id } },
        body,
      });
      if (!data) throw new ApiFehler(response.status, problemDetail(error));
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(schluessel.anfrage(me?.id, anfrage.id), data);
      void queryClient.invalidateQueries({ queryKey: ['anfragen'] });
      setModus(null);
      setMeldung(null);
      // Das Ergebnis vorlesen lassen: Fokus auf die Bestätigung (nach dem Rendern).
      requestAnimationFrame(() => ergebnisRef.current?.focus());
    },
    onError: (error) => {
      if (error instanceof ApiFehler && error.status === 409) {
        // Jemand war schneller: Meldung zeigen und den neuen Stand laden.
        setMeldung(error.detail ?? BEREITS_ENTSCHIEDEN);
        setModus(null);
        void queryClient.invalidateQueries({ queryKey: ['anfrage'] });
        void queryClient.invalidateQueries({ queryKey: ['anfragen'] });
        return;
      }
      setMeldung(
        error instanceof ApiFehler && error.detail
          ? error.detail
          : 'Die Entscheidung konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.',
      );
    },
  });

  function oeffne(neu: Modus) {
    setModus(neu);
    setFeldFehler(null);
    setMeldung(null);
  }

  function abbrechen() {
    const zurueck = modus ? ausloeser.current[modus] : null;
    setModus(null);
    setFeldFehler(null);
    // Fokus zurück auf den Knopf, der das Formular geöffnet hat (nach dem Rendern).
    requestAnimationFrame(() => zurueck?.focus());
  }

  /** Prüft mit der Regel des Servers; bei einem Verstoß Meldung am Feld, nichts wird gesendet. */
  function entscheide(body: EntscheidungNeu) {
    const kanzleiIds = (personen.data ?? []).map((p) => p.id);
    const regel = pruefeEntscheidung(body, { kanzleiIds });
    if (regel) {
      setFeldFehler(regel);
      ersterFeldRef.current?.focus();
      return;
    }
    setFeldFehler(null);
    setMeldung(null);
    senden.mutate(body);
  }

  function absenden(event: FormEvent) {
    event.preventDefault();
    if (modus === 'ablehnen') {
      entscheide({ aktion: 'ablehnen', begruendung: begruendung.trim() || undefined });
    } else if (modus === 'korrigieren') {
      entscheide({
        aktion: 'korrigieren',
        ...(rechtsgebiet && { rechtsgebiet }),
        ...(dringlichkeit && { dringlichkeit }),
      });
    } else if (modus === 'weiterleiten') {
      if (!anGewaehlt) return setFeldFehler(REGEL_WEITERLEITEN);
      entscheide({ aktion: 'weiterleiten', an: anGewaehlt });
    }
  }

  const letzte = anfrage.entscheidungen?.at(-1);
  const sendet = senden.isPending;

  return (
    <section
      aria-labelledby={titelId}
      className="flex flex-col gap-3.5 rounded-card border-2 border-brand bg-surface p-5"
    >
      <h2 id={titelId} className="m-0 text-lg font-heading">
        Entscheidung
      </h2>

      {meldung && (
        <p role="alert" className="m-0 text-sm font-medium text-danger">
          {meldung}
        </p>
      )}

      {!offen && letzte && (
        <div
          ref={ergebnisRef}
          tabIndex={-1}
          className={`flex items-start gap-2.5 rounded-tile p-3.5 ${ERGEBNIS_FARBE[anfrage.status] ?? 'bg-surface-soft text-ink'}`}
        >
          <Check aria-hidden="true" size={20} strokeWidth={2.4} className="mt-0.5 shrink-0" />
          <div className="flex flex-col gap-1">
            <strong className="text-[15px] font-semibold">{entscheidungLabel(letzte)}</strong>
            <span className="text-[13px] text-ink-2">
              {letzte.entschiedenVon.name} · {formatDatum(letzte.erstelltAm)}
              {istTrainingsbeispiel(letzte) && ' · als Trainingsbeispiel gespeichert'}
            </span>
            {letzte.begruendung && (
              <span className="text-[13px] text-ink-2">Begründung: {letzte.begruendung}</span>
            )}
          </div>
        </div>
      )}

      {!offen && !letzte && (
        <p className="m-0 text-sm text-muted-2">Diese Anfrage ist bereits entschieden.</p>
      )}

      {offen && !modus && (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              disabled={sendet}
              onClick={() => {
                setMeldung(null);
                senden.mutate({ aktion: 'annehmen' });
              }}
            >
              Annehmen
            </Button>
            <Button
              variant="neutral"
              ref={(el) => {
                ausloeser.current.korrigieren = el;
              }}
              disabled={sendet}
              onClick={() => oeffne('korrigieren')}
            >
              Korrigieren
            </Button>
            {darfWeiterleiten && (
              <Button
                variant="neutral"
                ref={(el) => {
                  ausloeser.current.weiterleiten = el;
                }}
                disabled={sendet}
                onClick={() => oeffne('weiterleiten')}
              >
                Weiterleiten
              </Button>
            )}
            <Button
              variant="danger"
              ref={(el) => {
                ausloeser.current.ablehnen = el;
              }}
              disabled={sendet}
              onClick={() => oeffne('ablehnen')}
            >
              Ablehnen
            </Button>
          </div>
          <p className="m-0 text-[13px] leading-normal text-muted">
            Jede Entscheidung wird mit Person, Zeit sowie Vorher und Nachher gespeichert und fließt
            in den Trainingsdaten-Export ein.
          </p>
        </>
      )}

      {offen && modus && (
        <form onSubmit={absenden} noValidate className="flex flex-col gap-3.5">
          {modus === 'korrigieren' && (
            <>
              <Field label="Rechtsgebiet" error={feldFehler}>
                {(control) => (
                  <Select
                    {...control}
                    ref={ersterFeldRef}
                    value={rechtsgebiet}
                    onChange={(e) => setRechtsgebiet(e.target.value as Rechtsgebiet | '')}
                  >
                    {!ki?.rechtsgebiet && <option value="">Bitte wählen</option>}
                    {RECHTSGEBIETE.map((r) => (
                      <option key={r} value={r}>
                        {RECHTSGEBIET_LABEL[r]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Dringlichkeit">
                {(control) => (
                  <Select
                    {...control}
                    value={dringlichkeit}
                    onChange={(e) => setDringlichkeit(e.target.value as Dringlichkeit | '')}
                  >
                    {!ki?.dringlichkeit && <option value="">Bitte wählen</option>}
                    {DRINGLICHKEITEN.map((d) => (
                      <option key={d} value={d}>
                        {DRINGLICHKEIT_LABEL[d]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </>
          )}

          {modus === 'weiterleiten' && (
            <Field
              label="Weiterleiten an"
              hint="Nur die Rolle Partnerin darf weiterleiten."
              error={
                feldFehler ??
                (personen.isError ? 'Die Personen konnten nicht geladen werden.' : null)
              }
            >
              {(control) => (
                <Select
                  {...control}
                  ref={ersterFeldRef}
                  value={anGewaehlt}
                  onChange={(e) => setAn(e.target.value)}
                >
                  {personen.isPending && <option value="">Personen werden geladen …</option>}
                  {ziele.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          )}

          {modus === 'ablehnen' && (
            <Field label="Begründung (Pflicht)" error={feldFehler}>
              {(control) => (
                <Textarea
                  {...control}
                  ref={ersterFeldRef}
                  rows={3}
                  maxLength={1000}
                  placeholder="z. B. Kein Mandat in diesem Bereich"
                  value={begruendung}
                  onChange={(e) => setBegruendung(e.target.value)}
                />
              )}
            </Field>
          )}

          <div className="flex gap-2.5">
            <Button
              type="submit"
              variant={modus === 'ablehnen' ? 'danger-solid' : 'primary'}
              className="flex-1"
              disabled={sendet}
            >
              {modus === 'korrigieren'
                ? 'Korrigiert annehmen'
                : modus === 'weiterleiten'
                  ? 'Weiterleiten'
                  : 'Ablehnen'}
            </Button>
            <Button variant="neutral" onClick={abbrechen}>
              Abbrechen
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
