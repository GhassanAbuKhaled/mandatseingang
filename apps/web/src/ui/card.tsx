import type { ComponentProps } from 'react';

type CardProps = Omit<ComponentProps<'section'>, 'ref'> & { as?: 'section' | 'div' | 'article' };

/** Weiße Karte mit Rahmen (Radius 16 px). */
export function Card({ as: Comp = 'section', className = '', ...props }: CardProps) {
  return (
    <Comp className={`rounded-card border border-border bg-surface p-6 ${className}`} {...props} />
  );
}
