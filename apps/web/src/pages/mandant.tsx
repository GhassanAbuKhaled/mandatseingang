import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { StatusBadge } from '../components/status-badge.tsx';
import { ApiFehler, problemDetail, schluessel, useAnfragen } from '../lib/anfragen.ts';
import { formatDatum } from '../lib/format.ts';
import { useApi, useSession } from '../lib/session.ts';
import { Button } from '../ui/button.tsx';
import { Field, Input, Textarea } from '../ui/field.tsx';

const TEXT_MIN = 20;
const TEXT_MAX = 10_000;
const BETREFF_MIN = 3;
const zahl = new Intl.NumberFormat('de-DE');

/** Formular; Unternehmen ist mit der Firma aus /me vorbelegt, bis die Person es selbst ändert. */
function NeueAnfrage({ unternehmenVorbelegt }: { unternehmenVorbelegt: string }) {
  const api = useApi();
  const { me } = useSession();
  const queryClient = useQueryClient();
  const titelId = useId();
  const zaehlerId = useId();
  const fehltId = useId();
  const [betreff, setBetreff] = useState('');
  // `null`: noch nicht angefasst – dann gilt die Vorbelegung (kommt nach, sobald /me geladen ist).
  const [eigenesUnternehmen, setUnternehmen] = useState<string | null>(null);
  const unternehmen = eigenesUnternehmen ?? unternehmenVorbelegt;
  const [text, setText] = useState('');
  const [gesendet, setGesendet] = useState(false);

  const laenge = text.trim().length;
  const gueltig = betreff.trim().length >= BETREFF_MIN && laenge >= TEXT_MIN && laenge <= TEXT_MAX;
  // Warum „Anfrage senden“ gesperrt ist – erst, wenn die Person angefangen hat zu schreiben.
  const fehlt = [
    betreff.trim().length < BETREFF_MIN && `ein Betreff mit mindestens ${BETREFF_MIN} Zeichen`,
    laenge < TEXT_MIN && `Ihr Anliegen mit mindestens ${TEXT_MIN} Zeichen`,
  ].filter(Boolean);
  const fehltText =
    fehlt.length > 0 && (betreff.trim() || text.trim())
      ? `Zum Senden fehlt noch: ${fehlt.join(' und ')}.`
      : null;

  const senden = useMutation({
    mutationFn: async () => {
      const { data, error, response } = await api.POST('/anfragen', {
        body: {
          betreff: betreff.trim(),
          text: text.trim(),
          ...(unternehmen.trim() && { unternehmen: unternehmen.trim() }),
        },
      });
      if (!data) throw new ApiFehler(response.status, problemDetail(error));
      return data;
    },
    onSuccess: () => {
      setBetreff('');
      setText('');
      setGesendet(true);
      return queryClient.invalidateQueries({ queryKey: schluessel.anfragen(me?.id) });
    },
  });

  function absenden(event: FormEvent) {
    event.preventDefault();
    if (!gueltig || senden.isPending) return;
    setGesendet(false);
    senden.mutate();
  }

  return (
    <section
      aria-labelledby={titelId}
      className="flex min-w-0 flex-[999_1_560px] flex-col gap-4 rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      <h2 id={titelId} className="m-0 text-lg font-heading">
        Neue Anfrage
      </h2>
      <form onSubmit={absenden} className="flex flex-col gap-4">
        <Field label="Betreff">
          {(control) => (
            <Input
              {...control}
              value={betreff}
              maxLength={200}
              placeholder="z. B. Kündigung eines Liefervertrags"
              onChange={(e) => {
                setBetreff(e.target.value);
                setGesendet(false);
              }}
            />
          )}
        </Field>
        <Field label="Unternehmen (optional)">
          {(control) => (
            <Input
              {...control}
              value={unternehmen}
              maxLength={200}
              onChange={(e) => setUnternehmen(e.target.value)}
            />
          )}
        </Field>
        <Field label="Ihr Anliegen">
          {(control) => (
            <>
              <Textarea
                {...control}
                aria-describedby={[control['aria-describedby'], zaehlerId]
                  .filter(Boolean)
                  .join(' ')}
                rows={7}
                maxLength={TEXT_MAX}
                value={text}
                placeholder="Beschreiben Sie den Sachverhalt in eigenen Worten. Nennen Sie wichtige Daten, z. B. wann Sie ein Schreiben erhalten haben."
                className="resize-y leading-[1.55]"
                onChange={(e) => {
                  setText(e.target.value);
                  setGesendet(false);
                }}
              />
              <p
                id={zaehlerId}
                className="m-0 flex flex-wrap justify-between gap-2 text-[13px] text-muted"
              >
                <span>Mindestens {TEXT_MIN} Zeichen.</span>
                <span
                  className={
                    laenge > 0 && laenge < TEXT_MIN ? 'font-medium text-dringlichkeit-mittel' : ''
                  }
                >
                  {zahl.format(laenge)} / {zahl.format(TEXT_MAX)} Zeichen
                </span>
              </p>
            </>
          )}
        </Field>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Button
            type="submit"
            disabled={!gueltig || senden.isPending}
            aria-describedby={fehltText ? fehltId : undefined}
          >
            Anfrage senden
          </Button>
          <p className="m-0 flex-[1_1_260px] text-[13px] text-muted">
            Eine KI sortiert Ihre Anfrage vor. Eine Person der Kanzlei prüft und entscheidet.
          </p>
        </div>
        {fehltText && (
          <p id={fehltId} className="m-0 text-[13px] font-medium text-dringlichkeit-mittel">
            {fehltText}
          </p>
        )}
        <div role="status">
          {gesendet && (
            <p className="m-0 rounded-tile bg-status-angenommen-bg px-3.5 py-3 text-sm text-status-angenommen">
              Vielen Dank. Ihre Anfrage ist eingegangen und wird geprüft.
            </p>
          )}
        </div>
        {senden.isError && (
          <p role="alert" className="m-0 text-sm font-medium text-danger">
            {senden.error instanceof ApiFehler && senden.error.detail
              ? senden.error.detail
              : 'Die Anfrage konnte nicht gesendet werden. Bitte versuchen Sie es erneut.'}
          </p>
        )}
      </form>
    </section>
  );
}

