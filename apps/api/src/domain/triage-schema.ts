import { z } from 'zod';
import { DRINGLICHKEITEN, RECHTSGEBIETE } from './types.ts';

// Für strukturierte Ausgabe (strict): jedes Feld ist Pflicht, „fehlt“ heißt `null`. Grenzen, die
// die Anbieter nicht kennen, prüft `generateChecked` danach mit zod.
export const triageAntwortSchema = z.object({
  rechtsgebiet: z.enum(RECHTSGEBIETE),
  dringlichkeit: z.enum(DRINGLICHKEITEN),
  dringlichkeitGrund: z.string().min(1).max(300),
  zusammenfassung: z.string().min(1).max(600),
  fristen: z
    .array(
      z.object({
        beschreibung: z.string().min(1),
        kurz: z.string().min(1).max(40),
        // `format: date` nur als Hinweis an das Modell; ob es das Datum im Kalender gibt, prüft
        // `pruefeTriage` (deutsche Fehlermeldung für den zweiten Versuch).
        datum: z
          .string()
          .meta({
            format: 'date',
            description: 'JJJJ-MM-TT, null wenn es von offenen Fragen abhängt',
          })
          .nullable(),
        zitat: z.string().min(1),
        quelleId: z.string().nullable(),
      }),
    )
    .max(5),
  offeneFragen: z.array(z.string().min(1)).max(5),
  quellen: z.array(z.string()).max(5),
});

export type TriageAntwort = z.infer<typeof triageAntwortSchema>;

// Gespeicherte Form der Triage (Memory-Store, Supabase): Was beim Lesen nicht passt, gilt als
// beschädigt statt später in einer Route zu scheitern.

/** Treffer der Suche (`Hit` aus @plattform/ai). */
export const trefferSchema = z.object({
  passage: z.object({
    id: z.string().min(1),
    dokument: z.string(),
    titel: z.string(),
    abschnitt: z.string().optional(),
    art: z.string(),
    text: z.string(),
    quelleUrl: z.string().optional(),
  }),
  score: z.number(),
  rank: z.number().int().min(1),
  method: z.enum(['bm25', 'vektor', 'hybrid']),
  matchedTerms: z.array(z.string()),
  ranks: z.object({ bm25: z.number().int().optional(), vektor: z.number().int().optional() }),
});

const anzahl = z.number().int().min(0);

/** Ergebnis der Prüfungen (`Triage.pruefungen` im Vertrag). */
export const pruefungenSchema = z.object({
  formatGueltig: z.boolean(),
  zitate: z.object({ woertlich: anzahl, gesamt: anzahl }),
  quellen: z.object({ ausSuche: anzahl, gesamt: anzahl }),
});
