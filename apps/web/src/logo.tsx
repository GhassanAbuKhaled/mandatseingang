/** Marke des Mandatseingangs: grünes Quadrat mit drei Zeilen und einem bernsteinfarbenen Punkt. */
export function MandatseingangLogo() {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 34 34"
      aria-hidden="true"
      className="shrink-0 text-brand"
    >
      <rect width="34" height="34" rx="9" fill="currentColor" />
      <path
        d="M10 12h14M10 17h10M10 22h7"
        stroke="#f5f4ef"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="24" cy="22" r="3" fill="#e8a35c" />
    </svg>
  );
}
