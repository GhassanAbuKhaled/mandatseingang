---
id: route-anlegen
dokument: Vorlage prototyp-starter
titel: Neue Route anlegen
art: anleitung
---

Eine neue API-Route beginnt im Vertrag: Operation, Pfad und Schemas stehen in packages/contract/openapi.yaml. Danach `npm run contract:generate` ausführen, damit die Typen entstehen. Die Route selbst kommt als Datei in apps/api/src/routes/ und wird in der App registriert. Eine Operation ohne Test lässt den Testlauf fehlschlagen, weil jede Vertrags-Operation per expectContract geprüft werden muss. Ebenso schlägt er fehl, wenn eine Route der App keinen Eintrag im Vertrag hat (apps/api/test/contract-routes.test.ts).
