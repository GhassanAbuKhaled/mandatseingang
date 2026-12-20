import type { ComponentProps, ReactNode } from 'react';

/**
 * Echte Tabelle in einer Karte. Auf schmalen Bildschirmen scrollt sie waagerecht; der Rahmen ist
 * dafür per Tastatur erreichbar. `label` ist die Beschriftung der Tabelle (Caption, unsichtbar).
 */
export function Table({
  label,
  children,
  tableClassName = '',
}: {
  label: string;
  children: ReactNode;
  /** z. B. eine Mindestbreite, ab der die Tabelle waagerecht scrollt */
  tableClassName?: string;
}) {
  return (
    <div
      role="region"
      aria-label={`${label} (Tabelle)`}
      tabIndex={0}
      className="overflow-x-auto rounded-card border border-border bg-surface"
    >
      <table className={`w-full border-collapse text-left text-sm ${tableClassName}`}>
        <caption className="sr-only">{label}</caption>
        {children}
      </table>
    </div>
  );
}

/** Innenabstand der Zellen: `normal` 16/12 px, `weit` 20/14 px (Eingang, wie im Entwurf). */
const ABSTAND = { normal: 'px-4 py-3', weit: 'px-5 py-3.5' } as const;
type Abstand = keyof typeof ABSTAND;

export function Th({
  className = '',
  abstand = 'normal',
  ...props
}: ComponentProps<'th'> & { abstand?: Abstand }) {
  return (
    <th
      scope="col"
      className={`border-b border-border-soft bg-surface-soft text-xs font-semibold tracking-[.04em] text-muted uppercase ${ABSTAND[abstand]} ${className}`}
      {...props}
    />
  );
}

export function Td({
  className = '',
  abstand = 'normal',
  mittig = false,
  ...props
}: ComponentProps<'td'> & {
  abstand?: Abstand;
  /** senkrecht mittig statt oben */ mittig?: boolean;
}) {
  return (
    <td
      className={`border-b border-border-soft ${ABSTAND[abstand]} ${mittig ? 'align-middle' : 'align-top'} ${className}`}
      {...props}
    />
  );
}
