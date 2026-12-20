import { useId, useRef, type FormEvent } from 'react';
import { useSession } from '../lib/session.ts';
import { Button } from '../ui/button.tsx';
import { Card } from '../ui/card.tsx';
import { Chip } from '../ui/chip.tsx';
import { Input } from '../ui/field.tsx';
import { useNotizen, useNotizLoeschen } from './abfragen.ts';
import { useNotizEingabe } from './eingabe.ts';
import { LoeschenKnopf } from './loeschen-knopf.tsx';
import { besitzerRolle, darfLoeschen, RECHTE_HINWEIS } from './regeln.ts';
import { ListenZustand } from './zustand.tsx';

const FEATURE_WEG = [
  'openapi.yaml',
  'Typen',
  'API-Route',
  'can()',
  'Speicher',
  'Oberfläche',
  'Tests',
];

/** Das Beispiel-Feature kompakt auf der Startseite: eine Zeile Eingabe, Liste, Rechte, Weg. */
export function NotizenBeispiel() {
  const { me } = useSession();
  const notizen = useNotizen();
  const loeschen = useNotizLoeschen();
  const eingabe = useNotizEingabe();
  const titelRef = useRef<HTMLInputElement>(null);
  const fehlerId = useId();
  const fehler = eingabe.titelFehler ?? eingabe.serverFehler;
  const kannLoeschen = darfLoeschen(me);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const ergebnis = await eingabe.absenden();
    if (ergebnis === 'titel' || ergebnis === 'server') titelRef.current?.focus();
  }

  return (
    <Card
      id="notizen"
      aria-labelledby="beispiel-titel"
      className="flex min-w-0 flex-[1_1_520px] flex-col gap-4"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="beispiel-titel" className="m-0 text-xl font-heading">
          Beispiel-Feature: Notizen
        </h2>
        <Chip variant="neutral">bewusst ohne Fachbezug</Chip>
      </div>

      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-1.5">
        <div className="flex gap-2.5">
          <Input
            ref={titelRef}
            aria-label="Neue Notiz"
            placeholder="Neue Notiz …"
            value={eingabe.titel}
            onChange={(e) => eingabe.setTitel(e.target.value)}
            aria-invalid={eingabe.titelFehler ? true : undefined}
            aria-describedby={fehler ? fehlerId : undefined}
          />
          <Button type="submit" disabled={eingabe.speichert}>
            Speichern
          </Button>
        </div>
        {fehler && (
          <p id={fehlerId} className="m-0 text-[13px] font-medium text-danger">
            {fehler}
          </p>
        )}
      </form>

      <ListenZustand
        laedt={notizen.isPending}
        fehler={notizen.error?.message ?? null}
        leer={notizen.data?.length === 0}
        onErneut={() => void notizen.refetch()}
      />
      {notizen.data && notizen.data.length > 0 && (
        <ul aria-label="Notizen" className="m-0 flex list-none flex-col gap-2 p-0">
          {notizen.data.map((notiz) => {
            const rolle = besitzerRolle(notiz.besitzerId, me);
            return (
              <li
                key={notiz.id}
                className="flex items-center gap-3 rounded-control border border-border-soft px-3.5 py-3"
              >
                <span className="min-w-0 flex-1 text-sm break-words">{notiz.titel}</span>
                {rolle && <span className="text-xs text-muted">{rolle}</span>}
                {kannLoeschen && (
                  <LoeschenKnopf
                    titel={notiz.titel}
                    disabled={loeschen.isPending}
                    onClick={() => loeschen.mutate(notiz.id)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {loeschen.error && (
        <p role="alert" className="m-0 text-[13px] font-medium text-danger">
          {loeschen.error.message}
        </p>
      )}

      <p className="m-0 text-[13px] text-muted">{RECHTE_HINWEIS}</p>

      <div className="flex flex-col gap-2">
        <strong id="weg-titel" className="text-sm font-semibold">
          Der Weg eines Features
        </strong>
        <ol
          aria-labelledby="weg-titel"
          className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0 font-mono text-xs"
        >
          {FEATURE_WEG.map((schritt, i) => (
            <li key={schritt} className="flex items-center gap-1.5">
              <span className="rounded-lg bg-brand-tint px-[9px] py-[5px] text-brand">
                {schritt}
              </span>
              {i < FEATURE_WEG.length - 1 && (
                <span aria-hidden="true" className="text-terminal-dim">
                  →
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}
