-- Rolle des angemeldeten Benutzers aus dem JWT (app_metadata.role).
-- app_metadata kann nur der Server setzen (geheimer Schlüssel), user_metadata dagegen jeder Benutzer
-- selbst: Für Rechte zählt deshalb nur app_metadata. Ohne Anmeldung oder ohne Rolle: null.
-- Alle Policies nutzen diese Funktion, und zwar als `(select public.aktuelle_rolle())`, damit
-- Postgres sie einmal pro Abfrage auswertet und nicht pro Zeile.
create function public.aktuelle_rolle()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select auth.jwt() -> 'app_metadata' ->> 'role'
$$;

comment on function public.aktuelle_rolle() is
  'Rolle aus app_metadata.role des JWT: mandant, sachbearbeitung, partner oder null.';

-- Nur angemeldete Benutzer brauchen die Funktion (in Policies). anon und PUBLIC nicht.
revoke execute on function public.aktuelle_rolle() from public, anon;
grant execute on function public.aktuelle_rolle() to authenticated, service_role;
