# 0004: Freigaben und Releases

Status: angenommen

## Kontext

KI-Werkzeuge können Code zusammenführen, der grün ist, aber nicht gewollt. Eine Veröffentlichung soll deshalb nie allein durch einen Push entstehen. Gleichzeitig muss nachvollziehbar sein, welcher Stand live ist.

## Entscheidung

Die CI (`.github/workflows/ci.yml`) trennt Prüfen und Veröffentlichen:

- **Prüfungen** (`check`, `contract`, `integration`, `e2e`, `secrets`) laufen bei Push auf `main` und bei Pull Requests (`contract` nur dort).
- **Bauen** (`pages-build`): nur bei Push auf `main`, nur mit der Repository-Variable `PAGES_AKTIV=true` und nur, wenn alle Prüfungen grün sind. Die Version hat die Form `vJJJJ.MM.TT-<Lauf>`.
- **Veröffentlichen** (`deploy`) läuft in der GitHub-Umgebung `produktion`. Dort sind „Required reviewers“ eingetragen: Ohne Freigabe dieser Person wird nichts veröffentlicht.
- **Release** (`release`): nach erfolgreicher Veröffentlichung legt die CI Tag und GitHub-Release an. Der Text besteht aus den Commit-Titeln seit dem letzten Release.

Die einmaligen Einstellungen auf GitHub (Pages-Quelle, Umgebung, Variable, Branch-Schutz) stehen im Kopf der Workflow-Datei. Der Workflow ändert sie nicht selbst.

## Folgen

- Eine Veröffentlichung braucht immer einen Menschen, auch wenn eine KI den Pull Request geschrieben hat.
- Jeder Live-Stand hat einen Tag und lässt sich auf einen Commit zurückführen.
- Ohne die Einstellungen laufen nur die Prüfungen; das ist der sichere Standard.
- Die Freigabe ersetzt kein Code-Review: Änderungen an Login, Rechten, RLS, Migrationen, Datenexport, KI-Prompts und Abhängigkeiten prüft ein Mensch vor dem Zusammenführen (siehe `AGENTS.md`).

## Alternativen

- **Automatisch bei grüner CI veröffentlichen:** schneller, aber ohne menschliche Schranke. Verworfen.
- **Manuell von Hand veröffentlichen:** nicht nachvollziehbar und fehleranfällig. Verworfen.
