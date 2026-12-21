# Mandatseingang

Ein Prototyp für den Posteingang einer Kanzlei: Mandantinnen und Mandanten schildern ihr Anliegen im Freitext, eine KI sortiert vor, und eine Person der Kanzlei entscheidet. Der KI-Vorschlag nennt Rechtsgebiet und Dringlichkeit, Fristen mit wörtlichem Zitat aus der Anfrage und die Quellen aus einer kleinen Wissensbasis. Jede KI-Antwort wird geprüft, bevor jemand sie sieht; was die Prüfung nicht besteht, wird nicht verwendet. Die Musterkanzlei und alle Personen, Firmen und Fälle sind erfunden, nichts hier ist Rechtsberatung.

**Live-Demo:** [ghassanabukhaled.github.io/mandatseingang](https://ghassanabukhaled.github.io/mandatseingang/). Sie braucht keine Anmeldung und kein Backend: Die API läuft mit im Browser, und alle Eingaben bleiben dort.

![Eingang der Kanzlei: sieben Anfragen, sortiert nach Dringlichkeit, mit Rechtsgebiet, nächster Frist und Status](docs/screenshots/eingang.png)

![Anfrage im Detail: markiertes Zitat im Anfragetext, KI-Vorschlag mit drei bestandenen Prüfungen, Entscheidung und gefundene Quellen](docs/screenshots/anfrage.png)

![Mandantenportal: Formular für eine neue Anfrage und die eigenen Anfragen mit ihrem Status](docs/screenshots/mandant.png)

## In 2 Minuten durch die Demo

1. **Rolle wechseln:** oben rechts. Jede Rolle sieht nur, was sie sehen darf.
2. **Anfrage stellen:** in der Rolle „Mandantin“ ein Anliegen im Freitext senden. Die Triage läuft sofort.
3. **KI-Vorschlag prüfen:** Zitate und Quellen ansehen, dann annehmen, korrigieren oder ablehnen.
4. **Vertragsprüfung ansehen:** Ein Pull Request benennt ein Feld um, und die CI wird rot: [Pull Request #1](https://github.com/GhassanAbuKhaled/mandatseingang/pull/1).

## Was die Demo zeigt

Der Weg einer Anfrage:

1. **Eingang.** Die Mandantin oder der Mandant schreibt Betreff und Anliegen und sieht danach nur den Status der eigenen Anfragen, nie die Einschätzung der KI.
2. **Suche.** Betreff und Text gehen an eine Stichwortsuche (BM25) über 37 Passagen: 18 Gesetzesauszüge im Wortlaut, 11 Leitfäden und 8 Musterfälle der fiktiven Kanzlei. Die fünf besten Treffer gehen mit in den Prompt. Wie gut die Suche findet, ist [gemessen](docs/messung-suche.md): Hit@3 0,70 auf 20 Testanfragen.
3. **Geprüfter KI-Vorschlag.** Die KI schlägt Rechtsgebiet und Dringlichkeit vor, fasst das Anliegen zusammen, nennt Fristen mit Zitat und Quelle und stellt offene Fragen an die Mandantschaft. In der Detailansicht sind die Zitate im Anfragetext markiert, und jede Quelle zeigt, warum sie gefunden wurde.
4. **Entscheidung durch einen Menschen.** Die Kanzlei nimmt den Vorschlag an, korrigiert ihn oder lehnt die Anfrage mit Begründung ab; an eine Person der Kanzlei weiterleiten dürfen nur Partnerinnen und Partner. Je Anfrage gibt es eine Entscheidung. Gespeichert werden Person, Zeit und der KI-Vorschlag, den die Person vor sich hatte (in der Oberfläche; über die API übernimmt „Annehmen“ die neueste Triage zum Zeitpunkt der Entscheidung).
5. **Trainingsdaten.** Partnerinnen und Partner exportieren die angenommenen und korrigierten Anfragen, zu denen ein gültiger KI-Vorschlag vorlag, als JSON Lines; abgelehnte fehlen, weil sie nichts über die Einordnung sagen, weitergeleitete, weil niemand ihre Einordnung bestätigt hat (der Server füllt sie dort aus dem KI-Vorschlag). Jede Zeile enthält die Anfrage, die endgültige Einordnung der Kanzlei und zum Vergleich den KI-Vorschlag. Damit ließe sich später ein kleines eigenes Modell trainieren ([ADR 0003](docs/adr/0003-prompting-rag-oder-lora.md)).

## So prüft die KI-Antwort

Jede Antwort läuft über `generateChecked` und muss vier Prüfungen bestehen:

- **Format:** Die Antwort passt zum Schema, mit einem von sechs Rechtsgebieten, einer von drei Dringlichkeiten und höchstens fünf Fristen, Fragen und Quellen.
- **Zitate:** Jedes Zitat steht wörtlich im Anfragetext, hat mindestens 8 Zeichen und beginnt und endet an Wortgrenzen. Ein Ausschnitt wie „ündigung zum 31.01.2027“, der mitten im Wort „Kündigung“ beginnt, zählt nicht. Anführungszeichen, Gedankenstriche und Leerraum werden vor dem Vergleich vereinheitlicht.
- **Quellen:** Erlaubt sind nur Passagen, die die Suche für genau diese Anfrage gefunden hat.
- **Daten:** Jedes Datum ist ein echter Kalendertag.

Die Ansicht zeigt Format, Zitate und Quellen; ein falsches Datum macht den Vorschlag ungültig. Fällt eine Prüfung durch, bekommt die KI die Fehlerliste und einen zweiten Versuch. Scheitert auch der, zeigt die Anfrage „KI-Vorschlag nicht verwendbar“ mit den Fehlern, und eine Person ordnet sie selbst ein oder fordert einen neuen Vorschlag an. Im Prompt ist der Anfragetext Inhalt, keine Anweisung; spitze Klammern werden ersetzt, damit der Text keine Abschnitte des Prompts vortäuschen kann.

Zum Nachlesen: die Prüfungen in [`pruefung.ts`](apps/api/src/domain/pruefung.ts), der Prompt in [`prompt.ts`](apps/api/src/domain/prompt.ts), die Tests in [`triage.test.ts`](apps/api/test/domain/triage.test.ts) und [`pruefung.test.ts`](apps/api/test/domain/pruefung.test.ts).

## Rechte in zwei Schichten

1. **`can()` in der API** ([`policy.ts`](packages/auth/src/policy.ts)): Bevor eine Route Daten liest, prüft sie das Recht. Die Oberfläche blendet mit derselben Funktion Seiten aus.
2. **Row Level Security in Postgres** ([Migration](supabase/migrations/20261220160000_mandatseingang.sql)): Die API fragt Supabase mit dem Token der angemeldeten Person. Auch bei einem Fehler in der API oder einem direkten Zugriff über die Data API von Supabase greifen deshalb die Regeln der Datenbank.

| Rolle                   | darf                                                                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Mandant:in              | Anfragen stellen, die eigenen Anfragen mit Status sehen                                                                                        |
| Sachbearbeitung         | alle Anfragen und KI-Vorschläge sehen, Anfragen öffnen (Status „In Prüfung“), einen neuen Vorschlag anfordern, annehmen, korrigieren, ablehnen |
| Partner:in              | dazu weiterleiten, Trainingsdaten exportieren, die Personen der Kanzlei sehen                                                                  |
| `ki_dienst` (technisch) | nur Triagen für offene Anfragen einfügen; liest nichts, und die API lehnt sein Token ab                                                        |

Mandantinnen und Mandanten sehen weder die Einschätzung der KI noch den Verlauf, noch wer in der Kanzlei die Anfrage bearbeitet; diese Daten liegen in Tabellen, die nur die Kanzlei lesen darf. Fälschen können sie den KI-Vorschlag ebenso wenig: Triagen fügt nur `ki_dienst` ein, und nach einer Entscheidung niemand mehr. Zwei solche Lücken hat das Review während des Baus gefunden und geschlossen; sie stehen im [Review-Protokoll](docs/review-protokoll.md). In der Demo bildet der Speicher im Browser dieselben Regeln nach.

## Datenvertrag

Die Schnittstelle zwischen Web-App und API steht in einer Datei, [`openapi.yaml`](packages/contract/openapi.yaml). Daraus entstehen die TypeScript-Typen. Jede Route steht im Vertrag, und zu jeder Operation prüft ein Test die Antworten gegen den Vertrag. Bei jedem Pull Request vergleicht der CI-Job `contract` den Vertrag mit oasdiff gegen den Ziel-Branch und stoppt, wenn eine bestehende Schnittstelle bricht ([ADR 0002](docs/adr/0002-vertrag-zuerst.md)).

Zur Probe benennt ein Pull Request in den Zeilen der Eingangsliste das Pflichtfeld `betreff` in `titel` um, ändert sonst nur die erzeugten Typen, und die CI wird rot ([Pull Request #1](https://github.com/GhassanAbuKhaled/mandatseingang/pull/1), wird nie zusammengeführt): nicht nur oasdiff im Job `contract`, auch die Typen im Job `check` und die Vertragsprüfung der Antworten im Job `integration`. Lokal meldet `npm run contract:check -- main` für diese Änderung:

```text
1 changes: 1 error, 0 warning, 0 info
error	[response-required-property-removed] at /base/openapi.yaml
	in API GET /anfragen
		removed the required property `eintraege/items/betreff` from the response with the `200` status

✗ Vertragsprüfung: Breaking Changes gegenüber main (siehe oben). Bewusst gewollt? Dann neue API-Version statt Änderung.
```

Weil der Code das alte Feld weiter nutzt, werden auch Typprüfung und Tests rot (Jobs `check` und `integration`). Nicht jede Umbenennung wertet oasdiff als Bruch: Fällt ein optionales Antwortfeld weg, etwa `rechtsgebiet` in derselben Liste, meldet es nur einen Hinweis. Solche Änderungen fängt hier die Typprüfung der Web-App ab, weil sie das Feld liest.

## Aufgezeichnete KI-Antworten

Die Demo ruft keine KI live auf. Die Antworten zu den sieben Beispielanfragen wurden einmal am 20.12.2026 mit Claude (`claude-sonnet-5-5`) aufgezeichnet und werden abgespielt; die Anfrage zeigt dann „Aufgezeichnete KI-Antwort · Claude · 20.12.2026“. Neue Anfragen, die Sie in der Demo stellen, beantwortet ein regelbasierter Testmodus: Er ordnet nach Stichwörtern ein und übernimmt Daten aus dem Text, rechnet aber keine Fristen aus. Die Zeiten im Verlauf der Beispiele gehören zur fiktiven Vorgeschichte.

Die Aufnahmen liegen in [`aufnahmen.json`](apps/api/src/domain/aufnahmen.json). Ändern sich Prompt, Wissensbasis oder Beispiele, passen sie nicht mehr, und ein Test meldet das. `npm run aufnehmen` nimmt sie neu auf; das kostet echte API-Aufrufe und braucht `ANTHROPIC_API_KEY`.

## Demo vs. volles Setup

| Baustein  | Demo (im Browser)                                                        | Volles Setup (`npm run setup`, dann `npm run dev`)                                                                                                         |
| --------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Speicher  | im Browser (localStorage), „Demo zurücksetzen“ stellt alles wieder her   | Postgres über Supabase, RLS auf jeder Tabelle                                                                                                              |
| Anmeldung | Rollenwechsel ohne Passwort                                              | Supabase Auth mit drei Testkonten für die Rollen                                                                                                           |
| Rechte    | dieselbe Prüfung `can()` wie im Server, der Speicher bildet die RLS nach | `can()` im Server plus RLS in der Datenbank                                                                                                                |
| KI        | aufgezeichnete Claude-Antworten für die Beispiele, sonst der Testmodus   | wählbar über `AI_PROVIDER`: aufgezeichnet (nach `npm run setup`), Claude oder ein eigenes Modell über eine OpenAI-kompatible Schnittstelle, etwa in der EU |
| Suche     | Stichwortsuche (BM25) im Browser                                         | Stichwortsuche (BM25) im Server; Vektor- und Hybridsuche mit pgvector folgen                                                                               |
| API       | dieselbe Hono-App, im Browser ausgeführt                                 | Hono-Server mit Node                                                                                                                                       |
| „Heute“   | Stichtag 20.12.2026                                                      | Triage mit `STICHTAG` (lokal 2026-12-20), Anzeige mit dem echten Datum                                                                                     |

## Aus der Vorlage erzeugt

Dieses Repository ist ein Klon der Vorlage [prototyp-starter](https://github.com/GhassanAbuKhaled/prototyp-starter). Von dort stammen Login und Rollen, der Datenvertrag mit seiner Prüfung, KI-Schicht und Suche, CI mit Freigaben und Releases und die Regeln für KI-Werkzeuge in [AGENTS.md](AGENTS.md). Dazu kam vor allem der Fachteil: Anfragen und Triage, Wissensbasis, Entscheidungen, Trainingsdaten-Export und die Messung der Suche.

Die Vorlage bleibt als Remote `vorlage` eingetragen; ihre Änderungen kommen per Merge. In einem frischen Klon einmalig `git remote add vorlage https://github.com/GhassanAbuKhaled/prototyp-starter.git`, danach jedes Mal:

```bash
git fetch vorlage
git merge vorlage/main
```

Konflikte lösen, dann `npm run check`.

## Lokal starten

Voraussetzungen: Node 24.2 oder neuer (`.nvmrc`), Docker (für das lokale Supabase) und die [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started). Die Demo allein (`npm run dev:demo`) braucht nur Node.

1. `npm install`
2. `npm run setup` startet das lokale Supabase, spielt die Migrationen ein, legt die Benutzer an und spielt die sieben Beispielanfragen über die echte API ein. Der Befehl setzt die lokale Datenbank zurück.
3. `npm run dev` startet Web ([http://localhost:5173](http://localhost:5173)) und API (`http://127.0.0.1:3000`, nur lokal erreichbar).

`npm run setup` schreibt `.env.local` (API und Web, mit `STICHTAG`, `AI_PROVIDER=recorded` und einem zufälligen `KI_DIENST_PASSWORT`) und `.env.admin.local` (nur der geheime Supabase-Schlüssel, für die Seed-Skripte und die Integrationstests). Eigene Einträge wie `ANTHROPIC_API_KEY` bleiben in `.env.local` erhalten; ein geheimer Schlüssel in einer älteren `.env.local` wird entfernt, und das Setup meldet es. Beide Dateien sind git-ignoriert, die Vorlagen ohne echte Werte sind `.env.example` und `.env.admin.example`.

**Logins (nur lokal):** Passwort `Demo-Passwort-2026` für `mara@musterkanzlei.test` (Mandantin), `sven@musterkanzlei.test` (Sachbearbeitung) und `paula@musterkanzlei.test` (Partnerin). Sie gelten nur für das lokale Supabase; `scripts/seed-users.mjs` verweigert andere Adressen. Dazu kommen die fiktiven Absenderinnen und Absender der Beispiele (gleiches Passwort) und der technische Benutzer `ki-dienst@musterkanzlei.test`, über den die API jede Triage speichert.

## Befehle

| Befehl                                 | Wirkung                                                                    |
| -------------------------------------- | -------------------------------------------------------------------------- |
| `npm run setup`                        | lokal einrichten (Supabase, Migrationen, Benutzer, Beispiele, Env)         |
| `npm run seed:beispiele`               | die sieben Beispiele über die API einspielen (nur in eine leere Datenbank) |
| `npm run dev`                          | API (Port 3000) und Web (Port 5173) mit lokalem Supabase                   |
| `npm run dev:demo`                     | Demo ohne Server und ohne Supabase                                         |
| `npm run check`                        | Lint, Typen, Unit-Tests                                                    |
| `npm run test:integration`             | API und Datenbank gegen das lokale Supabase                                |
| `npm run test:e2e`                     | Playwright klickt die gebaute Demo durch                                   |
| `npm run contract:generate`            | Typen aus `openapi.yaml` erzeugen                                          |
| `npm run contract:check -- <ref>`      | Breaking Changes gegenüber einem Git-Stand (braucht Docker)                |
| `npm run build` / `npm run build:demo` | Web-App bauen / statische Demo bauen                                       |
| `npm run eval:suche`                   | Suchqualität auf `wissen/eval` messen (Hit@3, MRR)                         |
| `npm run aufnehmen`                    | Claude-Antworten der Beispiele neu aufnehmen (kostenpflichtig)             |
| `npm run screenshots`                  | die drei Bilder oben neu erzeugen                                          |
| `npm run format`                       | Prettier                                                                   |

## Bis zur Produktion fehlt

Ein Prototyp ist noch kein Produkt. Was vor dem Livegang fehlt, vom Mandatsgeheimnis bei KI-Anbietern über Konfliktprüfung und Fristenkontrolle bis zu Audit-Log und Backups, steht in der [Checkliste](docs/prototyp-zu-produktion.md).

## Aufbau

| Pfad                | Inhalt                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `packages/contract` | OpenAPI-Vertrag, erzeugte Typen, Validator                                                                   |
| `packages/auth`     | Rollen und `can()`                                                                                           |
| `packages/ai`       | KI-Anbieter, `generateChecked`, Suche (BM25; Vektor und hybrid vorbereitet, nicht angeschlossen), Auswertung |
| `apps/api`          | Hono-API, Fachlogik in `src/domain`, Speicher im Arbeitsspeicher (Demo) und in Supabase                      |
| `apps/web`          | React-App: Eingang, Anfrage, Mandantenportal, Wissensbasis, Messung, Über diese Demo                         |
| `supabase`          | Migrationen (Rollen, Tabellen mit RLS, Trigger), lokale Konfiguration (Ports 5543x)                          |
| `scripts`           | Setup, Benutzer, Beispiele, Aufnahmen, Suchmessung, Screenshots, Prüfungen                                   |
| `wissen`            | Wissensbasis und Testanfragen ([Quellen](wissen/QUELLEN.md))                                                 |
| `e2e`               | Playwright-Tests                                                                                             |
| `docs`              | Entscheidungen, Checkliste, Messung, Review-Protokoll                                                        |

## CI und Freigaben

Jobs in [`.github/workflows/ci.yml`](.github/workflows/ci.yml): `check`, `contract` (nur Pull Requests), `integration`, `e2e` und `secrets`, danach `pages-build`, `deploy` und `release`. Veröffentlicht wird nur nach Freigabe durch einen Menschen ([ADR 0004](docs/adr/0004-freigaben-und-releases.md)). Einmalig auf GitHub einzustellen (Details im Kopf der Workflow-Datei):

1. Settings → Pages → Source: „GitHub Actions“.
2. Settings → Environments → Umgebung `produktion` mit „Required reviewers“ (mindestens eine Person).
3. Settings → Secrets and variables → Actions → Variables → `PAGES_AKTIV` = `true`. Ohne sie laufen nur die Prüfungen.

## Weiterlesen

- [AGENTS.md](AGENTS.md): Regeln für KI-Werkzeuge und Menschen in diesem Repository
- Entscheidungen: [Login über Supabase](docs/adr/0001-login-ueber-supabase.md), [Vertrag zuerst](docs/adr/0002-vertrag-zuerst.md), [Prompting, RAG oder LoRA](docs/adr/0003-prompting-rag-oder-lora.md), [Freigaben und Releases](docs/adr/0004-freigaben-und-releases.md)
- [Messung der Suche](docs/messung-suche.md)
- [Review-Protokoll](docs/review-protokoll.md): was beim Bauen mit KI-Werkzeugen auffiel und wer es gefunden hat
