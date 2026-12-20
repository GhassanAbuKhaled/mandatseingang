## Was ändert sich und warum?

<!-- Ein bis drei Sätze. Bei Vertragsänderungen: welche Schnittstelle, wer ruft sie auf? -->

## Prüfen

- [ ] `npm run check` ist grün
- [ ] Neue oder geänderte Logik hat einen Test, der vorher fehlschlug
- [ ] Vertrag geändert? `npm run contract:generate` ausgeführt, kein Breaking Change (CI-Job `contract`)
- [ ] Keine Zugangsdaten, `.env`-Dateien oder echten Mandantendaten im Diff
- [ ] Oberfläche geändert? Mit Tastatur bedienbar, Texte auf Deutsch

## Hinweise für die Prüfung

<!-- Was soll die prüfende Person besonders ansehen? Was ist bewusst offen? -->
