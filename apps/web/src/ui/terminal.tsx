export interface TerminalZeile {
  /** befehl: `$ …`, ok: `✓ …`, hinweis: gedimmt und eingerückt, ausgabe: normaler Text */
  art: 'befehl' | 'ok' | 'hinweis' | 'ausgabe';
  text: string;
}

const FARBE: Record<TerminalZeile['art'], string> = {
  befehl: '',
  ok: 'text-terminal-ok',
  hinweis: 'text-terminal-dim',
  ausgabe: '',
};

/** Dunkle Terminal-Box mit echtem Text (für Screenreader lesbar). */
export function Terminal({
  titel,
  zeilen,
  className = '',
}: {
  /** Unsichtbare Beschriftung, z. B. „Terminal: npm run setup und npm run dev“ */
  titel: string;
  zeilen: readonly TerminalZeile[];
  className?: string;
}) {
  return (
    <figure
      className={`m-0 min-w-0 rounded-tile bg-terminal px-5 py-[18px] font-mono text-[13px] leading-[1.75] text-terminal-text ${className}`}
    >
      <figcaption className="sr-only">{titel}</figcaption>
      <div aria-hidden="true" className="mb-2.5 flex gap-1.5">
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-2.5 rounded-full bg-terminal-dot" />
        ))}
      </div>
      <pre className="m-0 font-mono break-words whitespace-pre-wrap">
        {zeilen.map((zeile, i) => (
          <span
            key={i}
            className={`block ${FARBE[zeile.art]} ${zeile.art === 'befehl' && i > 0 ? 'mt-1.5' : ''}`}
          >
            {zeile.art === 'befehl' && (
              <>
                <span className="text-signal">$</span>{' '}
              </>
            )}
            {zeile.art === 'ok' && '✓ '}
            {zeile.art === 'hinweis' && '  '}
            {zeile.text}
          </span>
        ))}
      </pre>
    </figure>
  );
}
