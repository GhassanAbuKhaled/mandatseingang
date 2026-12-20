import type { Triage } from '../lib/anfragen.ts';
import { herkunftLabel } from '../lib/labels.ts';
import { Chip } from '../ui/chip.tsx';

/** Woher der KI-Vorschlag stammt: Aufzeichnung, Testmodus oder Live-KI. */
export function HerkunftHinweis({ triage }: { triage: Triage }) {
  return (
    <Chip variant="neutral" className="font-medium">
      {herkunftLabel(triage)}
    </Chip>
  );
}
