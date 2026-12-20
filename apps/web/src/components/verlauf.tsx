import { useId } from 'react';
import type { AnfrageDetail } from '../lib/anfragen.ts';
import { formatDatum, formatKurz } from '../lib/format.ts';

/** Verlauf der Anfrage: Eingang, Triage, Öffnen, Entscheidung – mit Zeit und Person. */
export function Verlauf({ eintraege }: { eintraege: NonNullable<AnfrageDetail['verlauf']> }) {
  const titelId = useId();
  return (
    <section
      aria-labelledby={titelId}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5"
    >
      <h2 id={titelId} className="m-0 text-lg font-heading">
        Verlauf
      </h2>
      {eintraege.length === 0 ? (
        <p className="m-0 text-sm text-muted-2">Noch keine Einträge.</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-3 p-0 text-sm">
          {eintraege.map((e, i) => (
            <li key={i} className="flex gap-3">
              <time
                dateTime={e.zeit}
                title={formatDatum(e.zeit)}
                className="flex-[0_0_92px] pt-0.5 font-mono text-xs text-muted"
              >
                {formatKurz(e.zeit)}
              </time>
              <span>
                {e.text}
                {e.person && ` · ${e.person.name}`}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
