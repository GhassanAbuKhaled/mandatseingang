// Trainingsdaten aus Entscheidungen (JSON Lines im Chat-Format, z. B. für ein LoRA-Feintuning).
import type { Aktion, AnfrageRow, EntscheidungRow } from './types.ts';

/** Systemnachricht der Trainingsbeispiele: die Klassifikationsaufgabe ohne Quellen und Fristen. */
export const KLASSIFIKATION_SYSTEM =
  'Sie ordnen neue Anfragen an die Musterkanzlei einem Rechtsgebiet und einer Dringlichkeit zu. ' +
  'Antworten Sie nur mit JSON mit den Feldern rechtsgebiet und dringlichkeit.';

/**
 * Diese Entscheidungen bestätigen eine Einordnung. `ablehnen` sagt über sie nichts aus, und
 * `weiterleiten` bestätigt keine: Der Server füllt die Werte dort aus dem KI-Vorschlag, die Person
 * hat sie nicht geprüft.
 */
export const MIT_EINORDNUNG: readonly Aktion[] = ['annehmen', 'korrigieren'];

/**
 * Taugt die Entscheidung als Trainingsbeispiel? Nur `annehmen` und `korrigieren`,
 * nur wenn zur Zeit der Entscheidung ein gültiger KI-Vorschlag vorlag (`vorher` gefüllt; ohne
 * gültigen Vorschlag ist `vorher` leer) und mit vollständiger Einordnung. Maßgeblich ist, was die
 * Person gesehen hat, nicht die heutige Triage.
 */
export function istTrainingsbeispiel(e: EntscheidungRow): boolean {
  return (
    MIT_EINORDNUNG.includes(e.aktion) &&
    e.vorher.rechtsgebiet !== null &&
    e.vorher.dringlichkeit !== null &&
    e.rechtsgebiet !== null &&
    e.dringlichkeit !== null
  );
}

/**
 * Eine Zeile (ohne Zeilenumbruch): Systemnachricht, Anfrage als Nutzernachricht, die endgültige
 * Einordnung der Kanzlei als Antwort; in `meta` der KI-Vorschlag zur Zeit der Entscheidung zum
 * Vergleich. Ohne Personen-Kennungen der Kanzlei (nur die Kennung der Anfrage); der Anfragetext steht im
 * Wortlaut da, nicht pseudonymisiert.
 */
export function toTrainingLine(anfrage: AnfrageRow, e: EntscheidungRow): string {
  if (!istTrainingsbeispiel(e)) {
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
      kiVorschlag: { rechtsgebiet: e.vorher.rechtsgebiet, dringlichkeit: e.vorher.dringlichkeit },
      entschiedenAm: e.erstelltAm,
    },
  });
}
