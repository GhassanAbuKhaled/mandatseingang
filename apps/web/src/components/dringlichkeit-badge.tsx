import type { components } from '@plattform/contract';
import { DRINGLICHKEIT_LABEL } from '../lib/labels.ts';
import { Chip } from '../ui/chip.tsx';

type Dringlichkeit = components['schemas']['Dringlichkeit'];

/** Dringlichkeit als Etikett: hoch / mittel / niedrig. */
export function DringlichkeitBadge({ dringlichkeit }: { dringlichkeit: Dringlichkeit }) {
  return (
    <Chip variant={`dringlichkeit-${dringlichkeit}`} size="md" className="font-semibold">
      {DRINGLICHKEIT_LABEL[dringlichkeit]}
    </Chip>
  );
}
