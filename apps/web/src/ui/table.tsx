import type { ComponentProps, ReactNode } from 'react';

/**
 * Echte Tabelle in einer Karte. Auf schmalen Bildschirmen scrollt sie waagerecht; der Rahmen ist
 * dafür per Tastatur erreichbar. `label` ist die Beschriftung der Tabelle (Caption, unsichtbar).
 */
export function Table({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="region"
      aria-label={`${label} (Tabelle)`}
      tabIndex={0}
      className="overflow-x-auto rounded-card border border-border bg-surface"
    >
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{label}</caption>
        {children}
      </table>
    </div>
  );
}

export function Th({ className = '', ...props }: ComponentProps<'th'>) {
  return (
    <th
      scope="col"
      className={`border-b border-border-soft bg-surface-soft px-4 py-3 text-xs font-semibold tracking-[.04em] text-muted uppercase ${className}`}
      {...props}
    />
  );
}

export function Td({ className = '', ...props }: ComponentProps<'td'>) {
  return (
    <td className={`border-b border-border-soft px-4 py-3 align-top ${className}`} {...props} />
  );
}
