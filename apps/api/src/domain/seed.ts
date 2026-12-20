// Beispieldaten über die echte API: dieselben Routen, Rechte und Prüfungen wie im Betrieb. Die
// Browser-Demo nutzt das mit dem Memory-Store, Task 18 mit Supabase (gleiche Reihenfolge).
import { DEMO_USERS } from '../auth/demo-users.ts';
import { BEISPIELE } from './beispiele.ts';
import type { EntscheidungNeu } from './regeln.ts';

const idVon = (role: 'sachbearbeitung' | 'partner') => {
  const user = DEMO_USERS.find((u) => u.role === role);
  if (!user) throw new Error(`Kein Demo-Benutzer mit Rolle ${role}.`);
  return user.id;
};
const SVEN = idVon('sachbearbeitung');
const PAULA = idVon('partner');

export type SeedAktion = { schluessel: string; personId: string; zeit: string } & (
  { art: 'oeffnen' } | { art: 'entscheiden'; entscheidung: EntscheidungNeu }
);

/**
 * Was die Kanzlei nach dem Eingang schon getan hat, in zeitlicher Reihenfolge (Europe/Berlin):
 * zwischen dem Eingang der jeweiligen Anfrage und dem Stichtag (20.12.2026, 09:00 Uhr).
 * Wer entscheidet, hat die Anfrage vorher geöffnet – wie in der Oberfläche.
 */
export const SEED_AKTIONEN: readonly SeedAktion[] = [
  // Eingang Fr 11.12. 17:05 – Paula leitet am Montagmorgen an Sven weiter.
  {
    schluessel: 'gesellschaftervereinbarung',
    personId: PAULA,
    zeit: '2026-12-14T08:40:00+01:00',
    art: 'oeffnen',
  },
  {
    schluessel: 'gesellschaftervereinbarung',
    personId: PAULA,
    zeit: '2026-12-14T08:45:00+01:00',
    art: 'entscheiden',
    entscheidung: { aktion: 'weiterleiten', an: SVEN },
  },
  // Eingang Sa 12.12. 09:31 – Sven öffnet und nimmt am Montag an.
  {
    schluessel: 'netzanschluss',
    personId: SVEN,
    zeit: '2026-12-14T10:05:00+01:00',
    art: 'oeffnen',
  },
  {
    schluessel: 'netzanschluss',
    personId: SVEN,
    zeit: '2026-12-14T10:20:00+01:00',
    art: 'entscheiden',
    entscheidung: { aktion: 'annehmen' },
  },
  // Eingang Di 15.12. 14:20 – Sven öffnet am nächsten Morgen.
  { schluessel: 'netzentgelte', personId: SVEN, zeit: '2026-12-16T09:10:00+01:00', art: 'oeffnen' },
  // Eingang Fr 18.12. 16:40 – Sven öffnet noch am selben Abend.
  { schluessel: 'datenpanne', personId: SVEN, zeit: '2026-12-18T17:05:00+01:00', art: 'oeffnen' },
];

export interface SeedUmgebung {
  /** Schickt eine Anfrage an die App, z. B. `(req) => app.fetch(req)`. */
  fetch: (req: Request) => Response | Promise<Response>;
  /** Bearer-Token einer Person (Demo: `demo:<id>`, Supabase: Access Token nach der Anmeldung). */
  token: (personId: string) => string | Promise<string>;
  /**
   * Stellt die Uhr der App (`AppDeps.now`) auf den Zeitpunkt; am Ende `null` (wieder echte Zeit).
   * Ohne: Die App stempelt selbst (Supabase: Zeiten danach mit dem geheimen Schlüssel setzen).
   */
  uhr?: (zeit: Date | null) => void;
  /** Origin für die Request-URLs (Standard: `http://localhost`). */
  origin?: string;
}

export interface SeedAnfrage {
  schluessel: string;
  id: string;
  nummer: string;
  eingang: string;
}

/**
 * Legt die sieben Beispiele an – älteste zuerst, je als ihre Mandant:in über `createAnfrage`
 * (mit der Uhr auf dem Eingang, so folgen die Nummern dem Alter) – und führt dann
 * `SEED_AKTIONEN` aus. Rechtsgebiet, Dringlichkeit und Fristen sind, was die Triage wirklich
 * liefert. Wirft bei der ersten Antwort, die kein Erfolg ist.
 */
export async function seedBeispiele(env: SeedUmgebung): Promise<SeedAnfrage[]> {
  const origin = env.origin ?? 'http://localhost';
  const senden = async (personId: string, pfad: string, body?: unknown) => {
    const headers: Record<string, string> = {
      authorization: `Bearer ${await env.token(personId)}`,
    };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await env.fetch(
      new Request(`${origin}/api${pfad}`, {
        method: 'POST',
        headers,
        ...(body !== undefined && { body: JSON.stringify(body) }),
      }),
    );
    if (!res.ok) {
      throw new Error(`Seed: POST ${pfad} antwortete mit ${res.status}: ${await res.text()}`);
    }
    return (await res.json()) as { id: string; nummer: string };
  };

  const angelegt: SeedAnfrage[] = [];
  try {
    const nachEingang = [...BEISPIELE].sort(
      (a, b) => Date.parse(a.eingang) - Date.parse(b.eingang),
    );
    for (const b of nachEingang) {
      env.uhr?.(new Date(b.eingang));
      const { id, nummer } = await senden(b.mandantId, '/anfragen', {
        betreff: b.betreff,
        text: b.text,
        ...(b.unternehmen && { unternehmen: b.unternehmen }),
      });
      angelegt.push({ schluessel: b.schluessel, id, nummer, eingang: b.eingang });
    }
    for (const a of SEED_AKTIONEN) {
      const id = angelegt.find((x) => x.schluessel === a.schluessel)?.id;
      if (!id) throw new Error(`Seed: unbekanntes Beispiel „${a.schluessel}“.`);
      env.uhr?.(new Date(a.zeit));
      if (a.art === 'oeffnen') await senden(a.personId, `/anfragen/${id}/oeffnen`);
      else await senden(a.personId, `/anfragen/${id}/entscheidungen`, a.entscheidung);
    }
  } finally {
    env.uhr?.(null);
  }
  return angelegt;
}
