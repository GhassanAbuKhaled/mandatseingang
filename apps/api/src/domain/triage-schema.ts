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
