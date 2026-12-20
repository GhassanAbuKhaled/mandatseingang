-- Mandatseingang: Personen, Anfragen, Triagen, Entscheidungen und Verlauf.
--
-- Zwei Schichten: Die API prüft mit can(), und die Datenbank schützt allein, auch bei direktem
-- Zugriff über PostgREST mit gültigem Token. Grundsätze:
--   * Rechte nur über `(select public.aktuelle_rolle())` (app_metadata.role) und `(select auth.uid())`.
--   * anon bekommt nichts. authenticated darf lesen, was die Policies zeigen, und nur die Spalten
--     einfügen, die eine Person selbst angeben darf (Nummer, Status, Zeiten, `vorher` setzt die
--     Datenbank). UPDATE und DELETE gibt es für Clients nicht.
--   * Status ändern nur `public.anfrage_oeffnen()` und der Trigger der Entscheidungen; den Verlauf
--     schreiben nur Trigger. Beide sperren die Anfrage (`for update`), ebenso der Trigger der
--     Triagen: Eine Triage und eine Entscheidung können nicht beide an der Prüfung vorbei.
--   * Rollen: mandant, sachbearbeitung, partner (Personen der App) und ki_dienst (technischer
--     Benutzer der API, darf nur Triagen einfügen und nichts lesen).
-- Spiegelt den Memory-Store (apps/api/src/store/memory.ts) einschließlich der Verlaufstexte
-- (apps/api/src/domain/mapper.ts, verlaufText).

-- Trigger-Funktionen liegen außerhalb der API (PostgREST zeigt nur public und graphql_public).
create schema intern;
comment on schema intern is
  'Trigger-Funktionen des Mandatseingangs; nicht über die API erreichbar.';
revoke all on schema intern from public;

-- Personen ---------------------------------------------------------------------------------------

create table public.personen (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  rolle text not null check (rolle in ('mandant', 'sachbearbeitung', 'partner')),
  unternehmen text check (char_length(unternehmen) <= 200)
);

comment on table public.personen is
  'Personen der App (Anzeigename, Rolle, Firma). Schreibt nur scripts/seed-users.mjs (geheimer Schlüssel).';

-- Anfragen ---------------------------------------------------------------------------------------

-- Fortlaufende Nummer über alle Anfragen (A-<Jahr>-0136, …), wie im Memory-Store.
create sequence public.anfrage_nummer as bigint start with 136;

create table public.anfragen (
  id uuid primary key default gen_random_uuid(),
  nummer text not null unique check (nummer ~ '^A-[0-9]{4}-[0-9]{4,}$'),
  mandant_id uuid not null default auth.uid() references public.personen (id),
  betreff text not null check (char_length(betreff) between 3 and 200),
  text text not null check (char_length(text) between 20 and 10000),
  unternehmen text check (char_length(unternehmen) <= 200),
  status text not null default 'neu'
    check (status in ('neu', 'in_pruefung', 'angenommen', 'abgelehnt', 'weitergeleitet')),
  zugewiesen_an uuid references public.personen (id),
  geoeffnet_von uuid references public.personen (id),
  erstellt_am timestamptz not null default now()
);

comment on table public.anfragen is
  'Anfragen der Mandant:innen. Status: neu → in_pruefung (anfrage_oeffnen) → angenommen | abgelehnt | weitergeleitet (Entscheidung).';
comment on column public.anfragen.geoeffnet_von is 'Wer die Anfrage in der Kanzlei zuerst geöffnet hat.';
comment on column public.anfragen.zugewiesen_an is 'Ziel einer Weiterleitung.';

create index anfragen_mandant_id_idx on public.anfragen (mandant_id);
create index anfragen_zugewiesen_an_idx on public.anfragen (zugewiesen_an);
create index anfragen_geoeffnet_von_idx on public.anfragen (geoeffnet_von);

-- Triagen ----------------------------------------------------------------------------------------

