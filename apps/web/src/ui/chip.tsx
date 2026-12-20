import type { ReactNode } from 'react';

export type ChipVariant =
  | 'dringlichkeit-hoch'
  | 'dringlichkeit-mittel'
  | 'dringlichkeit-niedrig'
  | 'status-neu'
  | 'status-in-pruefung'
  | 'status-angenommen'
  | 'status-weitergeleitet'
  | 'rechtsgebiet'
  | 'danger'
  | 'ki'
  | 'neutral';

const VARIANTEN: Record<ChipVariant, string> = {
  'dringlichkeit-hoch': 'bg-dringlichkeit-hoch-bg text-dringlichkeit-hoch',
  'dringlichkeit-mittel': 'bg-dringlichkeit-mittel-bg text-dringlichkeit-mittel',
  'dringlichkeit-niedrig': 'bg-dringlichkeit-niedrig-bg text-dringlichkeit-niedrig',
  'status-neu': 'bg-status-neu-bg text-status-neu',
  'status-in-pruefung': 'bg-status-in-pruefung-bg text-status-in-pruefung',
  'status-angenommen': 'bg-status-angenommen-bg text-status-angenommen',
  'status-weitergeleitet': 'bg-status-weitergeleitet-bg text-status-weitergeleitet',
  rechtsgebiet: 'bg-rechtsgebiet-bg text-rechtsgebiet',
  danger: 'border border-danger-border bg-surface text-danger',
  ki: 'bg-ki-bg text-ki',
  neutral: 'bg-surface-muted text-muted-2',
};

/** Rundes Etikett, Farben nach DESIGN.md. */
export function Chip({ variant, children }: { variant: ChipVariant; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-[3px] text-xs whitespace-nowrap ${VARIANTEN[variant]}`}
    >
      {children}
    </span>
  );
}
