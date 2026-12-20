import { definePolicy } from './engine.ts';

// App-specific: edit this matrix for your prototype. Actions are "thema:aktion[:umfang]".
export const policy = definePolicy({
  'notiz:erstellen': ['mandant', 'sachbearbeitung', 'partner'],
  'notiz:lesen:eigene': ['mandant', 'sachbearbeitung', 'partner'],
  'notiz:lesen:alle': ['sachbearbeitung', 'partner'],
  'notiz:loeschen': ['partner'],
});

export type Action = (typeof policy.actions)[number];

export const can = policy.can;
