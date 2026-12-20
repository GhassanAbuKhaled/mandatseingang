import { can } from '@plattform/auth';
import { useId, type ReactNode } from 'react';
import { Link } from 'react-router';
import { formatZahl } from '../lib/format.ts';
import { LINKS } from '../lib/links.ts';
import { METHODE_LABEL } from '../lib/labels.ts';
import { folgenSatz, MESSUNG, offeneVerfahren } from '../lib/messung.ts';
import { useSession } from '../lib/session.ts';
import { MandatseingangLogo } from '../logo.tsx';
import { Code } from '../ui/code.tsx';
import { Table, Td, Th } from '../ui/table.tsx';

const KLEIN = 'text-xs font-semibold tracking-[.04em] uppercase';
const NEU_TAB = <span className="sr-only"> (öffnet in neuem Tab)</span>;

/** Externer Link (neuer Tab); `className` setzt Größe und Lage, Standard 14 px. */
function Extern({
  href,
  children,
  className = 'text-sm',
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={`font-semibold ${className}`}>
      {children} ↗{NEU_TAB}
    </a>
  );
}

function VorlageSymbol() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 34 34"
      aria-hidden="true"
      className="shrink-0 text-brand"
    >
      <rect
        x="1"
        y="1"
        width="32"
        height="32"
        rx="9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      <path d="M17 11v12M11 17h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function Beleg({
  titel,
  text,
  rot,
  children,
}: {
  titel: string;
  text: ReactNode;
  rot?: boolean;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-2 rounded-[14px] border border-border bg-surface p-[18px]">
      <h3 className="m-0 flex items-center gap-2 text-base font-semibold">
        {rot && <span aria-hidden="true" className="size-2.5 rounded-full bg-ci-rot" />}
        {titel}
      </h3>
      <p className="m-0 text-sm leading-normal text-muted-2">{text}</p>
      <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1">{children}</div>
    </li>
  );
}

