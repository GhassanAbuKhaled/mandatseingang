/** Deutsche Meldung, wenn der lokale Server seinen Port nicht öffnen kann (ohne Node-Typen, testbar). */
export function listenFehlerMeldung(error: unknown, port: number): string {
  if ((error as { code?: unknown } | null)?.code === 'EADDRINUSE') {
    return `Port ${port} ist schon belegt. Läuft die API schon, z. B. in einem zweiten \`npm run dev\`? Beenden Sie den anderen Prozess oder setzen Sie PORT in .env.local.`;
  }
  return `Die API konnte Port ${port} nicht öffnen: ${error instanceof Error ? error.message : String(error)}`;
}
