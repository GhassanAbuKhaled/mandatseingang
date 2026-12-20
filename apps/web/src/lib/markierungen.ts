import {
  MIN_ZITAT,
  normalize,
  sanitizeForPrompt,
  vergleichstext,
  zitatPosition,
} from 'api/browser';

export interface Markierung {
  /** Position im Originaltext (UTF-16), `end` exklusiv. */
  start: number;
  end: number;
  /** Der markierte Ausschnitt im Originaltext. */
  zitat: string;
}

interface Bereich {
  start: number;
  end: number;
}

/**
 * Vergleichsform des Texts wie in der Prüfung (`vergleichstext`), dazu für jedes ihrer Zeichen der
 * Bereich im Originaltext. Zeichen für Zeichen: ‹ › statt < > und `normalize` je Zeichen (mit
 * seinen kombinierenden Zeichen), Leerraum-Folgen werden zu einem Leerzeichen, außen getrimmt.
 */
function vergleichsIndex(text: string): { form: string; bereiche: Bereich[] } {
  let form = '';
  const bereiche: Bereich[] = [];
  for (const m of text.matchAll(/\s|\P{M}\p{M}*|\p{M}+/gu)) {
    const start = m.index;
    const end = start + m[0].length;
    if (/^\s$/u.test(m[0])) {
      const letzter = bereiche.at(-1);
      if (form.endsWith(' ') && letzter) letzter.end = end;
      else {
        form += ' ';
        bereiche.push({ start, end });
      }
      continue;
    }
    const teil = normalize(sanitizeForPrompt(m[0]));
    form += teil;
    for (let i = 0; i < teil.length; i++) bereiche.push({ start, end });
  }
  // Außen trimmen wie `normalize`.
  if (form.startsWith(' ')) {
    form = form.slice(1);
    bereiche.shift();
  }
  if (form.endsWith(' ')) {
    form = form.slice(0, -1);
    bereiche.pop();
  }
  return { form, bereiche };
}

/**
 * Wo stehen die Zitate der KI im Anfragetext? Dieselbe Regel wie die Prüfung im Server: Vergleich
 * nach `normalize` (Leerraum, Anführungszeichen, Striche), mindestens 8 Zeichen, nicht mitten in
 * einem Wort; markiert wird das erste solche Vorkommen. Überlappende oder aneinandergrenzende
 * Stellen werden zusammengefasst; Ergebnis sortiert.
 */
export function findeMarkierungen(text: string, zitate: readonly string[]): Markierung[] {
  const { form, bereiche } = vergleichsIndex(text);
  // Sicherheitsnetz für exotische Unicode-Fälle: Weicht die Zeichen-für-Zeichen-Form von der
  // Prüfung ab, lieber nichts markieren als an der falschen Stelle.
  if (form !== vergleichstext(text)) return [];

  const gefunden: Bereich[] = [];
  for (const zitat of zitate) {
    const z = vergleichstext(zitat);
    if ([...z].length < MIN_ZITAT) continue;
    const i = zitatPosition(z, form);
    if (i === -1) continue;
    gefunden.push({ start: bereiche[i]!.start, end: bereiche[i + z.length - 1]!.end });
  }

  gefunden.sort((a, b) => a.start - b.start || a.end - b.end);
  const zusammen: Bereich[] = [];
  for (const b of gefunden) {
    const letzter = zusammen.at(-1);
    if (letzter && b.start <= letzter.end) letzter.end = Math.max(letzter.end, b.end);
    else zusammen.push({ ...b });
  }
  return zusammen.map((b) => ({ ...b, zitat: text.slice(b.start, b.end) }));
}
