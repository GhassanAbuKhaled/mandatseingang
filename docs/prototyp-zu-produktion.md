# Von der Vorlage zum Produkt: Checkliste

Ein Prototyp zeigt, dass eine Idee funktioniert. Ein Produkt muss auch dann funktionieren, wenn etwas schiefgeht. Diese Liste nennt, was vor dem Livegang noch fehlt. Haken Sie nur ab, was wirklich erledigt und geprüft ist.

## Betrieb

- [ ] **Hosting und Region festlegen.** Wo Daten liegen, entscheidet über Datenschutz und Vertragslage (z. B. Rechenzentrum in der EU).
- [ ] **Backups einrichten und die Wiederherstellung üben.** Ein Backup, das nie zurückgespielt wurde, ist nur eine Hoffnung.
- [ ] **Monitoring und Alarme.** Ausfälle und Fehlerspitzen sollen Sie erreichen, bevor Nutzer anrufen.
- [ ] **Lasttest.** Die Demo wurde nie unter Last geprüft; erst ein Test zeigt die Grenzen.
- [ ] **Supportprozess.** Nutzer brauchen einen Ansprechpartner und Sie einen Weg, Meldungen nachzuverfolgen.

## Sicherheit

- [ ] **Audit-Log.** Wer hat wann was gelesen oder geändert? Ohne Log lässt sich ein Vorfall nicht aufklären. Die Vorlage hat keines.
- [ ] **Rate Limits.** Die API der Vorlage begrenzt keine Anfragen (nur Supabase Auth hat eigene Grenzen für Anmeldungen); ohne Grenze kosten KI-Aufrufe und Missbrauch unbegrenzt.
- [ ] **Content Security Policy (CSP).** Der Vertrags-Validator (ajv) kompiliert Schemas mit `new Function`. Läuft er im Browser (wie im Demo-Modus), braucht eine strikte CSP `unsafe-eval` oder vorab kompilierte Validatoren (ajv standalone).
- [ ] **Penetrationstest.** Fremde Augen finden, was Tests und Reviews übersehen.
- [ ] **Schlüssel rotieren.** Geheimnisse leben nicht ewig; planen Sie, wie Sie sie ohne Ausfall austauschen.
- [ ] **Technischen KI-Zugang ersetzen.** Im Prototyp speichert die API jede Triage (beim Anlegen und beim Neustart durch die Kanzlei) als technischer Benutzer `ki-dienst@musterkanzlei.test` (Rolle `ki_dienst`: darf nur Triagen für offene Anfragen einfügen und nichts lesen; Passwort `KI_DIENST_PASSWORT` in der Server-Umgebung, nie der geheime Schlüssel). Im Betrieb gehört das in eine Warteschlange mit eigenem Worker und eigenem, rotierbarem Zugang, damit eine langsame KI die Anfrage nicht aufhält und der Zugang nicht im API-Prozess liegt.
- [ ] **Nummernkreis der Anfragen.** Die Nummern sind vierstellig wie im Vertrag (`A-<Jahr>-0136` …) und laufen über alle Jahre; nach `9999` scheitert das Anlegen (Sequenz mit `maxvalue 9999`). Vor dem Livegang: Nummernkreis je Jahr oder mehr Stellen im Vertrag. Abgelehnte Einfügungen ziehen keine Nummer, fehlgeschlagene einer Mandantin (z. B. zu kurzer Text direkt über die Datenbank) schon; Lücken sind bei Sequenzen normal.
- [ ] **Abhängigkeiten aktuell halten.** Bekannte Lücken in Paketen sind der häufigste Einstieg; automatische Updates mit Tests fangen sie ab.

## Daten und Recht

- [ ] **Pseudonymisierung vor jedem KI-Aufruf.** Namen und Kontaktdaten gehören nicht in Prompts an externe Anbieter.
- [ ] **AVV und DSFA.** Mit jedem Dienstleister, der Daten verarbeitet, braucht es einen Auftragsverarbeitungsvertrag; bei hohem Risiko zusätzlich eine Datenschutz-Folgenabschätzung.
- [ ] **Löschkonzept.** Daten dürfen nur so lange bleiben, wie es einen Grund gibt; legen Sie Fristen und den Löschweg fest, auch für Backups.

## Siehe auch

- [Freigaben und Releases](adr/0004-freigaben-und-releases.md)
- [Review-Protokoll](review-protokoll.md)
