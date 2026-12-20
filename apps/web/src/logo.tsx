/**
 * Marke des Mandatseingangs: grünes Quadrat mit drei Zeilen und einem bernsteinfarbenen Punkt;
 * `hell` für dunklen Grund (helles Quadrat, grüne Zeilen).
 */
export function MandatseingangLogo({
  groesse = 34,
  hell = false,
}: {
  groesse?: number;
  hell?: boolean;
}) {
  return (
    <svg
      width={groesse}
      height={groesse}
      viewBox="0 0 34 34"
      aria-hidden="true"
      className={`shrink-0 ${hell ? 'text-paper' : 'text-brand'}`}
    >
      <rect width="34" height="34" rx="9" fill="currentColor" />
      <path
        d="M10 12h14M10 17h10M10 22h7"
        stroke={hell ? '#1d4b40' : '#f5f4ef'}
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="24" cy="22" r="3" fill="#e8a35c" />
    </svg>
  );
}
