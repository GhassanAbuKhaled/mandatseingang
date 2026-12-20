import type { ReactNode } from 'react';

/** Fußzeile: `links` und `rechts` sind die beiden Seiten (auf dem Handy untereinander). */
export function Footer({ links, rechts }: { links: ReactNode; rechts?: ReactNode }) {
  return (
    <footer className="mx-auto w-full max-w-[1280px] px-4 pb-10 sm:px-8">
      <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4 text-[13px] text-muted">
        <div>{links}</div>
        {rechts && <div>{rechts}</div>}
      </div>
    </footer>
  );
}
