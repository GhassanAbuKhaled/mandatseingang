import { can } from '@plattform/auth';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router';
import { commit, repoUrl, version } from './env.ts';
import { formatTag } from './lib/format.ts';
import { useHeute } from './lib/heute.ts';
import { ROLLEN_LABEL } from './lib/labels.ts';
import { kurzerCommit, repoLinks } from './lib/repo-links.ts';
import { useDemo, useSession } from './lib/session.ts';
import { MandatseingangLogo } from './logo.tsx';
import { AnmeldenSeite } from './pages/anmelden.tsx';
import { AngemeldetHinweis } from './shell/angemeldet-hinweis.tsx';
import { AppHeader, type NavEintrag } from './shell/app-header.tsx';
import { DemoBanner } from './shell/demo-banner.tsx';
import { Footer } from './shell/footer.tsx';
import { RollenWechsel } from './shell/rollen-wechsel.tsx';

/** Navigation der Kanzlei (Bildschirm 1) und der Mandant:innen (Bildschirm 3). */
const NAV_KANZLEI: NavEintrag[] = [
  { to: '/', label: 'Eingang', aktivAuf: ['/anfrage/'] },
  { to: '/wissen', label: 'Wissensbasis' },
  { to: '/messung', label: 'Messung der Suche' },
  { to: '/ueber', label: 'Über diese Demo' },
];
const NAV_MANDANT: NavEintrag[] = [{ to: '/mandant', label: 'Meine Anfragen' }];

/** Rahmen jeder Seite: Kopf, Demo-Hinweis, Inhalt (oder Anmeldung), Fußzeile. */
export function Layout() {
  const session = useSession();
  const demo = useDemo();
  const queryClient = useQueryClient();
  const [meldung, setMeldung] = useState('');
  const links = repoLinks(repoUrl);
  const heute = useHeute();
  const kanzlei = can(session.me ? { role: session.me.rolle } : null, 'anfrage:lesen:alle');
  const mandant = session.me?.rolle === 'mandant';

  // Abgemeldet, egal wie (Knopf, 401 der API, anderer Tab): keine Daten der vorigen Person im
  // Abfrage-Speicher lassen.
  const angemeldet = session.me !== null;
  const warAngemeldet = useRef(angemeldet);
  useEffect(() => {
    if (warAngemeldet.current && !angemeldet) queryClient.clear();
    warAngemeldet.current = angemeldet;
  }, [angemeldet, queryClient]);

  const nav = kanzlei ? NAV_KANZLEI : mandant ? NAV_MANDANT : [];

  const rechts = demo ? (
    <RollenWechsel
      optionen={demo.users.map((u) => ({ id: u.id, label: ROLLEN_LABEL[u.role] }))}
      aktiv={session.me?.id ?? null}
      onWechsel={(id) => {
        session.switchTo?.(id);
        setMeldung('');
      }}
      name={session.me?.name}
      avatar={mandant ? 'signal' : 'marke'}
    />
  ) : session.me ? (
    <AngemeldetHinweis
      email={session.me.email}
      aktion={
        <button
          type="button"
          onClick={() => session.signOut()}
          className="inline-flex min-h-11 cursor-pointer items-center px-1 text-[13px] font-medium text-brand underline underline-offset-2 hover:text-ink"
        >
          Abmelden
        </button>
      }
    />
  ) : null;

  async function demoZuruecksetzen() {
    await demo?.reset();
    await queryClient.invalidateQueries();
    setMeldung('Demo zurückgesetzt.');
  }

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <a
        href="#inhalt"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('inhalt')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:rounded-control focus:bg-surface focus:px-4 focus:py-3"
      >
        Zum Inhalt springen
      </a>
      <AppHeader
        produkt="Mandatseingang"
        untertitel={mandant ? 'Musterkanzlei · Mandantenportal' : 'Musterkanzlei · Prototyp'}
        logo={<MandatseingangLogo />}
        nav={nav}
        rechts={rechts}
      />
      {demo && (
        <DemoBanner
          text={
            mandant ? (
              <>
                <strong>Demo-Modus</strong> – alle Daten bleiben in Ihrem Browser. Bitte keine
                echten Daten eingeben.
              </>
            ) : (
              // Nur, was jetzt stimmt: Die Demo sucht per Stichwort (BM25) im Browser.
              <>
                <strong>Demo-Modus</strong> – alle Daten bleiben in Ihrem Browser. Stand:{' '}
                {formatTag(heute)} · Suche: Stichwortsuche (BM25) im Browser.
              </>
            )
          }
          aktion={
            mandant
              ? undefined
              : { label: 'Demo zurücksetzen', onClick: () => void demoZuruecksetzen() }
          }
          meldung={meldung}
        />
      )}
      <main
        id="inhalt"
        tabIndex={-1}
        className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-6 pb-12 focus:outline-none sm:px-8 sm:pt-8"
      >
        {session.status === 'laden' ? (
          <p className="text-sm text-muted">Anmeldung wird geprüft …</p>
        ) : session.me ? (
          <Outlet />
        ) : (
          <AnmeldenSeite />
        )}
      </main>
      <Footer
        links="Alle Personen, Firmen und Fälle sind fiktiv · keine Rechtsberatung"
        rechts={
          <span className="font-mono text-xs">
            Version {version}
            {commit && (
              <>
                {' · Commit '}
                {links ? (
                  <a href={links.commit(commit)}>{kurzerCommit(commit)}</a>
                ) : (
                  kurzerCommit(commit)
                )}
              </>
            )}
          </span>
        }
      />
    </div>
  );
}
