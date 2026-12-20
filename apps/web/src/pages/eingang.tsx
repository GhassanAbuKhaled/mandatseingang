import { can } from '@plattform/auth';
import type { components } from '@plattform/contract';
import { TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { DemoTour } from '../components/demo-tour.tsx';
import { DringlichkeitBadge } from '../components/dringlichkeit-badge.tsx';
import { ExportKnopf } from '../components/export-knopf.tsx';
import { StatusBadge } from '../components/status-badge.tsx';
import { useAnfragen, type AnfrageKurz } from '../lib/anfragen.ts';
import { BALD_TAGE, inTagen, naechsteFrist, passtZurSuche, zaehleEingang } from '../lib/eingang.ts';
import { formatDatum, formatTag } from '../lib/format.ts';
import { useHeute } from '../lib/heute.ts';
import { DRINGLICHKEIT_LABEL, kurzName, RECHTSGEBIET_LABEL, STATUS_LABEL } from '../lib/labels.ts';
import { useDemo, useSession } from '../lib/session.ts';
import { Chip } from '../ui/chip.tsx';
import { Table, Td, Th } from '../ui/table.tsx';

type Status = components['schemas']['Status'];
type Rechtsgebiet = components['schemas']['Rechtsgebiet'];
type Dringlichkeit = components['schemas']['Dringlichkeit'];

function Zaehler({ wert, label, warm }: { wert: number; label: string; warm?: boolean }) {
  return (
    <div className="flex flex-col-reverse justify-end gap-1 rounded-[14px] border border-border bg-surface px-3.5 py-3 sm:px-[18px] sm:py-4">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd
        className={`m-0 text-[28px] leading-tight font-heading tracking-[-0.02em] ${warm && wert > 0 ? 'text-dringlichkeit-hoch' : ''}`}
      >
        {wert}
      </dd>
    </div>
  );
}

function Filter<T extends string>({
  label,
  wert,
  optionen,
  onChange,
}: {
  label: string;
  wert: T | '';
  optionen: Readonly<Record<T, string>>;
  onChange: (wert: T | '') => void;
}) {
  return (
    <label className="flex items-center gap-2 text-[13px] text-muted-2">
      {label}
      <select
        value={wert}
        onChange={(e) => onChange(e.target.value as T | '')}
        className="min-h-11 rounded-lg border border-border-strong bg-surface px-2.5 text-sm text-ink"
      >
        <option value="">Alle</option>
        {(Object.entries(optionen) as [T, string][]).map(([wert, text]) => (
          <option key={wert} value={wert}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

const MUTED = 'text-sm text-muted';

function FristZelle({ eintrag, heute }: { eintrag: AnfrageKurz; heute: string }): ReactNode {
  const frist = naechsteFrist(eintrag, heute);
  switch (frist.art) {
    case 'manuell':
      return <span className={MUTED}>–</span>;
    case 'keine':
      return <span className={MUTED}>Keine erkannt</span>;
    case 'ohneDatum':
      return (
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium text-dringlichkeit-mittel">Datum fehlt</span>
          <span className="text-xs text-muted">{frist.kurz}</span>
        </div>
      );
    case 'datum':
      return (
        <div className="flex flex-col gap-0.5">
          <span className="font-mono text-sm font-medium">{formatTag(frist.datum)}</span>
          <span
            className={`text-xs ${frist.tage <= BALD_TAGE ? 'font-medium text-dringlichkeit-hoch' : 'text-muted'}`}
          >
            {inTagen(frist.tage)} · {frist.kurz}
          </span>
        </div>
      );
  }
}

function RechtsgebietZelle({ eintrag }: { eintrag: AnfrageKurz }) {
  if (eintrag.rechtsgebiet) {
    return (
      <Chip variant="rechtsgebiet" size="md">
        {RECHTSGEBIET_LABEL[eintrag.rechtsgebiet]}
      </Chip>
    );
  }
  if (eintrag.kiStatus === 'ungueltig') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-dringlichkeit-mittel">
        <TriangleAlert aria-hidden="true" size={15} strokeWidth={2} className="shrink-0" />
        KI-Vorschlag nicht verwendbar
      </span>
    );
  }
  return <span className="text-[13px] text-muted">Kein KI-Vorschlag</span>;
}

function StatusZelle({ eintrag }: { eintrag: AnfrageKurz }) {
  const zusatz =
    eintrag.status === 'weitergeleitet' && eintrag.zugewiesenAn
      ? `an ${kurzName(eintrag.zugewiesenAn.name)}`
      : eintrag.status === 'in_pruefung' && eintrag.geoeffnetVon
        ? kurzName(eintrag.geoeffnetVon.name)
        : null;
  return (
    <div className="flex flex-col items-start gap-1">
      <StatusBadge status={eintrag.status} />
      {zusatz && <span className="text-xs text-muted">{zusatz}</span>}
    </div>
  );
}

/** Eingang der Kanzlei (Bildschirm 1): Zähler, Filter und Tabelle in der Reihenfolge der API. */
export function EingangSeite() {
  const session = useSession();
  const demo = useDemo();
  const heute = useHeute();
  const anfragen = useAnfragen();
  const [status, setStatus] = useState<Status | ''>('');
  const [rechtsgebiet, setRechtsgebiet] = useState<Rechtsgebiet | ''>('');
  const [dringlichkeit, setDringlichkeit] = useState<Dringlichkeit | ''>('');
  const [suche, setSuche] = useState('');

  const rolle = session.me ? { role: session.me.rolle } : null;
  const eintraege = anfragen.data ?? [];
  const zaehler = zaehleEingang(eintraege, heute);
  const sichtbar = eintraege.filter(
    (e) =>
      (!status || e.status === status) &&
      (!rechtsgebiet || e.rechtsgebiet === rechtsgebiet) &&
      (!dringlichkeit || e.dringlichkeit === dringlichkeit) &&
      passtZurSuche(e, suche),
  );

  return (
    <div className="flex flex-col gap-6">
      <title>Eingang – Mandatseingang</title>
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-[1_1_400px] flex-col gap-1.5">
          <h1 className="m-0 text-[28px] leading-tight font-heading tracking-[-0.02em] sm:text-[32px]">
            Eingang
          </h1>
          <p className="m-0 text-[15px] text-muted">
            {anfragen.data
              ? `${eintraege.length} ${eintraege.length === 1 ? 'Anfrage' : 'Anfragen'} · sortiert nach Dringlichkeit, dann Eingang (neueste zuerst) · Stand: ${formatTag(heute)}`
              : `Sortiert nach Dringlichkeit, dann Eingang (neueste zuerst) · Stand: ${formatTag(heute)}`}
          </p>
        </div>
        {can(rolle, 'training:exportieren') ? (
          <ExportKnopf />
        ) : (
          <span className="py-2.5 text-[13px] text-muted">
            Export der Trainingsdaten: nur Partnerin
          </span>
        )}
      </div>

      {demo && <DemoTour eintraege={anfragen.data} />}

      <dl aria-label="Überblick" className="m-0 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Zaehler wert={zaehler.neuUngeoeffnet} label="Neu, noch nicht geöffnet" />
        <Zaehler wert={zaehler.dringlichHoch} label="Dringlichkeit hoch" warm />
        <Zaehler wert={zaehler.fristBald} label={`Frist in höchstens ${BALD_TAGE} Tagen`} />
        <Zaehler wert={zaehler.kiUnbrauchbar} label="KI-Vorschlag nicht verwendbar" />
      </dl>

      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <Filter label="Status" wert={status} optionen={STATUS_LABEL} onChange={setStatus} />
        <Filter
          label="Rechtsgebiet"
          wert={rechtsgebiet}
          optionen={RECHTSGEBIET_LABEL}
          onChange={setRechtsgebiet}
        />
        <Filter
          label="Dringlichkeit"
          wert={dringlichkeit}
          optionen={DRINGLICHKEIT_LABEL}
          onChange={setDringlichkeit}
        />
        <input
          type="search"
          aria-label="Anfragen durchsuchen"
          placeholder="Betreff oder Mandant suchen …"
          value={suche}
          onChange={(e) => setSuche(e.target.value)}
          className="min-h-11 min-w-[200px] flex-[1_1_240px] rounded-lg border border-border-strong bg-surface px-3 text-sm text-ink placeholder:text-muted sm:ml-auto sm:flex-[0_1_300px]"
        />
      </div>

      {anfragen.isError ? (
        <p role="alert" className="m-0 text-[15px] font-medium text-danger">
          Die Anfragen konnten nicht geladen werden. Bitte laden Sie die Seite neu.
        </p>
      ) : anfragen.isPending ? (
        <p role="status" className="m-0 text-sm text-muted">
          Anfragen werden geladen …
        </p>
      ) : (
        <Table label="Eingang" tableClassName="min-w-[900px]">
          <thead>
            <tr>
              <Th abstand="weit" className="w-[40%]">
                Anfrage
              </Th>
              <Th abstand="weit" className="w-[17%]">
                Rechtsgebiet (KI)
              </Th>
              <Th abstand="weit" className="w-[12%]">
                Dringlichkeit
              </Th>
              <Th abstand="weit" className="w-[17%]">
                Nächste Frist
              </Th>
              <Th abstand="weit" className="w-[14%]">
                Status
              </Th>
            </tr>
          </thead>
          <tbody>
            {sichtbar.length === 0 ? (
              <tr>
                <Td colSpan={5} abstand="weit" className="text-center text-muted">
                  {eintraege.length === 0
                    ? 'Noch keine Anfragen.'
                    : 'Keine Anfrage passt zu Suche und Filtern.'}
                </Td>
              </tr>
            ) : (
              sichtbar.map((e) => (
                <tr key={e.id} className="hover:bg-zeile-hover [&:last-child>td]:border-b-0">
                  <Td abstand="weit" mittig>
                    <div className="flex flex-col gap-[3px]">
                      <Link
                        to={`/anfrage/${e.id}`}
                        className="text-[15px] font-semibold text-ink no-underline hover:text-brand hover:underline"
                      >
                        {e.betreff}
                      </Link>
                      <span className="text-[13px] text-muted">
                        {e.unternehmen ?? e.mandant?.name ?? 'Unbekannt'} ·{' '}
                        {formatDatum(e.erstelltAm)}
                      </span>
                    </div>
                  </Td>
                  <Td abstand="weit" mittig>
                    <RechtsgebietZelle eintrag={e} />
                  </Td>
                  <Td abstand="weit" mittig>
                    {e.dringlichkeit ? (
                      <DringlichkeitBadge dringlichkeit={e.dringlichkeit} />
                    ) : (
                      <span className="text-[13px] text-muted">
                        {e.kiStatus === 'ungueltig' ? 'Manuell' : '–'}
                      </span>
                    )}
                  </Td>
                  <Td abstand="weit" mittig>
                    <FristZelle eintrag={e} heute={heute} />
                  </Td>
                  <Td abstand="weit" mittig>
                    <StatusZelle eintrag={e} />
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      )}
    </div>
  );
}
