---
id: demo-modus
dokument: Vorlage prototyp-starter
titel: Demo-Modus
art: anleitung
---

Mit VITE_DEMO=true läuft die Web-App ohne Server und ohne Supabase: `npm run dev:demo` startet sie, `npm run build:demo` baut eine statische Fassung. Die API läuft dann im Browser mit einem Speicher-Store, der Zustand liegt im localStorage unter dem Schlüssel prototyp-demo-v1. Statt einer Anmeldung wechselt man die Rolle. Die KI antwortet im Demo-Modus mit dem Mock-Anbieter (ohne aufgezeichnete Antworten).
