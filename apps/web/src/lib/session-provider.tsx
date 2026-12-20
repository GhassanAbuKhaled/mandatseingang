import type { ReactNode } from 'react';
import { SessionContext, type SessionStore } from './session.ts';

/** Stellt die Sitzung (Demo oder Supabase) für `useSession`, `useApi` und `useDemo` bereit. */
export function SessionProvider({ store, children }: { store: SessionStore; children: ReactNode }) {
  return <SessionContext value={store}>{children}</SessionContext>;
}
