# AGENTS.md – Regeln für KI-Werkzeuge und Menschen

Mandatseingang: Prototyp der Musterkanzlei, aus der Vorlage prototyp-starter erzeugt. Lesen Sie diese Datei, bevor Sie Code ändern.

## Karte

- `packages/contract` – `openapi.yaml` (einzige Quelle), erzeugte Typen, Validator
- `packages/auth` – Rollen und `can()` (Rechte-Matrix des Mandatseingangs, `policy.ts`)
- `packages/ai` – Anbieter (mock, recorded, Claude, OpenAI-kompatibel), `generateChecked`, Suche (BM25, Vektor, hybrid), `evaluate`
- `apps/api` – Hono-API (Anfragen, Triage, Entscheidungen, Personen, Trainingsexport), Fachlogik in `src/domain/`, Speicher: `store/memory.ts` (Demo, spiegelt die RLS) und `store/supabase.ts` (mit dem JWT der Person, RLS greift)
- `apps/web` – React-App: Eingang, Anfrage im Detail (Zitate, Quellen, Entscheidung), Mandantenportal, Wissensbasis, Messung, Über diese Demo; Anmeldeseite, Demo-Modus. Zugriff je Seite über `can()` (`src/shell/zugriff.tsx`), Beschriftungen in `src/lib/labels.ts`, Links in `src/lib/links.ts`
- `supabase/migrations` – Schema, Rollen, RLS, Trigger (Status, Verlauf, Sperren gegen Wettläufe)
- `scripts/` – Setup, Benutzer (`seed-users.mjs`), Beispiele (`seed-beispiele.ts`), Prüfungen; `.github/workflows/ci.yml` – CI und Freigaben
- `docs/` – Entscheidungen (`docs/adr`), Produktions-Checkliste, Review-Protokoll

## Befehle

- `npm run setup` – lokal einrichten (setzt die lokale Datenbank zurück, spielt die Beispiele ein)
- `npm run dev` – API (3000) und Web (5173); `npm run dev:demo` – Demo ohne Server
- `npm run check` – Lint, Typen, Unit-Tests (vor jedem Commit)
- `npm run test:integration` – gegen lokales Supabase; `npm run test:e2e` – Playwright auf der Demo
- `npm run contract:generate` – Typen aus `openapi.yaml`; `npm run contract:check -- <ref>` – Breaking Changes (Docker)
- `npm run build:demo` – statische Demo; `npm run eval:suche` – Suchqualität messen

## Regeln

1. Vertrag zuerst: `packages/contract/openapi.yaml` ändern → `npm run contract:generate` → Code.
2. Jede Änderung kommt mit Tests.
3. Vor jedem Commit läuft `npm run check` grün.
4. Keine Geheimnisse einchecken – nur in `.env.local` / `.env.admin.local` (git-ignoriert) oder in den Secrets des CI-Anbieters.
5. `can()` und RLS niemals abschwächen.
6. Neue Tabelle = RLS + Policy + Integrationstest.
7. KI-Antworten immer über `generateChecked`, nie den Anbieter direkt aufrufen.
8. Prototyp ≠ Produktion: vor dem Livegang die [Checkliste](docs/prototyp-zu-produktion.md) abarbeiten.

## Prüft immer ein Mensch

Login, Rollen/Rechte, RLS und Migrationen, Datenexport, KI-Prompts, neue Abhängigkeiten. Solche Änderungen nie ohne Review zusammenführen; im Pull Request ausdrücklich nennen.

## Hinweise

- Der geheime Supabase-Schlüssel (`.env.admin.local`) gehört nur in die Seed-Skripte (`seed-users.mjs`, `seed-beispiele.ts`) und die Integrationstests, nie in API oder Browser. Jede Triage schreibt die API als technischer Benutzer `ki_dienst` (nur Triagen einfügen, Passwort `KI_DIENST_PASSWORT`).
- Jede Route braucht eine Operation im Vertrag, jede Vertrags-Operation eine Route und einen Test mit `expectContract`, sonst schlägt der Testlauf fehl.
- `apps/api/src/index.ts` läuft in der Demo im Browser: dort kein `node:`-Import und kein supabase-js (ein Test prüft das).
- Gründe der Entscheidungen: [docs/adr](docs/adr/0002-vertrag-zuerst.md).
