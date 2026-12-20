import { can, type Action } from '@plattform/auth';
import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useSession } from '../lib/session.ts';

/**
 * Zeigt `children` nur, wenn die angemeldete Person `recht` hat (`can()` wie im Server), sonst
 * weiter zu `sonst`. Der Server prüft dieselben Rechte noch einmal; das hier ist nur der Weg.
 */
export function NurMit({
  recht,
  sonst,
  children,
}: {
  recht: Action;
  sonst: string;
  children: ReactNode;
}) {
  const { me } = useSession();
  if (!can(me ? { role: me.rolle } : null, recht)) return <Navigate to={sonst} replace />;
  return children;
}

/** Seiten der Kanzlei (Eingang, Detail, Wissensbasis, Messung); Mandant:innen → ihr Portal. */
export const NurKanzlei = ({ children }: { children: ReactNode }) => (
  <NurMit recht="anfrage:lesen:alle" sonst="/mandant">
    {children}
  </NurMit>
);

/** Portal der Mandant:innen (Anfrage stellen); die Kanzlei → Eingang. */
export const NurMandant = ({ children }: { children: ReactNode }) => (
  <NurMit recht="anfrage:erstellen" sonst="/">
    {children}
  </NurMit>
);
