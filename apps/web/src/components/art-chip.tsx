import type { components } from '@plattform/contract';
import { ART_LABEL } from '../lib/labels.ts';
import { Chip, type ChipVariant } from '../ui/chip.tsx';

type Art = components['schemas']['Treffer']['art'];

const VARIANTE: Readonly<Record<Art, ChipVariant>> = {
  gesetz: 'status-in-pruefung',
  leitfaden: 'status-weitergeleitet',
  musterfall: 'dringlichkeit-mittel',
};

/** Art einer Quelle: Gesetz, Leitfaden (fiktiv), Musterfall (fiktiv). */
export function ArtChip({ art }: { art: string }) {
  const bekannt = art in VARIANTE ? (art as Art) : null;
  return (
    <Chip variant={bekannt ? VARIANTE[bekannt] : 'neutral'}>
      {bekannt ? ART_LABEL[bekannt] : art}
    </Chip>
  );
}