create table public.triagen (
  id uuid primary key default gen_random_uuid(),
  -- Einfügereihenfolge bei gleicher Zeit (z. B. nach dem Rückdatieren des Seeds).
  lfd bigint generated always as identity,
  anfrage_id uuid not null references public.anfragen (id) on delete cascade,
  gueltig boolean not null,
  -- {"antwort": {...}} bei gültigem Vorschlag, sonst {"fehler": [...]}.
  ergebnis jsonb not null,
  treffer jsonb not null check (jsonb_typeof(treffer) = 'array'),
  pruefungen jsonb not null check (jsonb_typeof(pruefungen) = 'object'),
  modell text,
  herkunft text check (herkunft in ('live', 'aufgezeichnet', 'regelbasiert')),
  aufgezeichnet_am timestamptz,
  versuche integer not null check (versuche >= 0),
  erstellt_am timestamptz not null default now(),
  -- Nie NULL (sonst ließe CHECK die Zeile durch): coalesce für Skalare und Listen ohne Schlüssel.
  constraint triagen_ergebnis_passt check (
    case
      when gueltig then coalesce(jsonb_typeof(ergebnis -> 'antwort') = 'object', false)
        and modell is not null
        and herkunft is not null
      else coalesce(jsonb_typeof(ergebnis -> 'fehler') = 'array', false)
    end
  )
);

comment on table public.triagen is
  'KI-Vorschläge je Anfrage (neueste gilt). Einfügen: Kanzlei und ki_dienst, nie nach einer Entscheidung. Lesen: nur Kanzlei.';

create index triagen_anfrage_idx on public.triagen (anfrage_id, erstellt_am desc, lfd desc);

-- Entscheidungen ---------------------------------------------------------------------------------

create table public.entscheidungen (
  id uuid primary key default gen_random_uuid(),
  -- Eine Entscheidung je Anfrage; eine zweite scheitert spätestens hier (23505 → 409).
  anfrage_id uuid not null unique references public.anfragen (id) on delete cascade,
  aktion text not null check (aktion in ('annehmen', 'korrigieren', 'ablehnen', 'weiterleiten')),
  rechtsgebiet text check (
    rechtsgebiet in (
      'energierecht', 'vergaberecht', 'arbeitsrecht', 'gesellschaftsrecht', 'datenschutzrecht',
      'sonstiges'
    )
  ),
  dringlichkeit text check (dringlichkeit in ('hoch', 'mittel', 'niedrig')),
  begruendung text check (char_length(begruendung) <= 1000),
  an uuid references public.personen (id),
  entschieden_von uuid not null default auth.uid() references public.personen (id),
  -- KI-Vorschlag zur Zeit der Entscheidung; setzt der Trigger aus der neuesten Triage.
  vorher jsonb not null check (
    jsonb_typeof(vorher) = 'object' and vorher ?& array['rechtsgebiet', 'dringlichkeit']
  ),
  erstellt_am timestamptz not null default now(),
  constraint entscheidungen_an_nur_beim_weiterleiten check ((aktion = 'weiterleiten') = (an is not null)),
  constraint entscheidungen_ablehnen_mit_begruendung check (
    aktion <> 'ablehnen' or coalesce(begruendung ~ '\S', false)
  ),
  constraint entscheidungen_korrigieren_mit_wert check (
    aktion <> 'korrigieren' or rechtsgebiet is not null or dringlichkeit is not null
  )
);

comment on table public.entscheidungen is
  'Entscheidung der Kanzlei je Anfrage (endgültig). weiterleiten nur Partner:innen, an eine Person der Kanzlei.';
comment on column public.entscheidungen.vorher is
  'Rechtsgebiet und Dringlichkeit des gültigen KI-Vorschlags zur Zeit der Entscheidung, sonst beide null.';

create index entscheidungen_entschieden_von_idx on public.entscheidungen (entschieden_von);
create index entscheidungen_an_idx on public.entscheidungen (an);

-- Verlauf ----------------------------------------------------------------------------------------

