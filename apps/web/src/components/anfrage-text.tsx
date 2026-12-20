import { findeMarkierungen, type Markierung } from '../lib/markierungen.ts';

interface Stueck {
  text: string;
  markiert: boolean;
}

/** Zerlegt den Text in Absätze (Leerzeile) und jeden Absatz in markierte und normale Stücke. */
function absaetze(text: string, markierungen: readonly Markierung[]): Stueck[][] {
  const grenzen: { start: number; end: number }[] = [];
  let start = 0;
  for (const m of text.matchAll(/\n[^\S\n]*\n\s*/g)) {
    grenzen.push({ start, end: m.index });
    start = m.index + m[0].length;
  }
  grenzen.push({ start, end: text.length });

  return grenzen
    .map(({ start: a, end: e }) => {
      const stuecke: Stueck[] = [];
      let pos = a;
      for (const m of markierungen) {
        const ms = Math.max(m.start, a);
        const me = Math.min(m.end, e);
        if (ms >= me) continue;
        if (ms > pos) stuecke.push({ text: text.slice(pos, ms), markiert: false });
        stuecke.push({ text: text.slice(ms, me), markiert: true });
        pos = me;
      }
      if (pos < e) stuecke.push({ text: text.slice(pos, e), markiert: false });
      return stuecke;
    })
    .filter((stuecke) => stuecke.some((s) => s.text.trim()));
}

/**
 * Anfragetext als reiner Text (Zeilenumbrüche bleiben), Stellen, die der KI-Vorschlag wörtlich
 * zitiert, als `<mark>`. React setzt den Text als Text: HTML in der Anfrage wird nie zu Elementen.
 */
export function AnfrageText({ text, zitate }: { text: string; zitate: readonly string[] }) {
  const markierungen = findeMarkierungen(text, zitate);
  return (
    <div className="flex flex-col gap-2.5 text-base leading-[1.7] text-ink-2">
      {absaetze(text, markierungen).map((stuecke, i) => (
        <p key={i} className="m-0 whitespace-pre-line">
          {stuecke.map((s, j) =>
            s.markiert ? (
              <mark key={j} className="zitat">
                {s.text}
              </mark>
            ) : (
              s.text
            ),
          )}
        </p>
      ))}
    </div>
  );
}
