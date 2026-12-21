import { definePolicy } from './engine.ts';
import type { Role } from './roles.ts';

// Rechte-Matrix des Mandatseingangs. Actions are "thema:aktion[:umfang]".
const sachbearbeitung: readonly Role[] = ['sachbearbeitung', 'partner'];

export const policy = definePolicy({
  'anfrage:erstellen': ['mandant'],
  'anfrage:lesen:eigene': ['mandant'],
  'anfrage:lesen:alle': sachbearbeitung,
  // Öffnen setzt `neu → in_pruefung` und schreibt den Verlauf: ein Schreibzugriff, deshalb eigene Aktion.
  'anfrage:oeffnen': sachbearbeitung,
  'triage:lesen': sachbearbeitung,
  'triage:neu_starten': sachbearbeitung,
  'entscheidung:treffen': sachbearbeitung,
  'entscheidung:weiterleiten': ['partner'],
  'training:exportieren': ['partner'],
  'personen:lesen': ['partner'],
});

export type Action = (typeof policy.actions)[number];

export const can = policy.can;
