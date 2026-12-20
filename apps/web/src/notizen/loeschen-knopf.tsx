import { Trash2 } from 'lucide-react';

/** Löschen-Knopf als Symbol: 44 px Klickfläche, sichtbar 32 px wie im Entwurf. */
export function LoeschenKnopf({
  titel,
  onClick,
  disabled,
}: {
  titel: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={`Notiz „${titel}“ löschen`}
      onClick={onClick}
      disabled={disabled}
      className="group -m-1.5 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg disabled:cursor-wait disabled:opacity-60"
    >
      <span className="flex size-8 items-center justify-center rounded-lg border border-danger-border bg-surface text-danger group-hover:border-danger">
        <Trash2 aria-hidden="true" size={15} strokeWidth={2} />
      </span>
    </button>
  );
}
