import type { ReactNode } from 'react';

/** „Lokal angemeldet als …“ mit grünem Punkt (Supabase-Modus); `aktion` z. B. ein Abmelden-Knopf. */
export function AngemeldetHinweis({ email, aktion }: { email: string; aktion?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 text-[13px] text-muted-2">
      <span aria-hidden="true" className="size-2 rounded-full bg-online" />
      <span>
        Lokal angemeldet als <strong className="font-semibold text-ink">{email}</strong>
      </span>
      {aktion}
    </div>
  );
}
