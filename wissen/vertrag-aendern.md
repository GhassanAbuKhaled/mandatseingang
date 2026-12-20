---
id: vertrag-aendern
dokument: Vorlage prototyp-starter
titel: Vertrag ändern
art: anleitung
---

Der API-Vertrag ist die einzige Quelle für Anfragen und Antworten: packages/contract/openapi.yaml. Nach jeder Änderung `npm run contract:generate` ausführen. Der Validator der API und die TypeScript-Typen der Web-App folgen dem Vertrag automatisch. Anfragen mit ungültigem Body weist die API mit einem Problem-Objekt (Status 400) ab.
