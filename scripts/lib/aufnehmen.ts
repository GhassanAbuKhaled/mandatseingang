// Kern von scripts/aufnehmen.ts: nimmt die Claude-Antworten zu den Beispielanfragen auf. Der
// Anbieter wird übergeben, damit sich alles ohne Netz mit einem Fake testen lässt.
import { writeFileSync } from 'node:fs';
import { recordingWrapper, type AiProvider, type Recordings, type Retriever } from '@plattform/ai';
import { BEISPIELE } from '../../apps/api/src/domain/beispiele.ts';
import { runTriage } from '../../apps/api/src/domain/triage.ts';

export interface BeispielErgebnis {
  schluessel: string;
  gueltig: boolean;
  versuche: number;
  rechtsgebiet?: string;
  dringlichkeit?: string;
  fehler?: string[];
}

export interface AufnahmeErgebnis {
  /** Bestehende plus neue Aufnahmen (neue gewinnen bei gleichem Schlüssel). */
  aufnahmen: Recordings;
  proBeispiel: BeispielErgebnis[];
  fehlgeschlagen: number;
}

/**
 * Lässt jedes Beispiel über `runTriage` laufen und merkt sich alle Anfragen und Antworten
 * (auch die Wiederholung nach einem ersten ungültigen Versuch). Aufnahmen eines Beispiels, das
 * auch im zweiten Versuch scheitert, werden verworfen.
 */
export async function nimmAuf(opts: {
  ai: AiProvider;
  retriever: Retriever;
  heute: Date;
  bestehend: Recordings;
}): Promise<AufnahmeErgebnis> {
  const aufnahmen: Recordings = { ...opts.bestehend };
  const proBeispiel: BeispielErgebnis[] = [];
  for (const b of BEISPIELE) {
    const rec = recordingWrapper(opts.ai);
    const e = await runTriage(
      { ai: rec.provider, retriever: opts.retriever, heute: opts.heute },
      { betreff: b.betreff, text: b.text, unternehmen: b.unternehmen },
    );
    if (e.gueltig) {
      Object.assign(aufnahmen, rec.recordings);
      proBeispiel.push({
        schluessel: b.schluessel,
        gueltig: true,
        versuche: e.versuche,
        rechtsgebiet: e.antwort.rechtsgebiet,
        dringlichkeit: e.antwort.dringlichkeit,
      });
    } else {
      proBeispiel.push({
        schluessel: b.schluessel,
        gueltig: false,
        versuche: e.versuche,
        fehler: e.fehler,
      });
    }
  }
  return {
    aufnahmen,
    proBeispiel,
    fehlgeschlagen: proBeispiel.filter((p) => !p.gueltig).length,
  };
}

export function schreibeAufnahmen(datei: string, aufnahmen: Recordings): void {
  writeFileSync(datei, `${JSON.stringify(aufnahmen, null, 2)}\n`);
}

/** Umhüllt `fetch` und summiert die Tokens, die die API in `usage` meldet. */
export function zaehleVerbrauch(basis: typeof fetch = fetch) {
  const summe = { anfragen: 0, eingabe: 0, ausgabe: 0 };
  const umhuellt = (async (...args: Parameters<typeof fetch>) => {
    const res = await basis(...args);
    summe.anfragen += 1;
    try {
      const body = (await res.clone().json()) as {
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      summe.eingabe += body.usage?.input_tokens ?? 0;
      summe.ausgabe += body.usage?.output_tokens ?? 0;
    } catch {
      // Keine JSON-Antwort (Fehlerseite o. Ä.): nichts zu zählen.
    }
    return res;
  }) as typeof fetch;
  return { fetch: umhuellt, summe: () => ({ ...summe }) };
}
