import { useRef, type FormEvent } from 'react';
import { formatDatum } from '../lib/format.ts';
import { useSession } from '../lib/session.ts';
import { useNotizen, useNotizLoeschen } from '../notizen/abfragen.ts';
import { useNotizEingabe } from '../notizen/eingabe.ts';
import { LoeschenKnopf } from '../notizen/loeschen-knopf.tsx';
import { besitzerRolle, darfLoeschen, RECHTE_HINWEIS } from '../notizen/regeln.ts';
import { ListenZustand } from '../notizen/zustand.tsx';
import { Button } from '../ui/button.tsx';
import { Card } from '../ui/card.tsx';
import { Code } from '../ui/code.tsx';
import { Field, Input, Textarea } from '../ui/field.tsx';
import { Table, Td, Th } from '../ui/table.tsx';

/** Das Beispiel-Feature als eigene Seite: Formular mit Titel und Inhalt, Liste als Tabelle. */
export function NotizenSeite() {
  const { me } = useSession();
  const notizen = useNotizen();
  const loeschen = useNotizLoeschen();
  const eingabe = useNotizEingabe();
  const titelRef = useRef<HTMLInputElement>(null);
  const inhaltRef = useRef<HTMLTextAreaElement>(null);
  const kannLoeschen = darfLoeschen(me);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const ergebnis = await eingabe.absenden();
    if (ergebnis === 'titel' || ergebnis === 'server') titelRef.current?.focus();
    if (ergebnis === 'inhalt') inhaltRef.current?.focus();
  }

  return (
    <div className="flex flex-col gap-6">
      <title>Notizen – Prototyp-Starter</title>
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 text-[28px] leading-tight font-heading tracking-[-0.02em] sm:text-[32px]">
          Notizen
        </h1>
        <p className="m-0 max-w-[68ch] text-[15px] leading-relaxed text-muted-2">
          Das Beispiel-Feature der Vorlage, bewusst ohne Fachbezug: Vertrag in{' '}
          <Code>openapi.yaml</Code>, API-Route mit <Code>can()</Code>, Speicher, Oberfläche und
          Tests. Kopieren Sie den Weg für Ihr eigenes Feature.
        </p>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <Card
          aria-labelledby="neue-notiz"
          className="flex min-w-0 flex-[1_1_320px] flex-col gap-4 lg:max-w-[400px]"
        >
          <h2 id="neue-notiz" className="m-0 text-lg font-heading">
            Neue Notiz
          </h2>
          <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
            <Field label="Titel" error={eingabe.titelFehler}>
              {(control) => (
                <Input
                  {...control}
                  ref={titelRef}
                  value={eingabe.titel}
                  onChange={(e) => eingabe.setTitel(e.target.value)}
                />
              )}
            </Field>
            <Field label="Inhalt (optional)" error={eingabe.inhaltFehler}>
              {(control) => (
                <Textarea
                  {...control}
                  ref={inhaltRef}
                  rows={4}
                  value={eingabe.inhalt}
                  onChange={(e) => eingabe.setInhalt(e.target.value)}
                />
              )}
            </Field>
            {eingabe.serverFehler && (
              <p role="alert" className="m-0 text-[13px] font-medium text-danger">
                {eingabe.serverFehler}
              </p>
            )}
            <Button type="submit" disabled={eingabe.speichert} className="self-start">
              Speichern
            </Button>
          </form>
        </Card>

        <section
          aria-labelledby="alle-notizen"
          className="flex min-w-0 flex-[1_1_520px] flex-col gap-3"
        >
          <h2 id="alle-notizen" className="m-0 text-lg font-heading">
            {me?.rolle === 'mandant' ? 'Ihre Notizen' : 'Alle Notizen'}
          </h2>
          <ListenZustand
            laedt={notizen.isPending}
            fehler={notizen.error?.message ?? null}
            leer={notizen.data?.length === 0}
            onErneut={() => void notizen.refetch()}
          />
          {notizen.data && notizen.data.length > 0 && (
            <Table label="Notizen">
              <thead>
                <tr>
                  <Th>Titel</Th>
                  <Th>Inhalt</Th>
                  <Th>Von</Th>
                  <Th>Erstellt</Th>
                  {kannLoeschen && (
                    <Th>
                      <span className="sr-only">Aktion</span>
                    </Th>
                  )}
                </tr>
              </thead>
              <tbody>
                {notizen.data.map((notiz) => (
                  <tr key={notiz.id}>
                    <Td className="min-w-40 font-medium break-words">{notiz.titel}</Td>
                    <Td className="min-w-48 break-words whitespace-pre-line text-muted-2">
                      {notiz.inhalt}
                    </Td>
                    <Td className="text-xs text-muted">{besitzerRolle(notiz.besitzerId, me)}</Td>
                    <Td className="font-mono text-xs whitespace-nowrap text-muted">
                      <time dateTime={notiz.erstelltAm}>{formatDatum(notiz.erstelltAm)}</time>
                    </Td>
                    {kannLoeschen && (
                      <Td className="w-14 py-2 text-right">
                        <LoeschenKnopf
                          titel={notiz.titel}
                          disabled={loeschen.isPending}
                          onClick={() => loeschen.mutate(notiz.id)}
                        />
                      </Td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {loeschen.error && (
            <p role="alert" className="m-0 text-[13px] font-medium text-danger">
              {loeschen.error.message}
            </p>
          )}
          <p className="m-0 text-[13px] text-muted">{RECHTE_HINWEIS}</p>
        </section>
      </div>
    </div>
  );
}
