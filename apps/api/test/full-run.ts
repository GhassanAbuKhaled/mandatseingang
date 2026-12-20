/**
 * Voller Lauf der API-Tests: Jede API-Testdatei auf der Platte ist gelaufen. Andere Projekte
 * (z. B. die Web-Tests) zählen nicht mit. Vitest gibt die Dateifilter der Kommandozeile nicht an
 * Global-Setups weiter, deshalb der Vergleich mit den Dateien auf der Platte.
 */
export function isFullRun(input: {
  /** Namensmuster, `--changed` oder `--shard` gesetzt */
  filtered: boolean;
  /** absolute Pfade aller API-Testdateien auf der Platte */
  onDisk: readonly string[];
  /** absolute Pfade aller Testdateien dieses Laufs (alle Projekte) */
  ran: readonly string[];
}): boolean {
  if (input.filtered || input.onDisk.length === 0) return false;
  const ran = new Set(input.ran);
  return input.onDisk.every((file) => ran.has(file));
}
