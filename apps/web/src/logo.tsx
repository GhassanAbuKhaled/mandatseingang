/** Marke der Vorlage: gestricheltes Quadrat mit Plus („hier entsteht etwas“). */
export function StarterLogo() {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 34 34"
      aria-hidden="true"
      className="shrink-0 text-brand"
    >
      <rect
        x="1"
        y="1"
        width="32"
        height="32"
        rx="9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray="4 3"
      />
      <path d="M17 11v12M11 17h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
