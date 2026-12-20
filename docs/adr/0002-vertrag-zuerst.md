# 0002: Vertrag zuerst

Status: angenommen

## Kontext

KI-Werkzeuge schreiben schnell Code, der zueinander nicht passt: Die Web-App erwartet ein Feld, die API liefert ein anderes. Solche Fehler fallen spät auf. Außerdem soll ein Mensch eine Schnittstellenänderung in einer Datei prüfen können, nicht in dreißig.

## Entscheidung

- `packages/contract/openapi.yaml` ist die einzige Quelle für Pfade, Anfragen und Antworten.
- `npm run contract:generate` erzeugt daraus die TypeScript-Typen und die Spezifikation für den Validator. Die erzeugten Dateien liegen im Repository; die CI stoppt, wenn sie nicht zum Vertrag passen.
- Die API validiert Anfragen gegen den Vertrag und antwortet bei Fehlern mit einem Problem-Objekt.
- Jede Vertrags-Operation braucht einen Test mit `expectContract`; sonst schlägt der Testlauf fehl.
- Bei Pull Requests vergleicht `npm run contract:check -- <ref>` (oasdiff, braucht Docker) den Vertrag mit dem Ziel-Branch und stoppt bei Breaking Changes.

## Folgen

- Eine neue Route beginnt immer im Vertrag, dann Generator, dann Code und Tests.
- Die Reihenfolge ist für KI-Werkzeuge eindeutig und steht in `AGENTS.md`.
- Der Vertrag ist ein zusätzlicher Schritt pro Änderung; das ist gewollt.
- Ein bewusster Breaking Change lässt die Vertragsprüfung rot werden und braucht eine Entscheidung eines Menschen.

## Alternativen

- **Typen im Code definieren (z. B. tRPC):** weniger Schritte, aber kein Vertrag für Dritte und keine automatische Prüfung auf Breaking Changes. Verworfen.
- **Vertrag aus dem Code erzeugen:** der Code wäre die Quelle, ein KI-Werkzeug könnte die Schnittstelle unbemerkt ändern. Verworfen.
