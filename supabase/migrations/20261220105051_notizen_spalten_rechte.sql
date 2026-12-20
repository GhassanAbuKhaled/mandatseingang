-- Spaltenrechte für Data-API-Clients: Beim Anlegen dürfen nur besitzer_id, titel und inhalt
-- gesetzt werden. id und erstellt_am vergibt die Datenbank (Standardwerte); wer sie vorgeben
-- könnte, könnte Einträge fälschen oder die Sortierung beeinflussen.
revoke insert on table public.notizen from authenticated;
grant insert (besitzer_id, titel, inhalt) on table public.notizen to authenticated;
