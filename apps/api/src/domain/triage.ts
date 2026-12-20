import {
  generateChecked,
  type AiProvider,
  type Hit,
  type ProviderAnswer,
  type Retriever,
} from '@plattform/ai';
import { buildPrompt, type AnfrageEingabe } from './prompt.ts';
import { pruefeTriage, zaehlePruefungen, type Pruefungen } from './pruefung.ts';
import { triageAntwortSchema, type TriageAntwort } from './triage-schema.ts';

type Herkunft = ProviderAnswer['source'];

export type TriageErgebnis =
  | {
      gueltig: true;
      antwort: TriageAntwort;
      treffer: Hit[];
      modell: string;
      herkunft: Herkunft;
      aufgezeichnetAm?: string;
      versuche: number;
      pruefungen: Pruefungen;
    }
  | {
      gueltig: false;
      fehler: string[];
      treffer: Hit[];
      modell?: string;
      herkunft?: Herkunft;
      versuche: number;
      /** Aus der letzten schema-gültigen Antwort, sonst alles 0 und `formatGueltig: false`. */
      pruefungen: Pruefungen;
    };

export interface TriageDeps {
  ai: AiProvider;
  retriever: Retriever;
  heute: Date;
}

/**
 * Triage einer Anfrage: Quellen suchen (Betreff + Text, k = 5), Prompt bauen, über
 * `generateChecked` fragen (zod-Schema + `pruefeTriage`, ein zweiter Versuch mit den Fehlern).
 * Ein ungültiges Ergebnis ist ein normales Ergebnis (`gueltig: false`), keine Ausnahme.
 */
export async function runTriage(
  deps: TriageDeps,
  anfrage: AnfrageEingabe,
): Promise<TriageErgebnis> {
  const treffer = await deps.retriever.retrieve(`${anfrage.betreff}\n${anfrage.text}`, 5);
  const ctx = { text: anfrage.text, trefferIds: treffer.map((t) => t.passage.id) };
  const ergebnis = await generateChecked(
    deps.ai,
    {
      ...buildPrompt(anfrage, treffer, deps.heute),
      schemaName: 'triage',
      schema: triageAntwortSchema,
      temperature: 0,
    },
    (antwort) => pruefeTriage(antwort, ctx),
  );

  if (ergebnis.ok) {
    return {
      gueltig: true,
      antwort: ergebnis.value,
      treffer,
      modell: ergebnis.model,
      herkunft: ergebnis.source,
      ...(ergebnis.recordedAt !== undefined && { aufgezeichnetAm: ergebnis.recordedAt }),
      versuche: ergebnis.attempts,
      pruefungen: zaehlePruefungen(ergebnis.value, ctx),
    };
  }
  return {
    gueltig: false,
    fehler: ergebnis.errors,
    treffer,
    ...(ergebnis.model !== undefined && { modell: ergebnis.model }),
    ...(ergebnis.source !== undefined && { herkunft: ergebnis.source }),
    versuche: ergebnis.attempts,
    pruefungen: zaehlePruefungen(ergebnis.lastValue ?? null, ctx),
  };
}
