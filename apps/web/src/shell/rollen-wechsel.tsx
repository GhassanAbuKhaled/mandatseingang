import { RadioGroup } from 'radix-ui';

export interface RollenOption {
  /** Benutzer-ID, die beim Wechsel gemeldet wird */
  id: string;
  label: string;
}

export interface RollenWechselProps {
  optionen: readonly RollenOption[];
  aktiv: string | null;
  onWechsel: (id: string) => void;
  /** Name der aktuellen Person (mit Initialen-Avatar) */
  name?: string | null;
  /** Farbe des Avatars: Marke (Kanzlei) oder Signal (Mandantin), wie im Entwurf */
  avatar?: 'marke' | 'signal';
}

function initialen(name: string): string {
  return name
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((teil) => teil[0]!.toUpperCase())
    .join('');
}

/** Segment-Schalter für die Rolle im Demo-Modus (Pfeiltasten wechseln), dazu Avatar und Name. */
export function RollenWechsel({
  optionen,
  aktiv,
  onWechsel,
  name,
  avatar = 'marke',
}: RollenWechselProps) {
  return (
    <div className="flex flex-wrap items-center gap-3.5">
      <RadioGroup.Root
        value={aktiv ?? ''}
        onValueChange={onWechsel}
        orientation="horizontal"
        aria-label="Rolle wechseln"
        className="flex items-center gap-0.5 rounded-control bg-surface-muted p-[3px]"
      >
        {optionen.map((option) => (
          <RadioGroup.Item
            key={option.id}
            value={option.id}
            // 44 px hohe Klickfläche, die sichtbare Pille bleibt so klein wie im Entwurf.
            className="group -my-1.5 flex min-h-11 cursor-pointer items-center rounded-lg"
          >
            <span className="rounded-lg px-3 py-[7px] text-[13px] text-muted-2 group-hover:text-ink group-data-[state=checked]:bg-surface group-data-[state=checked]:font-semibold group-data-[state=checked]:text-ink group-data-[state=checked]:shadow-[0_1px_2px_rgb(21_32_27/0.14)]">
              {option.label}
            </span>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
      {name && (
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex size-[34px] items-center justify-center rounded-full text-[13px] font-semibold ${avatar === 'signal' ? 'bg-signal text-signal-ink' : 'bg-brand text-paper'}`}
          >
            {initialen(name)}
          </span>
          <span className="text-sm font-medium">{name}</span>
        </div>
      )}
    </div>
  );
}
