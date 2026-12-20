import { formatTag, formatZahl } from '../lib/format.ts';
import { METHODE_LABEL } from '../lib/labels.ts';
import { LINKS } from '../lib/links.ts';
import { MESSUNG } from '../lib/messung.ts';
import { Code } from '../ui/code.tsx';
import { Table, Td, Th } from '../ui/table.tsx';

const ALLE_VERFAHREN = ['bm25', 'vektor', 'hybrid'];

/** Messung der Suche: Hit@3 und MRR aus `docs/messung-suche.json`, nichts geschätzt. */
export function MessungSeite() {
  const gemessen = new Set(MESSUNG.ergebnisse.map((e) => e.methode));
  const offen = ALLE_VERFAHREN.filter((v) => !gemessen.has(v));
  return (
    <div className="flex max-w-[860px] flex-col gap-6">
      <title>Messung der Suche – Mandatseingang</title>
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 text-[28px] leading-tight font-heading tracking-[-0.02em] sm:text-[32px]">
          Messung der Suche
        </h1>
        <p className="m-0 text-[15px] leading-relaxed text-muted-2">
          Findet die Suche die Quellen, die eine Fachperson erwarten würde? Gemessen mit{' '}
          <Code>npm run eval:suche</Code>: {MESSUNG.faelle} Testanfragen mit erwarteten Quellen,
          gesucht in {MESSUNG.passagen} Passagen der Wissensbasis. Stand {formatTag(MESSUNG.stand)}.
        </p>
      </div>

      <Table label="Ergebnisse der Messung">
        <thead>
          <tr>
            <Th>Verfahren</Th>
            <Th>Hit@{MESSUNG.k}</Th>
            <Th>MRR</Th>
          </tr>
        </thead>
        <tbody>
          {MESSUNG.ergebnisse.map((e) => (
            <tr key={e.methode} className="[&:last-child>td]:border-b-0">
              <Td className="font-medium">{METHODE_LABEL[e.methode] ?? e.methode}</Td>
              <Td className="font-mono">{formatZahl(e.hitAt3)}</Td>
              <Td className="font-mono">{formatZahl(e.mrr)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>

      <dl className="m-0 grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1 rounded-tile border border-border-soft bg-surface p-4">
          <dt className="text-sm font-semibold">Hit@{MESSUNG.k}</dt>
          <dd className="m-0 text-sm leading-normal text-muted-2">
            Anteil der Testanfragen, bei denen mindestens eine erwartete Quelle unter den ersten{' '}
            {MESSUNG.k} Treffern ist.
          </dd>
        </div>
        <div className="flex flex-col gap-1 rounded-tile border border-border-soft bg-surface p-4">
          <dt className="text-sm font-semibold">MRR</dt>
          <dd className="m-0 text-sm leading-normal text-muted-2">
            Mittelwert von 1 / Rang der ersten erwarteten Quelle (unter den ersten 10 Treffern,
            sonst 0). 1,00 hieße: immer auf Platz 1.
          </dd>
        </div>
      </dl>

      {offen.length > 0 && (
        <p className="m-0 rounded-tile bg-brand-tint px-4 py-3 text-sm leading-normal text-brand">
          Bisher gemessen: {[...gemessen].map((m) => METHODE_LABEL[m] ?? m).join(', ')}.{' '}
          {offen.includes('vektor') && offen.includes('hybrid')
            ? 'Vektor- und Hybridsuche folgen im vollen Setup (pgvector); ihre Werte erscheinen hier, sobald sie gemessen sind.'
            : `${offen.map((m) => METHODE_LABEL[m] ?? m).join(', ')} folgt im vollen Setup.`}
        </p>
      )}

      <p className="m-0 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <a href={LINKS.messungDoku} target="_blank" rel="noreferrer" className="font-semibold">
          Ergebnis in docs/messung-suche.md ↗<span className="sr-only"> (öffnet in neuem Tab)</span>
        </a>
        <a href={LINKS.testanfragen} target="_blank" rel="noreferrer" className="font-semibold">
          Testanfragen mit erwarteten Quellen ↗
          <span className="sr-only"> (öffnet in neuem Tab)</span>
        </a>
      </p>
    </div>
  );
}
