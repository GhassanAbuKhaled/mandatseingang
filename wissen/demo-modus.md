---
id: demo-modus
dokument: Vorlage prototyp-starter
titel: Demo-Modus
art: anleitung
---

Mit VITE_DEMO=true läuft die Web-App ohne Server und ohne Supabase: `npm run dev:demo` startet sie, `npm run build:demo` baut eine statische Fassung. Die API läuft dann im Browser mit einem Speicher-Store, der Zustand liegt im localStorage unter dem Schlüssel prototyp-demo-v1:<Basis-Pfad> (lokal prototyp-demo-v1:/), damit sich zwei Demos auf derselben Adresse nicht vermischen. Statt einer Anmeldung wechselt man die Rolle. Die KI nutzt im Demo-Modus den Anbieter recorded: aufgezeichnete Antworten, sonst regelbasierter Mock (in der Vorlage ohne Aufzeichnungen).
