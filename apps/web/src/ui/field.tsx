import { useId, type ComponentProps, type ReactNode } from 'react';

/** Was `Field` an das Eingabeelement weitergibt. */
export interface FieldControlProps {
  id: string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
}

export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  /** Fehlermeldung; macht das Feld ungültig und hängt die Meldung per aria-describedby an. */
  error?: string | null;
  children: (control: FieldControlProps) => ReactNode;
}

/** Beschriftung, Hinweis und Fehlermeldung um ein Eingabeelement (`Input`, `Select`, `Textarea`). */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hinweis` : undefined;
  const errorId = error ? `${id}-fehler` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="text-[13px] text-muted">
          {hint}
        </p>
      )}
      {children({
        id,
        ...(error ? { 'aria-invalid': true as const } : {}),
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
      })}
      {error && (
        <p id={errorId} className="text-[13px] font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

const CONTROL =
  'w-full min-w-0 rounded-control border border-border-strong bg-surface px-3 text-[15px] text-ink placeholder:text-muted aria-invalid:border-danger';

export function Input({ className = '', ...props }: ComponentProps<'input'>) {
  return <input className={`${CONTROL} min-h-11 py-2 ${className}`} {...props} />;
}

export function Select({ className = '', ...props }: ComponentProps<'select'>) {
  return <select className={`${CONTROL} min-h-11 py-2 ${className}`} {...props} />;
}

export function Textarea({ className = '', ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea className={`${CONTROL} min-h-24 py-2.5 leading-normal ${className}`} {...props} />
  );
}
