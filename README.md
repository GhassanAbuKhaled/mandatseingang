# Mandatseingang

Aus der Vorlage prototyp-starter erzeugt (geklont, Updates per `git fetch vorlage && git merge vorlage/main`).

Prototyp der Musterkanzlei (fiktiv): Mandantinnen reichen Anfragen ein, die Kanzlei entscheidet mit KI-Vorschlägen samt Quellen. Der Stand ist ein Gerüst mit Login, Rollen, Datenvertrag, KI-Bausteinen und CI; die Produktseiten folgen. Die vollständige README kommt mit dem Abschluss des Prototyps. Die Regeln für KI-Codierwerkzeuge stehen in [AGENTS.md](AGENTS.md). Ein Prototyp ist noch kein Produkt: Was vor dem Livegang fehlt, nennt die [Checkliste](docs/prototyp-zu-produktion.md).

## Voraussetzungen

- Node 24.2 oder neuer (`.nvmrc`)
- Docker (für das lokale Supabase)
- [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started)

Die Demo (`npm run dev:demo`) braucht nur Node.

## Loslegen

1. Repo klonen und `npm install`.
2. `npm run setup` startet alles lokal, auch die Datenbank.
3. Vertrag zuerst: den neuen Pfad in `packages/contract/openapi.yaml` eintragen, dann `npm run contract:generate`.
4. Route in `apps/api/src/routes/`, Oberfläche in `apps/web/src`, Tests dazu. Mit KI-Werkzeugen wie Claude Code bauen; die Regeln stehen in `AGENTS.md`.
5. `npm run check`, dann Pull Request öffnen. Die CI prüft Tests, Vertrag und Geheimnisse.

