import type { components } from '@plattform/contract';
import type { Passage } from '@plattform/ai';
import { useId, useState } from 'react';
import { ArtChip } from '../components/art-chip.tsx';
import { ART_LABEL } from '../lib/labels.ts';
import { host } from '../lib/quellen.ts';
import { PASSAGEN } from '../lib/wissen.ts';

type Art = components['schemas']['Treffer']['art'];
const ARTEN = Object.keys(ART_LABEL) as Art[];

const FILTER =
  'min-h-11 cursor-pointer rounded-lg border px-3 text-sm aria-pressed:border-brand aria-pressed:bg-brand-tint aria-pressed:font-semibold aria-pressed:text-brand';

function PassageKarte({ passage: p }: { passage: Passage }) {
  const [offen, setOffen] = useState(false);
  const textId = useId();
  return (
    <article className="flex h-full flex-col gap-2.5 rounded-card border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center gap-2">
        <ArtChip art={p.art} />
        <span className="font-mono text-xs text-muted">{p.id}</span>
      </div>
      <h2 className="m-0 text-base font-heading">{p.titel}</h2>
      <p className="m-0 text-[13px] text-muted">
        {p.dokument}
        {p.abschnitt && ` · ${p.abschnitt}`}
      </p>
      {/* Reiner Text (kein Markdown, kein HTML), Absätze bleiben erhalten. */}
      <div
        id={textId}
        data-passagentext
        className={`text-sm leading-relaxed whitespace-pre-line text-ink-2 ${offen ? '' : 'line-clamp-4'}`}
      >
        {p.text}
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1">
        <button
          type="button"
          aria-expanded={offen}
          aria-controls={textId}
          onClick={() => setOffen(!offen)}
          className="min-h-11 cursor-pointer text-[13px] font-semibold text-brand underline-offset-2 hover:underline"
        >
          {offen ? 'Text kürzen' : 'Ganzen Text zeigen'}
        </button>
        {p.quelleUrl && (
          <a
            href={p.quelleUrl}
            target="_blank"
            rel="noreferrer"
            className="text-[13px] font-semibold"
          >
            Gesetzestext auf {host(p.quelleUrl)} ↗
            <span className="sr-only"> (öffnet in neuem Tab)</span>
          </a>
        )}
      </div>
    </article>
  );
}

/** Wissensbasis: alle Passagen, in denen die Suche des KI-Vorschlags ihre Quellen findet. */
export function WissenSeite() {
  const [art, setArt] = useState<Art | null>(null);
  const anzahl = (a: Art) => PASSAGEN.filter((p) => p.art === a).length;
  const sichtbar = PASSAGEN.filter((p) => !art || p.art === art);

  return (
    <div className="flex flex-col gap-6">
      <title>Wissensbasis – Mandatseingang</title>
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 text-[28px] leading-tight font-heading tracking-[-0.02em] sm:text-[32px]">
          Wissensbasis
        </h1>
        <p className="m-0 max-w-[72ch] text-[15px] text-muted">
          {PASSAGEN.length} Passagen: Auszüge aus Gesetzen (wörtlich, mit Link auf den amtlichen
          Text) sowie Leitfäden und Musterfälle der Musterkanzlei (fiktiv). Hier sucht die KI-Triage
          ihre Quellen.
        </p>
      </div>
      <div role="group" aria-label="Nach Art filtern" className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={art === null}
          onClick={() => setArt(null)}
          className={`${FILTER} border-border-strong bg-surface text-muted-2`}
        >
          Alle ({PASSAGEN.length})
        </button>
        {ARTEN.map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={art === a}
            onClick={() => setArt(a)}
            className={`${FILTER} border-border-strong bg-surface text-muted-2`}
          >
            {ART_LABEL[a]} ({anzahl(a)})
          </button>
        ))}
      </div>
      <p role="status" className="sr-only">
        {sichtbar.length} Passagen angezeigt
      </p>
      <ul className="m-0 grid list-none gap-4 p-0 lg:grid-cols-2">
        {sichtbar.map((p) => (
          <li key={p.id}>
            <PassageKarte passage={p} />
          </li>
        ))}
      </ul>
    </div>
  );
}
