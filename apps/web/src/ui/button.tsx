import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'neutral' | 'danger' | 'danger-solid';

const VARIANTEN: Record<ButtonVariant, string> = {
  primary: 'border-transparent bg-brand text-white hover:bg-ink',
  secondary: 'border-border-strong bg-surface text-brand hover:bg-surface-soft',
  /** Rahmen, dunkle Schrift (z. B. „Korrigieren“, „Abbrechen“) */
  neutral: 'border-border-strong bg-surface text-ink hover:bg-surface-soft',
  danger: 'border-danger-border bg-surface text-danger hover:border-danger',
  /** Gefüllt, für das Bestätigen einer Ablehnung */
  'danger-solid': 'border-transparent bg-danger text-white hover:bg-ink',
};

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
  /** Stil auf das Kind übertragen, z. B. einen Link (`<Button asChild><a …/></Button>`). */
  asChild?: boolean;
}

/** Knopf mit mindestens 44 px Höhe. Standard-`type` ist `button` (kein versehentliches Absenden). */
export function Button({
  variant = 'primary',
  asChild,
  className = '',
  type,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button';
  return (
    <Comp
      type={asChild ? undefined : (type ?? 'button')}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-control border px-4 text-sm font-semibold no-underline transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTEN[variant]} ${className}`}
      {...props}
    />
  );
}
