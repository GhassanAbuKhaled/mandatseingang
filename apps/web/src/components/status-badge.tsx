import type { components } from '@plattform/contract';
import { STATUS_LABEL } from '../lib/labels.ts';
import { Chip, type ChipVariant } from '../ui/chip.tsx';

type Status = components['schemas']['Status'];

const VARIANTE: Readonly<Record<Status, ChipVariant>> = {
  neu: 'status-neu',
  in_pruefung: 'status-in-pruefung',
  angenommen: 'status-angenommen',
  abgelehnt: 'status-abgelehnt',
  weitergeleitet: 'status-weitergeleitet',
};

/** Status einer Anfrage als Etikett (Farben nach DESIGN.md). */
export function StatusBadge({ status, size = 'md' }: { status: Status; size?: 'sm' | 'md' }) {
  return (
    <Chip variant={VARIANTE[status]} size={size} className="font-medium">
      {STATUS_LABEL[status]}
    </Chip>
  );
}
