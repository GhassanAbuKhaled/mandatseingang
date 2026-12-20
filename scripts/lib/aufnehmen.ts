// Kern von scripts/aufnehmen.ts: nimmt die Claude-Antworten zu den Beispielanfragen auf. Der
// Anbieter wird übergeben, damit sich alles ohne Netz mit einem Fake testen lässt.
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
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
  /** Gesetzt, wenn ein unerwarteter Fehler den Lauf abbrach; bis dahin Erledigtes steht in `aufnahmen`. */
  abbruch?: string;
  /** `--aufraeumen` war gewünscht, wurde wegen eines Abbruchs aber nicht ausgeführt. */
  aufraeumenUebersprungen: boolean;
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
  /** Bestehende Einträge entfernen, die kein aktuelles Beispiel mehr anfragt. */
  aufraeumen?: boolean;
}): Promise<AufnahmeErgebnis> {
  const aufnahmen: Recordings = { ...opts.bestehend };
  const proBeispiel: BeispielErgebnis[] = [];
  const angefragt = new Set<string>();
  let abbruch: string | undefined;
  for (const b of BEISPIELE) {
    const rec = recordingWrapper(opts.ai);
    let e;
    try {
      e = await runTriage(
        { ai: rec.provider, retriever: opts.retriever, heute: opts.heute },
        { betreff: b.betreff, text: b.text, unternehmen: b.unternehmen },
      );
    } catch (error) {
      abbruch = `${b.schluessel}: ${error instanceof Error ? error.message : String(error)}`;
      break;
    }
    for (const k of Object.keys(rec.recordings)) angefragt.add(k);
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
  // Nach einem Abbruch kennen wir nicht alle angefragten Schlüssel: dann nichts löschen.
  const aufgeraeumt = Boolean(opts.aufraeumen) && abbruch === undefined;
  if (aufgeraeumt) {
    for (const k of Object.keys(aufnahmen)) if (!angefragt.has(k)) delete aufnahmen[k];
  }
  return {
    aufnahmen,
    proBeispiel,
    fehlgeschlagen: proBeispiel.filter((p) => !p.gueltig).length,
    aufraeumenUebersprungen: Boolean(opts.aufraeumen) && abbruch !== undefined,
    ...(abbruch !== undefined && { abbruch }),
  };
}

/** Liest die Aufnahmen; deutsche Fehlermeldung, wenn die Datei fehlt oder kein JSON-Objekt ist. */
export function leseAufnahmen(datei: string): Recordings {
  let daten: unknown;
  try {
    daten = JSON.parse(readFileSync(datei, 'utf8'));
  } catch (error) {
    throw new Error(
      `Die Aufnahmen in ${datei} sind nicht lesbar (fehlt oder kein gültiges JSON): ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  if (typeof daten !== 'object' || daten === null || Array.isArray(daten)) {
    throw new Error(`Die Aufnahmen in ${datei} müssen ein JSON-Objekt sein (leer: {}).`);
  }
  return daten as Recordings;
}

/** Schreibt mit sortierten Schlüsseln atomar: erst eine Temp-Datei im selben Ordner, dann umbenennen. */
export function schreibeAufnahmen(datei: string, aufnahmen: Recordings): void {
  const sortiert = Object.fromEntries(
    Object.entries(aufnahmen).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  const temp = join(dirname(datei), `.${basename(datei)}.${process.pid}.tmp`);
  writeFileSync(temp, `${JSON.stringify(sortiert, null, 2)}\n`);
  renameSync(temp, datei);
}

/**
 * Umhüllt `fetch` und summiert die Tokens, die die API in `usage` meldet. Liest dafür den ganzen
 * Antwortkörper (nur ohne Streaming geeignet; `ClaudeProvider` streamt nicht).
 */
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
