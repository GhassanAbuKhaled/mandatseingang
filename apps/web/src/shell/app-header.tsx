import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

export interface NavEintrag {
  to: string;
  label: string;
  /** Externer Link (z. B. GitHub): normales `<a>` statt Router-Link. */
  extern?: boolean;
  /** Auch aktiv auf diesen Pfaden (Präfix), z. B. `/anfrage/` für „Eingang“. */
  aktivAuf?: readonly string[];
}

export interface AppHeaderProps {
  produkt: string;
  untertitel: string;
  logo: ReactNode;
  nav: readonly NavEintrag[];
  /** Rechte Seite, z. B. Rollenwechsel oder Anmeldehinweis. */
  rechts?: ReactNode;
}

// Die Fläche des Links ist 44 px hoch (Touch-Ziel), die sichtbare Pille bleibt so groß wie im Entwurf.
const LINK = 'group flex min-h-11 items-center rounded-lg no-underline';
const PILLE =
  'rounded-lg px-3 py-2 text-sm text-muted-2 group-hover:bg-surface-soft group-hover:text-ink';
const PILLE_AKTIV = 'rounded-lg bg-brand-tint px-3 py-2 text-sm font-semibold text-brand';

/** Aktiv auf genau seinem Pfad oder auf einem der Präfixe aus `aktivAuf`. */
const istAktiv = (eintrag: NavEintrag, pathname: string) =>
  pathname === eintrag.to || (eintrag.aktivAuf?.some((p) => pathname.startsWith(p)) ?? false);

export function AppHeader({ produkt, untertitel, logo, nav, rechts }: AppHeaderProps) {
  const { pathname } = useLocation();
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-7 gap-y-2 px-4 py-2.5 sm:px-8">
        <div className="flex items-center gap-3">
          {logo}
          <div className="flex flex-col gap-px">
            <span className="text-base font-heading tracking-[-0.01em]">{produkt}</span>
            <span className="text-xs text-muted">{untertitel}</span>
          </div>
        </div>
        <nav aria-label="Hauptnavigation">
          <ul className="m-0 flex list-none flex-wrap gap-0.5 p-0">
            {nav.map((eintrag) => (
              <li key={eintrag.to}>
                {eintrag.extern ? (
                  <a href={eintrag.to} className={LINK}>
                    <span className={PILLE}>{eintrag.label}</span>
                  </a>
                ) : (
                  <Link
                    to={eintrag.to}
                    className={LINK}
                    aria-current={istAktiv(eintrag, pathname) ? 'page' : undefined}
                  >
                    <span className={istAktiv(eintrag, pathname) ? PILLE_AKTIV : PILLE}>
                      {eintrag.label}
                    </span>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
        {rechts && <div className="ml-auto flex flex-wrap items-center gap-3.5">{rechts}</div>}
      </div>
    </header>
  );
}