/** Über diese Demo (Bildschirm 5): Vorlage → Prototyp, was wo läuft, Belege zum Nachprüfen. */
export function UeberSeite() {
  const { me } = useSession();
  const woId = useId();
  const fehlerId = useId();
  const belegeId = useId();
  const kanzlei = can(me ? { role: me.rolle } : null, 'anfrage:lesen:alle');
  const offen = offeneVerfahren();
  const folgen = folgenSatz(offen);
  // Wie auf /messung: nur gemessene Verfahren, „… folgt“ aus dem, was noch fehlt.
  const messwerte = MESSUNG.ergebnisse.map(
    (e) =>
      `Hit@${MESSUNG.k} ${formatZahl(e.hitAt3)} und MRR ${formatZahl(e.mrr)} für die ${METHODE_LABEL[e.methode] ?? e.methode}`,
  );

  const zeilen: [string, ReactNode, ReactNode][] = [
    [
      'Speicher',
      'Im Browser (localStorage), „Demo zurücksetzen“ möglich',
      'Postgres über Supabase, RLS auf jeder Tabelle',
    ],
    ['Login', 'Rollenwechsel ohne Passwort', 'Supabase Auth mit drei Testkonten'],
    [
      'Rechte',
      <>
        Dieselbe Prüfung <Code>can()</Code> wie im Server
      </>,
      <>
        <Code>can()</Code> im Server plus RLS in der Datenbank
      </>,
    ],
    [
      'KI',
      // Stimmt, solange es die Aufnahmen gibt (ein Test prüft das an aufnahmen.json); laden muss
      // sie diese Seite nicht, das tut nur die Demo.
      'Aufgezeichnete Claude-Antworten für die Beispiele, für freien Text ein regelbasierter Testmodus',
      'Claude oder ein eigenes Modell in der EU, umschaltbar',
    ],
    [
      'Suche',
      'Stichwortsuche (BM25) im Browser',
      offen.includes('hybrid')
        ? 'Stichwortsuche (BM25) im Server; hybrid mit pgvector folgt'
        : 'Hybrid: Volltextsuche plus pgvector',
    ],
    ['API', 'Dieselbe Hono-App, direkt im Browser ausgeführt', 'Hono-Server mit Node'],
  ];

  return (
    <div className="flex flex-col gap-7">
      <title>Über diese Demo – Mandatseingang</title>
      <div className="flex flex-col gap-1.5">
        <h1 className="m-0 text-[28px] leading-tight font-heading tracking-[-0.02em] sm:text-[32px]">
          Über diese Demo
        </h1>
        <p className="m-0 text-base text-muted">
          Ein Prototyp, gebaut aus einer Vorlage. So hängt alles zusammen.
        </p>
      </div>

      <section aria-label="Vorlage und Prototyp" className="flex flex-wrap items-stretch gap-4">
        <div className="flex flex-[1_1_400px] flex-col gap-3 rounded-card border border-border bg-surface p-[22px]">
          <div className="flex items-center gap-2.5">
            <VorlageSymbol />
            <div className="flex flex-col">
              <span className={`${KLEIN} text-muted`}>Vorlage</span>
              <h2 className="m-0 font-mono text-base font-semibold">prototyp-starter</h2>
            </div>
          </div>
          <ul className="m-0 flex list-disc flex-col gap-1.5 pl-[18px] text-sm leading-normal text-muted-2">
            <li>
              Login und Rollen mit <Code>can()</Code> und RLS
            </li>
            <li>Datenvertrag (OpenAPI) mit automatischer Prüfung</li>
            <li>KI-Schicht und Suche, Anbieter austauschbar</li>
            <li>CI, Geheimnis-Scan, Freigaben und Releases</li>
            <li>Regeln für KI-Werkzeuge in AGENTS.md</li>
          </ul>
          <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1">
            <Extern href={LINKS.vorlageStartseite}>Startseite der Vorlage ansehen</Extern>
            <Extern href={LINKS.vorlageRepo}>Code auf GitHub</Extern>
          </div>
        </div>

        <div className="flex flex-[0_1_150px] flex-col items-center justify-center gap-2 p-2 max-sm:basis-full">
          <svg
            width="72"
            height="24"
            viewBox="0 0 72 24"
            aria-hidden="true"
            className="text-brand max-sm:rotate-90"
          >
            <path
              d="M2 12h64M56 4l10 8-10 8"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="text-center text-[13px] font-semibold text-brand">
            Aus der Vorlage geklont
          </span>
          <span className="text-center text-xs leading-snug text-muted">
            Updates per <Code>git merge</Code> aus <Code>vorlage/main</Code>
          </span>
        </div>

        <div className="flex flex-[1_1_400px] flex-col gap-3 rounded-card bg-brand p-[22px] text-white">
          <div className="flex items-center gap-2.5">
            <MandatseingangLogo groesse={28} hell />
            <div className="flex flex-col">
              <span className={`${KLEIN} text-hero-chip`}>Prototyp</span>
              <h2 className="m-0 font-mono text-base font-semibold">mandatseingang</h2>
            </div>
          </div>
          <p className="m-0 text-sm font-semibold">Nur der Fachteil kommt dazu:</p>
          <ul className="m-0 flex list-disc flex-col gap-1.5 pl-[18px] text-sm leading-normal text-hero-text">
            <li>Anfragen und KI-Triage mit Zitaten und Quellen</li>
            <li>Wissensbasis: Gesetzesauszüge, Leitfäden und Musterfälle (fiktiv)</li>
            <li>Entscheidungen und Trainingsdaten-Export (JSONL)</li>
            <li>Messung der Suche mit {MESSUNG.faelle} Testanfragen</li>
          </ul>
          <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 [&_a]:text-white [&_a:focus-visible]:outline-white">
            {kanzlei ? (
              <Link to="/" className="text-sm font-semibold">
                Zum Eingang →
              </Link>
            ) : (
              <Link to="/mandant" className="text-sm font-semibold">
                Zum Mandantenportal →
              </Link>
            )}
            <Extern href={LINKS.repo}>Code auf GitHub</Extern>
          </div>
        </div>
      </section>

      <section aria-labelledby={woId} className="flex flex-col gap-3">
        <h2 id={woId} className="m-0 text-xl font-heading">
          Was läuft wo?
        </h2>
        <Table
          label="Was läuft wo? Diese Demo im Browser und das volle Setup"
          tableClassName="min-w-[760px]"
        >
          <thead>
            <tr>
              <Th abstand="weit" className="w-[18%]">
                Baustein
              </Th>
              <Th abstand="weit" className="w-[41%]">
                Diese Demo (im Browser)
              </Th>
              <Th abstand="weit" className="w-[41%]">
                Volles Setup
              </Th>
            </tr>
          </thead>
          <tbody>
            {zeilen.map(([baustein, demo, voll]) => (
              <tr key={baustein} className="[&:last-child>*]:border-b-0">
                <th
                  scope="row"
                  className="border-b border-border-soft px-5 py-3.5 text-left align-top text-sm font-semibold"
                >
                  {baustein}
                </th>
                <Td abstand="weit">{demo}</Td>
                <Td abstand="weit">{voll}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <p className="m-0 max-w-[75ch] text-sm leading-normal text-muted-2">
          Die Antworten zu den Beispielanfragen wurden einmal am 20.12.2026 mit Claude aufgezeichnet
          und werden in der Demo abgespielt. Die Zeiten im Verlauf gehören zur fiktiven
          Vorgeschichte.
        </p>
      </section>

      <section aria-labelledby={fehlerId} className="flex flex-col gap-3">
        <h2 id={fehlerId} className="m-0 text-xl font-heading">
          Wenn der KI-Vorschlag nicht taugt
        </h2>
        <div className="flex flex-col gap-2 rounded-card border border-border bg-surface p-[22px]">
          <p className="m-0 max-w-[75ch] text-[15px] leading-relaxed text-ink-2">
            Jede KI-Antwort wird geprüft: Antwortformat, wörtliche Zitate im Anfragetext und Quellen
            nur aus der Suche. Fällt sie durch, bekommt die KI einen zweiten Versuch mit der
            Fehlerliste. Fällt auch der durch, zeigt die Anfrage „KI-Vorschlag nicht verwendbar“ mit
            den Fehlern, und eine Person ordnet sie selbst ein.
          </p>
          <Extern href={LINKS.triageTests} className="self-start text-sm">
            Die Tests auf GitHub
          </Extern>
        </div>
      </section>

      <section aria-labelledby={belegeId} className="flex flex-col gap-3">
        <h2 id={belegeId} className="m-0 text-xl font-heading">
          Zum Nachprüfen
        </h2>
        <ul className="m-0 grid list-none gap-3.5 p-0 md:grid-cols-3">
          <Beleg
            titel="Vertragsprüfung"
            rot
            text="Ein Pull Request benennt ein Feld um. Die CI stoppt ihn mit einer klaren Meldung."
          >
            {LINKS.vertragsPr ? (
              <Extern href={LINKS.vertragsPr}>Pull Request ansehen</Extern>
            ) : (
              <span className="text-[13px] text-muted">
                Der Link folgt, sobald der Pull Request veröffentlicht ist.
              </span>
            )}
          </Beleg>
          <Beleg
            titel="Messung der Suche"
            text={
              messwerte.length > 0
                ? `${messwerte.join('; ')} auf ${MESSUNG.faelle} Testanfragen.${folgen ? ` ${folgen}.` : ''}`
                : 'Noch keine Messung.'
            }
          >
            <Extern href={LINKS.messungDoku}>Ergebnis ansehen</Extern>
            {kanzlei && (
              <Link to="/messung" className="text-sm font-semibold">
                Details →
              </Link>
            )}
          </Beleg>
          <Beleg
            titel="Erfahrung mit LoRA"
            text="CV Job Matcher: ein kleines offenes Modell, mit LoRA für eine Aufgabe trainiert. Warum hier Prompting und Suche reichen, steht in ADR 0003."
          >
            <Extern href={LINKS.cvMatcher}>Projekt ansehen</Extern>
            <Extern href={LINKS.adr0003}>ADR 0003</Extern>
          </Beleg>
        </ul>
      </section>

      <p className="m-0 text-[13px] text-muted">
        Mit KI-Unterstützung gebaut; jede Änderung mit Tests und unabhängigem Review geprüft – die
        Befunde stehen im{' '}
        <Extern href={LINKS.reviewProtokoll} className="text-[13px]">
          Review-Protokoll
        </Extern>
      </p>
    </div>
  );
}
