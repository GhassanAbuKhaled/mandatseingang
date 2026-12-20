import type { ReactNode } from 'react';

/** Inline-Code: Pfade, Befehle, Funktionsnamen. */
export function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded-md bg-code px-1.5 py-0.5 font-mono text-[0.9em] text-brand">
      {children}
    </code>
  );
}
