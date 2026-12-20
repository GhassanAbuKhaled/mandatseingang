-- Beispiel-Feature "Notizen". Rechte wie in packages/auth/src/policy.ts; RLS ist die zweite
-- Schicht hinter can() in der API und hält auch bei direktem Zugriff auf die Data API.
create table public.notizen (
  id uuid primary key default gen_random_uuid(),
  besitzer_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titel text not null check (char_length(titel) between 1 and 200),
  inhalt text not null default '' check (char_length(inhalt) <= 10000),
  erstellt_am timestamptz not null default now()
);

comment on table public.notizen is 'Beispiel-Feature der Vorlage: Notizen mit Besitzer.';

create index notizen_besitzer_id_idx on public.notizen (besitzer_id);

alter table public.notizen enable row level security;

-- Rechte ausdrücklich vergeben statt sich auf Standardrechte zu verlassen: anon bekommt nichts,
-- angemeldete Benutzer nur lesen, anlegen, löschen (kein UPDATE, kein TRUNCATE, das RLS umginge).
-- service_role (geheimer Schlüssel, umgeht RLS) nur für Wartung und Testaufbau.
revoke all on table public.notizen from public, anon, authenticated, service_role;
grant select, insert, delete on table public.notizen to authenticated;
grant select, insert, update, delete on table public.notizen to service_role;

-- Lesen: eigene Notizen (nur mit gültiger Rolle), alle Notizen für Sachbearbeitung und Partner.
create policy notizen_lesen on public.notizen
  for select
  to authenticated
  using (
    (
      besitzer_id = (select auth.uid())
      and (select public.aktuelle_rolle()) in ('mandant', 'sachbearbeitung', 'partner')
    )
    or (select public.aktuelle_rolle()) in ('sachbearbeitung', 'partner')
  );

-- Anlegen: nur für sich selbst und nur mit gültiger Rolle.
create policy notizen_anlegen on public.notizen
  for insert
  to authenticated
  with check (
    besitzer_id = (select auth.uid())
    and (select public.aktuelle_rolle()) in ('mandant', 'sachbearbeitung', 'partner')
  );

-- Löschen: nur Partner.
create policy notizen_loeschen on public.notizen
  for delete
  to authenticated
  using ((select public.aktuelle_rolle()) = 'partner');

-- Keine UPDATE-Policy: Notizen sind nach dem Anlegen unveränderlich.