`npm run dev` startet danach Web ([http://localhost:5173](http://localhost:5173)) und API (`http://127.0.0.1:3000`, nur lokal erreichbar).

**Hinweis zu `npm run setup`:** Der Befehl setzt die lokale Datenbank zurück, legt die Benutzer an, spielt die sieben Beispiel-Anfragen über die echte API ein und schreibt `.env.local` (API und Web, mit `STICHTAG`, `AI_PROVIDER=recorded` und einem zufälligen `KI_DIENST_PASSWORT`) und `.env.admin.local` (nur der geheime Supabase-Schlüssel, für die Seed-Skripte und die Integrationstests). Fremde Einträge wie `ANTHROPIC_API_KEY` bleiben in `.env.local` erhalten; ein geheimer Schlüssel (`SUPABASE_SECRET_KEY`) in einer älteren `.env.local` wird entfernt, und das Setup meldet es. Beide Dateien sind git-ignoriert; die Vorlagen ohne echte Werte sind `.env.example` und `.env.admin.example`.

## Lokale Demo-Logins

Drei Benutzer, Passwort `Demo-Passwort-2026`: `mara@musterkanzlei.test` (Mandantin), `sven@musterkanzlei.test` (Sachbearbeitung), `paula@musterkanzlei.test` (Partnerin). Sie gelten nur für das lokale Supabase; `scripts/seed-users.mjs` verweigert andere Adressen. Dazu kommen die fiktiven Absender:innen der Beispiele (gleiches Passwort) und der technische Benutzer `ki-dienst@musterkanzlei.test`: Über ihn speichert die API jede Triage (beim Anlegen und beim Neustart durch die Kanzlei); er darf nur Triagen einfügen und nichts lesen.

## Befehle

| Befehl                                 | Wirkung                                                               |
| -------------------------------------- | --------------------------------------------------------------------- |
| `npm run setup`                        | lokal einrichten (Supabase, Migrationen, Benutzer, Beispiele, Env)    |
| `npm run seed:beispiele`               | die sieben Beispiele über die API einspielen (nur in leere Datenbank) |
| `npm run dev`                          | API (Port 3000) und Web (Port 5173) mit lokalem Supabase              |
| `npm run dev:demo`                     | Demo-Modus ohne Server und ohne Supabase                              |
| `npm run check`                        | Lint, Typen, Unit-Tests                                               |
| `npm run test:integration`             | API und Datenbank gegen das lokale Supabase                           |
| `npm run test:e2e`                     | Playwright klickt die gebaute Demo durch                              |
| `npm run contract:generate`            | Typen aus `openapi.yaml` erzeugen                                     |
| `npm run contract:check -- <ref>`      | Breaking Changes gegenüber einem Git-Stand (braucht Docker)           |
| `npm run build` / `npm run build:demo` | Web-App bauen / statische Demo bauen                                  |
| `npm run eval:suche`                   | Suchqualität auf `wissen/eval` messen (Hit@3, MRR)                    |
| `npm run format`                       | Prettier                                                              |

## Aufbau

| Pfad                | Inhalt                                                                    |
| ------------------- | ------------------------------------------------------------------------- |
| `packages/contract` | OpenAPI-Vertrag, erzeugte Typen, Validator                                |
| `packages/auth`     | Rollen und `can()`                                                        |
| `packages/ai`       | KI-Anbieter, `generateChecked`, Suche (BM25, Vektor, hybrid), Auswertung  |
| `apps/api`          | Hono-API mit Speicher im Arbeitsspeicher (Demo) und in Supabase           |
| `apps/web`          | React-App: Platzhalter-Startseite, Anmeldung                              |
| `supabase`          | Migrationen (Rollen, Fachtabellen mit RLS), lokale Konfiguration (5543x)  |
| `scripts`           | Setup, Benutzer, Beispiele, Supabase-Prüfung, Suchmessung, Bundle-Prüfung |
| `wissen`            | Wissensbasis und Testanfragen ([Quellen](wissen/QUELLEN.md))              |
| `e2e`               | Playwright-Tests                                                          |
| `docs`              | Entscheidungen, Checkliste, Review-Protokoll                              |

## Demo-Modus

Mit `VITE_DEMO=true` (`npm run dev:demo`, `npm run build:demo`) läuft die Web-App ohne Server und ohne Supabase: Die API läuft im Browser, der Zustand liegt im `localStorage` (Schlüssel `prototyp-demo-v1:<Basis-Pfad>`, damit sich zwei Demos auf derselben Adresse nicht vermischen), und statt einer Anmeldung wechselt man die Rolle. Die KI nutzt den Anbieter `recorded`: aufgezeichnete Antworten, sonst regelbasierter Mock (bisher ohne Aufzeichnungen). So entsteht die statische Demo für GitHub Pages.

## CI und Freigaben

Jobs in [`.github/workflows/ci.yml`](.github/workflows/ci.yml): `check`, `contract` (nur Pull Requests), `integration`, `e2e`, `secrets`, danach `pages-build`, `deploy` und `release`. Veröffentlicht wird nur nach Freigabe. Einmalig auf GitHub einstellen (Details im Kopf der Workflow-Datei):

1. Settings → Pages → Source: „GitHub Actions“.
2. Settings → Environments → Umgebung `produktion` mit „Required reviewers“ (mindestens eine Person).
3. Settings → Secrets and variables → Actions → Variables → `PAGES_AKTIV` = `true`. Ohne sie laufen nur die Prüfungen.

## Vorlage aktuell halten

Dieses Repo ist ein Klon der Vorlage und behält sie als Remote `vorlage`; ihre Änderungen kommen per Merge. Ein einfaches `git pull vorlage main` scheitert mit den Standard-Einstellungen von git, sobald beide Seiten eigene Commits haben.

1. Remote einrichten (einmalig): `git remote add vorlage <URL der Vorlage>`. Bei einem Klon der Vorlage stattdessen `git remote rename origin vorlage`.
2. Nur bei „Use this template“, einmalig direkt nach dem Anlegen: GitHub legt das neue Repo ohne gemeinsame Historie mit der Vorlage an. Dieser Merge übernimmt nur die Historie, keine Dateien:

   ```bash
   git fetch vorlage
   git merge --allow-unrelated-histories -s ours vorlage/main -m "Vorlage als Basis übernehmen"
   ```

   Danach gilt der aktuelle Stand der Vorlage als übernommen. Hat sich die Vorlage seit dem Anlegen schon geändert, statt `vorlage/main` den Commit der Vorlage nennen, aus dem das Repo entstand.

3. Aktualisieren, jedes Mal:

   ```bash
   git fetch vorlage
   git merge vorlage/main
   ```

Konflikte lösen, dann `npm run check`.

## Weiterlesen

- [AGENTS.md](AGENTS.md) – Regeln für KI-Werkzeuge
- Entscheidungen: [Login über Supabase](docs/adr/0001-login-ueber-supabase.md), [Vertrag zuerst](docs/adr/0002-vertrag-zuerst.md), [Prompting, RAG oder LoRA](docs/adr/0003-prompting-rag-oder-lora.md), [Freigaben und Releases](docs/adr/0004-freigaben-und-releases.md)
- [Von der Vorlage zum Produkt: Checkliste](docs/prototyp-zu-produktion.md)
- [Review-Protokoll](docs/review-protokoll.md)