create table public.verlauf (
  id uuid primary key default gen_random_uuid(),
  -- Einfügereihenfolge bei gleicher Zeit (eingegangen vor triage nach dem Rückdatieren).
  lfd bigint generated always as identity,
  anfrage_id uuid not null references public.anfragen (id) on delete cascade,
  zeit timestamptz not null default now(),
  art text not null check (art in ('eingegangen', 'triage', 'geoeffnet', 'entschieden')),
  -- Deutscher Text wie verlaufText im Mapper (für Leser der Datenbank); die API baut ihn selbst.
  text text not null,
  person_id uuid references public.personen (id),
  quellen integer check (quellen >= 0),
  gueltig boolean,
  aktion text check (aktion in ('annehmen', 'korrigieren', 'ablehnen', 'weiterleiten')),
  an uuid references public.personen (id),
  constraint verlauf_triage_daten check ((art = 'triage') = (quellen is not null and gueltig is not null)),
  constraint verlauf_entschieden_daten check ((art = 'entschieden') = (aktion is not null))
);

comment on table public.verlauf is
  'Verlauf je Anfrage. Schreiben nur Trigger und anfrage_oeffnen(); lesen nur die Kanzlei.';

create index verlauf_anfrage_idx on public.verlauf (anfrage_id, zeit, lfd);
create index verlauf_person_id_idx on public.verlauf (person_id);
create index verlauf_an_idx on public.verlauf (an);

-- Rechte auf Tabellen und Spalten ----------------------------------------------------------------

-- Supabase vergibt per Default alle Rechte an anon und authenticated; hier nur das Nötige.
revoke all on public.personen, public.anfragen, public.triagen, public.entscheidungen, public.verlauf
  from anon, authenticated;
revoke all on sequence public.anfrage_nummer from anon, authenticated;
grant select on public.personen, public.anfragen, public.triagen, public.entscheidungen, public.verlauf
  to authenticated;
grant insert (mandant_id, betreff, text, unternehmen) on public.anfragen to authenticated;
-- `id` darf der KI-Dienst mitschicken: Er liest seine Zeile nicht zurück (return=minimal).
grant insert (
  id, anfrage_id, gueltig, ergebnis, treffer, pruefungen, modell, herkunft, aufgezeichnet_am, versuche
) on public.triagen to authenticated;
grant insert (
  anfrage_id, aktion, rechtsgebiet, dringlichkeit, begruendung, an, entschieden_von
) on public.entscheidungen to authenticated;

-- Row Level Security -----------------------------------------------------------------------------

alter table public.personen enable row level security;
alter table public.anfragen enable row level security;
alter table public.triagen enable row level security;
alter table public.entscheidungen enable row level security;
alter table public.verlauf enable row level security;

create policy "personen: sich selbst oder Kanzlei lesen" on public.personen
  for select to authenticated
  using (
    id = (select auth.uid())
    or (select public.aktuelle_rolle()) in ('sachbearbeitung', 'partner')
  );

create policy "anfragen: eigene (Mandant:in) oder alle (Kanzlei) lesen" on public.anfragen
  for select to authenticated
  using (
    ((select public.aktuelle_rolle()) = 'mandant' and mandant_id = (select auth.uid()))
    or (select public.aktuelle_rolle()) in ('sachbearbeitung', 'partner')
  );

create policy "anfragen: Mandant:in legt eigene neue an" on public.anfragen
  for insert to authenticated
  with check (
    (select public.aktuelle_rolle()) = 'mandant'
    and mandant_id = (select auth.uid())
    and status = 'neu'
    and zugewiesen_an is null
    and geoeffnet_von is null
  );

create policy "triagen: nur Kanzlei liest" on public.triagen
  for select to authenticated
  using ((select public.aktuelle_rolle()) in ('sachbearbeitung', 'partner'));

-- Mandant:innen nie, auch nicht für die eigene Anfrage: Sonst könnten sie den KI-Vorschlag fälschen,
-- den die Kanzlei sieht. Die Triage beim Anlegen schreibt der technische Benutzer ki_dienst.
create policy "triagen: Kanzlei und KI-Dienst fügen ein" on public.triagen
  for insert to authenticated
  with check ((select public.aktuelle_rolle()) in ('sachbearbeitung', 'partner', 'ki_dienst'));

create policy "entscheidungen: nur Kanzlei liest" on public.entscheidungen
  for select to authenticated
  using ((select public.aktuelle_rolle()) in ('sachbearbeitung', 'partner'));

create policy "entscheidungen: Kanzlei entscheidet selbst" on public.entscheidungen
  for insert to authenticated
  with check (
    (select public.aktuelle_rolle()) in ('sachbearbeitung', 'partner')
    and entschieden_von = (select auth.uid())
    and (aktion <> 'weiterleiten' or (select public.aktuelle_rolle()) = 'partner')
  );