function MeineAnfragen() {
  const titelId = useId();
  const anfragen = useAnfragen();
  return (
    <section
      aria-labelledby={titelId}
      className="flex min-w-0 flex-[1_1_360px] flex-col gap-3.5 rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      <h2 id={titelId} className="m-0 text-lg font-heading">
        Meine Anfragen
      </h2>
      {anfragen.isError ? (
        <p role="alert" className="m-0 text-sm font-medium text-danger">
          Ihre Anfragen konnten nicht geladen werden. Bitte laden Sie die Seite neu.
        </p>
      ) : anfragen.isPending ? (
        <p role="status" className="m-0 text-sm text-muted">
          Anfragen werden geladen …
        </p>
      ) : anfragen.data.length === 0 ? (
        <p className="m-0 text-sm text-muted-2">Sie haben noch keine Anfrage gesendet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
          {anfragen.data.map((a) => (
            <li
              key={a.id}
              className="flex flex-col gap-1.5 rounded-tile border border-border-soft p-3.5"
            >
              <div className="flex items-start gap-2.5">
                <strong className="flex-1 text-[15px] font-semibold">{a.betreff}</strong>
                <StatusBadge status={a.status} size="sm" />
              </div>
              <span className="text-[13px] text-muted">
                Gesendet am {formatDatum(a.erstelltAm)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="m-0 flex items-start gap-2.5 rounded-tile bg-surface-soft px-3.5 py-3 text-[13px] leading-normal text-muted-2">
        <Lock aria-hidden="true" size={16} strokeWidth={2} className="mt-0.5 shrink-0" />
        <span>
          Sie sehen nur den Status Ihrer eigenen Anfragen. Die KI-Einschätzung ist nur für die
          Kanzlei sichtbar.
        </span>
      </p>
    </section>
  );
}

/** Mandantenportal (Bildschirm 3): neue Anfrage stellen, eigene Anfragen mit Status. */
export function MandantSeite() {
  const api = useApi();
  const { me } = useSession();
  // Firma aus /me (Vorbelegung); die Sitzung kennt nur Name und Rolle.
  const ich = useQuery({
    queryKey: schluessel.me(me?.id),
    queryFn: async () => {
      const { data, error, response } = await api.GET('/me');
      if (!data) throw new ApiFehler(response.status, problemDetail(error));
      return data;
    },
  });
  const unternehmen = ich.data?.unternehmen;

  return (
    <div className="flex flex-col gap-6">
      <title>Meine Anfragen – Mandatseingang</title>
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 text-[28px] leading-tight font-heading tracking-[-0.02em] sm:text-[32px]">
          Guten Tag, {me?.name}
        </h1>
        <p className="m-0 text-[15px] text-muted">
          {unternehmen ? `${unternehmen} · ` : ''}Schildern Sie Ihr Anliegen. Wir melden uns nach
          der Prüfung.
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <NeueAnfrage key={me?.id} unternehmenVorbelegt={unternehmen ?? ''} />
        <MeineAnfragen />
      </div>
    </div>
  );
}
