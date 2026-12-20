import { useId } from 'react';
import type { Treffer, Triage } from '../lib/anfragen.ts';
import { begriffeImText } from '../lib/begriffe.ts';
import { METHODE_LABEL } from '../lib/labels.ts';
import { host, verwendeteQuellen } from '../lib/quellen.ts';
import { ArtChip } from './art-chip.tsx';

const MAX_BEGRIFFE = 3;

/** „Warum gefunden: Begriffe „Information“, „Angebot“ … · Stichwort Rang 1 · Vektor Rang 2“ */
function warumGefunden(h: Treffer, suchtext: string): string {
  const begriffe = begriffeImText(h.gefundeneBegriffe, suchtext);
  const teile = [
    begriffe.length === 0
      ? 'inhaltlich ähnlich'
      : `Begriffe ${begriffe
          .slice(0, MAX_BEGRIFFE)
          .map((b) => `„${b}“`)
          .join(
            ', ',
          )}${begriffe.length > MAX_BEGRIFFE ? ` und ${begriffe.length - MAX_BEGRIFFE} weitere` : ''}`,
  ];
  if (h.raenge.bm25) teile.push(`Stichwort Rang ${h.raenge.bm25}`);
  if (h.raenge.vektor) teile.push(`Vektor Rang ${h.raenge.vektor}`);
  if (!h.raenge.bm25 && !h.raenge.vektor) teile.push(`${METHODE_LABEL[h.methode]} Rang ${h.rang}`);
  return `Warum gefunden: ${teile.join(' · ')}`;
}

/**
 * Alle Treffer der Suche in ihrer Reihenfolge (Q1 … Qn), markiert, ob der Vorschlag sie verwendet;
 * `suchtext` (Betreff und Anfrage) zeigt die Treffer-Begriffe in ihrer Schreibweise im Text.
 */
export function QuellenPanel({ triage, suchtext }: { triage: Triage; suchtext: string }) {
  const titelId = useId();
  const verwendet = verwendeteQuellen(triage);
  const anzahlVerwendet = triage.treffer.filter((h) => verwendet.has(h.passageId)).length;
  return (
    <section
      aria-labelledby={titelId}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id={titelId} className="m-0 text-lg font-heading">
          Gefundene Quellen
        </h2>
        <p className="m-0 text-[13px] text-muted">
          {triage.treffer.length} Treffer in der Wissensbasis · {anzahlVerwendet} im Vorschlag
          verwendet
        </p>
      </div>
      {triage.treffer.length === 0 ? (
        <p className="m-0 text-sm text-muted-2">Die Suche hat keine passende Quelle gefunden.</p>
      ) : (
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {triage.treffer.map((h, i) => {
            const genutzt = verwendet.has(h.passageId);
            return (
              <li key={h.passageId}>
                <article
                  aria-label={`Q${i + 1}: ${h.titel}`}
                  className={`flex flex-col gap-2 rounded-tile p-3.5 ${
                    genutzt
                      ? 'border border-border-soft'
                      : 'border border-dashed border-border-strong bg-surface-soft'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-[7px] py-0.5 font-mono text-xs font-medium ${
                        genutzt ? 'bg-brand text-white' : 'bg-border text-muted-2'
                      }`}
                    >
                      Q{i + 1}
                    </span>
                    <ArtChip art={h.art} />
                    <span
                      className={`ml-auto text-xs ${genutzt ? 'font-medium text-status-angenommen' : 'text-muted'}`}
                    >
                      {genutzt ? 'Verwendet' : 'Nicht verwendet'}
                    </span>
                  </div>
                  <h3 className="m-0 text-sm font-semibold">{h.titel}</h3>
                  {genutzt && (
                    <p className="m-0 text-[13px] leading-[1.55] text-muted-2">„{h.auszug}“</p>
                  )}
                  <p className="m-0 text-xs leading-normal text-muted">
                    {warumGefunden(h, suchtext)}
                  </p>
                  {h.quelleUrl && (
                    <a
                      href={h.quelleUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="self-start text-xs font-semibold"
                    >
                      Gesetzestext auf {host(h.quelleUrl)} ↗
                      <span className="sr-only"> (öffnet in neuem Tab)</span>
                    </a>
                  )}
                </article>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
