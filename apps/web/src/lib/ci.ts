/** Die Prüfungen der CI: muss zu den Jobs in `.github/workflows/ci.yml` passen (ohne Deploy-Jobs). */
export const CI_PRUEFUNGEN = ['check', 'contract', 'integration', 'e2e', 'secrets'] as const;
