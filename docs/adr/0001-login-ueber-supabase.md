# 0001: Login über Supabase Auth

Status: angenommen

## Kontext

Jeder Prototyp braucht Anmeldung und Rollen. Selbst gebaute Anmeldung (Passwort-Hashes, Sitzungen, Token) ist riskant und kostet Zeit, die dem eigentlichen Prototyp fehlt. Gleichzeitig soll die Vorlage ohne Server und ohne Konto als Demo laufen.

## Entscheidung

- Anmeldung mit E-Mail und Passwort über **Supabase Auth**. Wir schreiben keinen eigenen Krypto-Code.
- Die Rolle steht in `app_metadata.role` des Tokens (`mandant`, `sachbearbeitung`, `partner`, siehe `packages/auth/src/roles.ts`). Nutzer können `app_metadata` nicht selbst ändern.
- Die API prüft das Token und lehnt Benutzer ohne gültige Rolle mit 401 ab. Danach entscheidet `can()` aus `packages/auth`.
- Die Datenbank sichert dieselben Rechte mit Row Level Security ein zweites Mal ab (`supabase/migrations`).
- Selbstregistrierung ist abgeschaltet (`supabase/config.toml`). Benutzer legt der Betreiber an; lokal macht das `scripts/seed-users.mjs` mit drei Demo-Logins.
- Im Demo-Modus (`VITE_DEMO=true`) gibt es keine Anmeldung: Man wechselt die Rolle, die API läuft im Browser.

## Folgen

- Passwort-Reset, E-Mail-Bestätigung und Sitzungen übernimmt Supabase; wir pflegen nur Rollen und Rechte.
- Ein neuer Rechte-Eintrag braucht zwei Änderungen: Policy-Matrix und RLS-Migration. Beides prüft ein Mensch.
- Die Vorlage hängt an Supabase. Der Wechsel zu einem anderen Anbieter bedeutet, den Adapter in `apps/api/src/auth/supabase.ts` und die RLS-Policies zu ersetzen.
- Das Demo-Passwort steht im Repository und gilt nur für das lokale Supabase; das Seed-Skript verweigert andere Adressen.

## Alternativen

- **Eigene Anmeldung:** volle Kontrolle, aber Sicherheitsrisiko und Wartungsaufwand. Verworfen.
- **Anderer Anbieter (Auth0, Clerk, Keycloak):** möglich, aber ohne RLS-Anbindung an die Datenbank und mit zusätzlichem Dienst. Verworfen für eine Vorlage, die mit einem Dienst auskommen soll.
- **Nur `can()` ohne RLS:** ein Fehler in der API würde Daten offenlegen. Verworfen.
