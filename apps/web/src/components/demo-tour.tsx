import { useId, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { AnfrageKurz } from '../lib/anfragen.ts';
import { LINKS } from '../lib/links.ts';
import { useDemo, useSession } from '../lib/session.ts';

function Schritt({
  nummer,
  titel,
  text,
  children,
}: {
  nummer: number;
  titel: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <li className="flex flex-[1_1_220px] flex-col gap-1.5 rounded-tile border border-border-soft bg-surface-soft p-4">
      <span
        aria-hidden="true"
        className="flex size-[26px] items-center justify-center rounded-full bg-brand text-[13px] font-semibold text-white"
      >
        {nummer}
      </span>
      <h3 className="m-0 text-[15px] font-semibold">{titel}</h3>
      <p className="m-0 text-[13px] leading-normal text-muted-2">{text}</p>
      {children}
    </li>
  );
}

const LINK = 'mt-0.5 self-start text-[13px] font-semibold';

/**
 * „In 2 Minuten durch die Demo“: vier Schritte (nur im Demo-Modus, dort gibt es den
 * Rollenwechsel). Schritt 3 öffnet die erste Beispielanfrage; der Pull Request erscheint erst mit
 * Link, wenn er veröffentlicht ist, bis dahin steht dort ein Hinweis.
 */
export function DemoTour({ eintraege }: { eintraege: readonly AnfrageKurz[] | undefined }) {
  const titelId = useId();
  const demo = useDemo();
  const session = useSession();
  const mandantin = demo?.users.find((u) => u.role === 'mandant');
  // Die erste Beispielanfrage kennt nur die Demo (Beispiele gehören nicht ins Bundle ohne Demo).
  const beispiel =
    eintraege?.find((e) => e.betreff === demo?.beispielBetreff) ?? eintraege?.[0] ?? null;
  const alsMandantin = () => {
    if (mandantin) session.switchTo?.(mandantin.id);
  };

  return (
    <section
      aria-labelledby={titelId}
      className="flex flex-col gap-4 rounded-card border border-border bg-surface px-4 py-5 sm:px-6 sm:py-[22px]"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
        <h2 id={titelId} className="m-0 text-[17px] font-heading">
          In 2 Minuten durch die Demo
        </h2>
        <p className="m-0 text-[13px] text-muted">
          Vier Schritte zeigen Rollen, KI-Vorschlag mit Quellen und die Vertragsprüfung in der CI.
        </p>
      </div>
      <ol className="m-0 flex list-none flex-wrap gap-3 p-0">
        <Schritt
          nummer={1}
          titel="Rolle wechseln"
          text="Oben rechts. Jede Rolle sieht nur, was sie sehen darf."
        >
          {mandantin && (
            <Link to="/mandant" onClick={alsMandantin} className={LINK}>
              Als Mandantin ansehen →
            </Link>
          )}
        </Schritt>
        <Schritt
          nummer={2}
          titel="Anfrage stellen"
          text="Als Mandantin ein Anliegen im Freitext senden. Die Triage läuft sofort."
        >
          {mandantin && (
            <Link to="/mandant" onClick={alsMandantin} className={LINK}>
              Anfrage schreiben →
            </Link>
          )}
        </Schritt>
        <Schritt
          nummer={3}
          titel="KI-Vorschlag prüfen"
          text="Zitate und Quellen sehen, dann annehmen, korrigieren oder ablehnen."
        >
          {beispiel && (
            <Link to={`/anfrage/${beispiel.id}`} className={LINK}>
              Beispiel öffnen →
            </Link>
          )}
        </Schritt>
        <Schritt
          nummer={4}
          titel="Vertragsprüfung ansehen"
          text="Ein Pull Request benennt ein Feld um, und die CI wird rot."
        >
          {LINKS.vertragsPr ? (
            <a href={LINKS.vertragsPr} target="_blank" rel="noreferrer" className={LINK}>
              Pull Request auf GitHub ↗<span className="sr-only"> (öffnet in neuem Tab)</span>
            </a>
          ) : (
            <span className="mt-0.5 text-[13px] text-muted">
              Der Link folgt, sobald er veröffentlicht ist.
            </span>
          )}
        </Schritt>
      </ol>
    </section>
  );
}
