import type { Role } from '@plattform/auth';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router';
import { commit, repoUrl, version } from './env.ts';
import { kurzerCommit, repoLinks } from './lib/repo-links.ts';
import { useDemo, useSession } from './lib/session.ts';
import { StarterLogo } from './logo.tsx';
import { AnmeldenSeite } from './pages/anmelden.tsx';
import { AngemeldetHinweis } from './shell/angemeldet-hinweis.tsx';
import { AppHeader, type NavEintrag } from './shell/app-header.tsx';
import { DemoBanner } from './shell/demo-banner.tsx';
import { Footer } from './shell/footer.tsx';
import { RollenWechsel } from './shell/rollen-wechsel.tsx';

const ROLLEN_LABEL = {
  mandant: 'Mandant',
  sachbearbeitung: 'Sachbearbeitung',
  partner: 'Partner',
} as const satisfies Record<Role, string>;

/** Rahmen jeder Seite: Kopf, Demo-Hinweis, Inhalt (oder Anmeldung), Fußzeile. */
export function Layout() {
  const session = useSession();
  const demo = useDemo();
  const queryClient = useQueryClient();
  const [meldung, setMeldung] = useState('');
  const links = repoLinks(repoUrl);

  // Abgemeldet, egal wie (Knopf, 401 der API, anderer Tab): keine Daten der vorigen Person im
  // Abfrage-Speicher lassen.
  const angemeldet = session.me !== null;
  const warAngemeldet = useRef(angemeldet);
  useEffect(() => {
    if (warAngemeldet.current && !angemeldet) queryClient.clear();
    warAngemeldet.current = angemeldet;
  }, [angemeldet, queryClient]);

  const nav: NavEintrag[] = [
    { to: '/', label: 'Start' },
    { to: '/notizen', label: 'Notizen (Beispiel)' },
    ...(links ? [{ to: links.dokumentation, label: 'Dokumentation', extern: true }] : []),
  ];

  const rechts = demo ? (
    <RollenWechsel
      optionen={demo.users.map((u) => ({ id: u.id, label: ROLLEN_LABEL[u.role] }))}
      aktiv={session.me?.id ?? null}
      onWechsel={(id) => {
        session.switchTo?.(id);
        setMeldung('');
      }}
      name={session.me?.name}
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

  function demoZuruecksetzen() {
    demo?.reset();
    void queryClient.invalidateQueries();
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
        produkt="Prototyp-Starter"
        untertitel="Vorlage für neue Produktideen"
        logo={<StarterLogo />}
        nav={nav}
        rechts={rechts}
      />
      {demo && (
        <DemoBanner
          text={
            <>
              <strong>Demo-Modus</strong> – alle Daten bleiben in Ihrem Browser.
            </>
          }
          aktion={{ label: 'Demo zurücksetzen', onClick: demoZuruecksetzen }}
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
        links={
          <>
            Mit KI-Unterstützung gebaut, jede Änderung geprüft: siehe{' '}
            {links ? (
              <a href={links.reviewProtokoll}>docs/review-protokoll.md</a>
            ) : (
              'docs/review-protokoll.md'
            )}
          </>
        }
        rechts={
          <>
            Version {version}
            {commit && (
              <>
                {' · Commit '}
                {links ? (
                  <a href={links.commit(commit)} className="font-mono">
                    {kurzerCommit(commit)}
                  </a>
                ) : (
                  <span className="font-mono">{kurzerCommit(commit)}</span>
                )}
              </>
            )}
          </>
        }
      />
    </div>
  );
}