create policy "verlauf: nur Kanzlei liest" on public.verlauf
  for select to authenticated
  using ((select public.aktuelle_rolle()) in ('sachbearbeitung', 'partner'));

-- Trigger und Funktionen -------------------------------------------------------------------------

-- Sperrt die Anfrage bis zum Ende der Transaktion und prüft, dass sie offen ist. Aufgerufen nur aus
-- den Triggern (security definer), deshalb selbst security invoker.
create function intern.offene_anfrage_sperren(p_anfrage_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_status text;
begin
  select a.status into v_status from public.anfragen a where a.id = p_anfrage_id for update;
  if not found then
    raise exception 'Anfrage % nicht gefunden.', p_anfrage_id using errcode = 'P0002';
  end if;
  if v_status not in ('neu', 'in_pruefung')
    or exists (select 1 from public.entscheidungen e where e.anfrage_id = p_anfrage_id) then
    -- PT409: PostgREST antwortet mit HTTP 409; der Speicher macht daraus KonfliktError.
    raise exception 'Diese Anfrage ist bereits entschieden.' using errcode = 'PT409';
  end if;
end;
$$;

-- Nummer `A-<Jahr des Eingangs in Berlin>-<lfd. Nr., mindestens 4 Ziffern>`.
create function intern.anfrage_vor_einfuegen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nr bigint := nextval('public.anfrage_nummer');
begin
  new.nummer := format(
    'A-%s-%s',
    to_char(new.erstellt_am at time zone 'Europe/Berlin', 'YYYY'),
    case when v_nr < 10000 then lpad(v_nr::text, 4, '0') else v_nr::text end
  );
  return new;
end;
$$;

create function intern.anfrage_nach_einfuegen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.verlauf (anfrage_id, zeit, art, text, person_id)
  values (new.id, new.erstellt_am, 'eingegangen', 'Anfrage eingegangen', new.mandant_id);
  return null;
end;
$$;

-- Keine Triage nach einer Entscheidung; die Zeit stempelt die Datenbank (nach der Sperre, damit die
-- Reihenfolge im Verlauf der Reihenfolge der Sperren folgt).
create function intern.triage_vor_einfuegen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform intern.offene_anfrage_sperren(new.anfrage_id);
  new.erstellt_am := clock_timestamp();
  return new;
end;
$$;

create function intern.triage_nach_einfuegen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quellen integer := jsonb_array_length(new.treffer);
begin
  insert into public.verlauf (anfrage_id, zeit, art, text, quellen, gueltig)
  values (
    new.anfrage_id,
    new.erstellt_am,
    'triage',
    'KI-Triage erstellt · '
      || case v_quellen
        when 0 then 'keine Quellen gefunden'
        when 1 then '1 Quelle gefunden'
        else v_quellen || ' Quellen gefunden'
      end
      || ', '
      || case when new.gueltig then 'alle Prüfungen bestanden' else 'KI-Vorschlag nicht verwendbar' end,
    v_quellen,
    new.gueltig
  );
  return null;
end;
$$;

-- Prüft unter der Sperre, dass die Anfrage offen ist und das Ziel einer Weiterleitung zur Kanzlei
-- gehört; setzt `vorher` aus der neuesten Triage und die Zeit.
create function intern.entscheidung_vor_einfuegen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_gueltig boolean;
  v_ergebnis jsonb;
begin
  perform intern.offene_anfrage_sperren(new.anfrage_id);
  if new.aktion = 'weiterleiten' and not exists (
    select 1 from public.personen p
    where p.id = new.an and p.rolle in ('sachbearbeitung', 'partner')
  ) then
    raise exception 'Für „weiterleiten“ fehlt eine gültige Person aus der Kanzlei.'
      using errcode = '23514';
  end if;
  select t.gueltig, t.ergebnis into v_gueltig, v_ergebnis
  from public.triagen t
  where t.anfrage_id = new.anfrage_id
  order by t.erstellt_am desc, t.lfd desc
  limit 1;
  new.vorher := case
    when coalesce(v_gueltig, false) then jsonb_build_object(
      'rechtsgebiet', v_ergebnis #>> '{antwort,rechtsgebiet}',
      'dringlichkeit', v_ergebnis #>> '{antwort,dringlichkeit}'
    )
    else jsonb_build_object('rechtsgebiet', null, 'dringlichkeit', null)
  end;
  new.erstellt_am := clock_timestamp();
  return new;
end;
$$;

create function intern.entscheidung_nach_einfuegen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.anfragen a
  set
    status = case new.aktion
      when 'ablehnen' then 'abgelehnt'
      when 'weiterleiten' then 'weitergeleitet'
      else 'angenommen'
    end,
    zugewiesen_an = case when new.aktion = 'weiterleiten' then new.an else a.zugewiesen_an end
  where a.id = new.anfrage_id;

  insert into public.verlauf (anfrage_id, zeit, art, text, person_id, aktion, an)
  values (
    new.anfrage_id,
    new.erstellt_am,
    'entschieden',
    case new.aktion
      when 'annehmen' then 'Angenommen'
      when 'korrigieren' then 'Korrigiert und angenommen'
      when 'ablehnen' then 'Abgelehnt'
      else 'Weitergeleitet an '
        || coalesce((select p.name from public.personen p where p.id = new.an), 'Unbekannt')
    end,
    new.entschieden_von,
    new.aktion,
    new.an
  );
  return null;
end;
$$;

create trigger anfragen_vor_einfuegen before insert on public.anfragen
  for each row execute function intern.anfrage_vor_einfuegen();
create trigger anfragen_nach_einfuegen after insert on public.anfragen
  for each row execute function intern.anfrage_nach_einfuegen();
create trigger triagen_vor_einfuegen before insert on public.triagen
  for each row execute function intern.triage_vor_einfuegen();
create trigger triagen_nach_einfuegen after insert on public.triagen
  for each row execute function intern.triage_nach_einfuegen();
create trigger entscheidungen_vor_einfuegen before insert on public.entscheidungen
  for each row execute function intern.entscheidung_vor_einfuegen();
create trigger entscheidungen_nach_einfuegen after insert on public.entscheidungen
  for each row execute function intern.entscheidung_nach_einfuegen();

-- Niemand ruft die Trigger-Funktionen direkt auf.
revoke execute on all functions in schema intern from public, anon, authenticated;

-- Die Kanzlei öffnet eine Anfrage: neu → in_pruefung, geoeffnet_von = erste Person, ein Eintrag
-- „Geöffnet“ je Person; entschiedene Anfragen bleiben unverändert. Unbekannte Kennung: leer.
create function public.anfrage_oeffnen(p_id uuid)
returns setof public.anfragen
language plpgsql
security definer
set search_path = ''
rows 1
as $$
declare
  v_person uuid := (select auth.uid());
  v_status text;
begin
  if v_person is null
    or not coalesce(public.aktuelle_rolle() in ('sachbearbeitung', 'partner'), false) then
    raise exception 'Keine Berechtigung: Nur die Kanzlei öffnet Anfragen.' using errcode = '42501';
  end if;

  select a.status into v_status from public.anfragen a where a.id = p_id for update;
  if not found then
    return;
  end if;

  if v_status = 'neu' then
    update public.anfragen set status = 'in_pruefung', geoeffnet_von = v_person where id = p_id;
    v_status := 'in_pruefung';
  end if;

  if v_status = 'in_pruefung' and not exists (
    select 1 from public.verlauf v
    where v.anfrage_id = p_id and v.art = 'geoeffnet' and v.person_id = v_person
  ) then
    insert into public.verlauf (anfrage_id, zeit, art, text, person_id)
    values (p_id, clock_timestamp(), 'geoeffnet', 'Geöffnet', v_person);
  end if;

  return query select * from public.anfragen a where a.id = p_id;
end;
$$;

comment on function public.anfrage_oeffnen(uuid) is
  'Kanzlei öffnet eine Anfrage (neu → in_pruefung, Verlauf „Geöffnet“ je Person). Andere Rollen: Fehler 42501.';

revoke execute on function public.anfrage_oeffnen(uuid) from public, anon;
grant execute on function public.anfrage_oeffnen(uuid) to authenticated;
