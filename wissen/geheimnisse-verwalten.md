---
id: geheimnisse-verwalten
dokument: Vorlage prototyp-starter
titel: Geheimnisse verwalten
art: anleitung
---

Schlüssel gehören nie in den Code. Lokal schreibt `npm run setup` die Datei .env.local für API und Web; der geheime Supabase-Schlüssel steht getrennt in .env.admin.local und dient nur den Seed-Skripten und Integrationstests, nie der API oder dem Browser. Beide Dateien sind nicht im Git. Für eine CI gehören Werte in die verschlüsselten Secrets des Anbieters, nie ins Repository. Die Vorlagen .env.example und .env.admin.example (nur der geheime Schlüssel) nennen alle Variablen ohne echte Werte.
