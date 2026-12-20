import { Info } from 'lucide-react';
import type { ReactNode } from 'react';

export interface DemoBannerProps {
  text: ReactNode;
  aktion?: { label: string; onClick: () => void };
  /** Rückmeldung nach der Aktion, wird vorgelesen (z. B. „Demo zurückgesetzt.“). */
  meldung?: string;
}

/** Hinweisleiste unter dem Kopf, z. B. für den Demo-Modus. */
export function DemoBanner({ text, aktion, meldung = '' }: DemoBannerProps) {
  return (
    <div className="border-b border-brand-tint-border bg-brand-tint">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 text-[13px] text-brand sm:px-8">
        <Info aria-hidden="true" size={16} strokeWidth={2} className="shrink-0" />
        <p className="m-0 flex-[1_1_280px]">{text}</p>
        <span role="status" className="font-medium">
          {meldung}
        </span>
        {aktion && (
          <button
            type="button"
            onClick={aktion.onClick}
            // 44 px hohe Klickfläche, sichtbar ein kleiner Knopf wie im Entwurf.
            className="group -my-2 flex min-h-11 cursor-pointer items-center rounded-lg"
          >
            <span className="rounded-lg border border-brand-border bg-surface px-3 py-1.5 text-[13px] font-medium text-brand group-hover:border-brand">
              {aktion.label}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
