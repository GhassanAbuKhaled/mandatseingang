// Trainingsdaten aus Entscheidungen (JSON Lines im Chat-Format, z. B. für ein LoRA-Feintuning).
import type { Aktion, AnfrageRow, EntscheidungRow, TriageRow } from './types.ts';

/** Systemnachricht der Trainingsbeispiele: die Klassifikationsaufgabe ohne Quellen und Fristen. */
export const KLASSIFIKATION_SYSTEM =
  'Sie ordnen neue Anfragen an die Musterkanzlei einem Rechtsgebiet und einer Dringlichkeit zu. ' +
  'Antworten Sie nur mit JSON mit den Feldern rechtsgebiet und dringlichkeit.';

/** Diese Entscheidungen legen eine Einordnung fest; `ablehnen` sagt über sie nichts aus. */
const MIT_EINORDNUNG: readonly Aktion[] = ['annehmen', 'korrigieren', 'weiterleiten'];

/**
 * Taugt die Entscheidung als Trainingsbeispiel? Nur `annehmen`, `korrigieren` und `weiterleiten`,
 * nur mit gültigem KI-Vorschlag (Vergleich Vorher/Nachher) und vollständiger Einordnung.
 */
export function istTrainingsbeispiel(
  triage: TriageRow | null,
  e: EntscheidungRow,
): triage is TriageRow & { gueltig: true } {
  return (
    MIT_EINORDNUNG.includes(e.aktion) &&
    triage?.gueltig === true &&
    e.rechtsgebiet !== null &&
    e.dringlichkeit !== null
  );
}

/**
 * Eine Zeile (ohne Zeilenumbruch): Systemnachricht, Anfrage als Nutzernachricht, die endgültige
 * Einordnung der Kanzlei als Antwort; in `meta` der KI-Vorschlag zum Vergleich. Pseudonymisiert:
 * keine Personen-Kennungen oder Namen der Kanzlei, nur die Kennung der Anfrage.
 */
export function toTrainingLine(anfrage: AnfrageRow, triage: TriageRow, e: EntscheidungRow): string {
  if (!istTrainingsbeispiel(triage, e)) {
    throw new Error(`Entscheidung ${e.id} taugt nicht als Trainingsbeispiel.`);
  }
  return JSON.stringify({
    messages: [
      { role: 'system', content: KLASSIFIKATION_SYSTEM },
      { role: 'user', content: `Betreff: ${anfrage.betreff}\n\n${anfrage.text}` },
      {
        role: 'assistant',
        content: JSON.stringify({ rechtsgebiet: e.rechtsgebiet, dringlichkeit: e.dringlichkeit }),
      },
    ],
    meta: {
      anfrageId: anfrage.id,
      aktion: e.aktion,
      kiVorschlag: {
        rechtsgebiet: triage.antwort.rechtsgebiet,
        dringlichkeit: triage.antwort.dringlichkeit,
      },
      entschiedenAm: e.erstelltAm,
    },
  });
}
