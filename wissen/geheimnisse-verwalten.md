---
id: geheimnisse-verwalten
dokument: Vorlage prototyp-starter
titel: Geheimnisse verwalten
art: anleitung
---

Schlüssel gehören nie in den Code. Lokal schreibt `npm run setup` die Datei .env.local für API und Web; der geheime Supabase-Schlüssel steht getrennt in .env.admin.local und dient nur den Seed-Skripten und Integrationstests, nie der API oder dem Browser. Beide Dateien sind nicht im Git. In der CI kommen Werte aus GitHub Secrets. Die Vorlage .env.example nennt alle Variablen ohne echte Werte.
