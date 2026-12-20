---
id: rolle-hinzufuegen
dokument: Vorlage prototyp-starter
titel: Rolle hinzufügen
art: anleitung
---

Die Rollen stehen in packages/auth/src/roles.ts (mandant, sachbearbeitung, partner). Welche Rolle welche Aktion darf, legt die Matrix in packages/auth/src/policy.ts fest. Zusätzlich prüft die Datenbank dieselbe Rolle über Row Level Security: Die Policies lesen sie aus app_metadata.role des Tokens. Eine neue Rolle braucht deshalb beides, den Eintrag in der Policy-Matrix und eine passende Migration für die RLS-Policies.
