# Vom Prototyp zum Produkt: Checkliste

Ein Prototyp zeigt, dass eine Idee funktioniert. Ein Produkt muss auch dann funktionieren, wenn etwas schiefgeht. Diese Liste nennt, was vor dem Livegang noch fehlt. Haken Sie nur ab, was wirklich erledigt und geprüft ist.

## Betrieb

- [ ] **Hosting und Region festlegen.** Wo Daten liegen, entscheidet über Datenschutz und Vertragslage (z. B. Rechenzentrum in der EU).
- [ ] **Backups einrichten und die Wiederherstellung üben.** Ein Backup, das nie zurückgespielt wurde, ist nur eine Hoffnung.
- [ ] **Monitoring und Alarme.** Ausfälle und Fehlerspitzen sollen Sie erreichen, bevor Nutzer anrufen.
- [ ] **Lasttest.** Die Demo wurde nie unter Last geprüft; erst ein Test zeigt die Grenzen.
- [ ] **Supportprozess.** Nutzer brauchen einen Ansprechpartner und Sie einen Weg, Meldungen nachzuverfolgen.

## Sicherheit

- [ ] **Audit-Log.** Wer hat wann was gelesen oder geändert? Ohne Log lässt sich ein Vorfall nicht aufklären. Der Verlauf hält fest, wer eine Anfrage geöffnet und entschieden hat; wer was gelesen hat, protokolliert der Prototyp nicht.
- [ ] **Rate Limits.** Die API begrenzt keine Anfragen (nur Supabase Auth hat eigene Grenzen für Anmeldungen); ohne Grenze kosten KI-Aufrufe und Missbrauch unbegrenzt.
- [ ] **Content Security Policy (CSP).** Der Vertrags-Validator (ajv) kompiliert Schemas mit `new Function`. Läuft er im Browser (wie im Demo-Modus), braucht eine strikte CSP `unsafe-eval` oder vorab kompilierte Validatoren (ajv standalone).
- [ ] **Penetrationstest.** Fremde Augen finden, was Tests und Reviews übersehen.
- [ ] **Schlüssel rotieren.** Geheimnisse leben nicht ewig; planen Sie, wie Sie sie ohne Ausfall austauschen.
- [ ] **Technischen KI-Zugang ersetzen.** Im Prototyp speichert die API jede Triage (beim Anlegen und beim Neustart durch die Kanzlei) als technischer Benutzer `ki-dienst@musterkanzlei.test` (Rolle `ki_dienst`: darf nur Triagen für offene Anfragen einfügen und nichts lesen; Passwort `KI_DIENST_PASSWORT` in der Server-Umgebung, nie der geheime Schlüssel). Im Betrieb gehört das in eine Warteschlange mit eigenem Worker und eigenem, rotierbarem Zugang, damit eine langsame KI die Anfrage nicht aufhält und der Zugang nicht im API-Prozess liegt.
- [ ] **Inhalt einer Triage ist nicht nachprüfbar.** Die Datenbank prüft, wer eine Triage einfügt (nur `ki_dienst`), für welche Anfrage (nur offene) und ihr Format (bei gültigen Vorschlägen Rechtsgebiet und Dringlichkeit aus den Werten des Vertrags), aber nicht, ob die KI sie wirklich erzeugt hat. Wer das Passwort von `ki_dienst` hat, kann für jede offene Anfrage einen beliebigen gültigen „KI-Vorschlag“ speichern, der `vorher` und den Trainingsexport speist. Schutz im Prototyp ist allein das Passwort in der Server-Umgebung. Die Spalten `modell` und `herkunft` schreibt `ki_dienst` selbst, sie belegen also nichts. Im Betrieb: eigener Worker mit eigenem Zugang (siehe oben), und ein Nachweis aus einer Quelle, die `ki_dienst` nicht schreiben kann, etwa das Aufruf-Protokoll des KI-Anbieters oder eine Signatur des Workers.
- [ ] **`ki_dienst` erfährt, ob eine Anfrage offen ist.** Fügt `ki_dienst` eine Triage für eine Kennung ein, antwortet die Datenbank je nach Lage verschieden: gespeichert (offen), 409 (bereits entschieden) oder „nicht gefunden“. Lesen darf `ki_dienst` nichts, aber über diese Antworten lässt sich der Stand einer bekannten Kennung erfragen; ist die Anfrage offen, speichert die Probe dabei eine Triage. Das Risiko ist klein (Kennungen sind zufällige UUIDs, der Zugang gehört der eigenen API); im Betrieb trotzdem eine einheitliche Antwort für „nicht gefunden“ und „entschieden“ erwägen oder den Worker nur Anfragen aus seiner eigenen Warteschlange triagieren lassen.
- [ ] **Nummernkreis der Anfragen.** Die Nummern sind vierstellig wie im Vertrag (`A-<Jahr>-0136` …) und laufen über alle Jahre; nach `9999` scheitert das Anlegen (Sequenz mit `maxvalue 9999`). Vor dem Livegang: Nummernkreis je Jahr oder mehr Stellen im Vertrag. Abgelehnte Einfügungen ziehen keine Nummer, fehlgeschlagene einer Mandantin oder eines Mandanten (z. B. zu kurzer Text direkt über die Datenbank) schon; Lücken sind bei Sequenzen normal.
- [ ] **Prompt-Injection: Restrisiko bei freien KI-Texten.** Die Felder `zusammenfassung`, `dringlichkeitGrund`, `offeneFragen` und `Frist.beschreibung` prüft die API nur gegen das Schema, nicht inhaltlich. Die Oberfläche zeigt sie als reinen Text, aber ein Anfragetext mit eingeschleusten Anweisungen kann sie lenken. Menschen müssen sie als Hinweis lesen, nicht als geprüfte Aussage; Rechtsgebiet und Dringlichkeit sind feste Werte, und die Zitate werden wörtlich gegen den Anfragetext geprüft.
- [ ] **Abhängigkeiten aktuell halten.** Bekannte Lücken in Paketen sind der häufigste Einstieg; automatische Updates mit Tests fangen sie ab.

## Daten und Recht

- [ ] **Mandatsgeheimnis bei KI-Anbietern (§ 203 StGB).** Anfragetexte unterliegen dem Mandatsgeheimnis. Ein externer KI-Anbieter, der sie verarbeitet, ist ein Dienstleister mit Zugang dazu. Vor dem ersten echten Aufruf braucht es deshalb einen Vertrag mit Verschwiegenheitspflicht (für Anwältinnen und Anwälte § 43e BRAO) und einen Auftragsverarbeitungsvertrag (siehe „AVV und DSFA“), mit geklärten Unterauftragnehmern und einem Serverstandort, der § 43e Abs. 4 BRAO genügt (im Ausland nur bei vergleichbarem Geheimnisschutz). Dient ein Aufruf unmittelbar einem einzelnen Mandat, wie die Triage einer Anfrage, kann zusätzlich die Einwilligung der Mandantin oder des Mandanten nötig sein (§ 43e Abs. 5 BRAO). Geht das alles nicht, bleibt nur ein selbst betriebenes Modell ([ADR 0003](adr/0003-prompting-rag-oder-lora.md)).
- [ ] **Pseudonymisierung vor jedem KI-Aufruf.** Namen und Kontaktdaten gehören nicht in Prompts an externe Anbieter. Im Prototyp geht der volle Anfragetext an die KI, samt Namen, Unterschrift und Unternehmen. Ein Schritt davor muss sie ersetzen, ohne die Prüfung zu brechen: Die Zitat-Prüfung vergleicht wörtlich mit dem Originaltext, Platzhalter in Zitaten müssen also zurückübersetzt werden.
- [ ] **Trainingsexport pseudonymisieren.** Der Export enthält Betreff und Text der Anfragen im Wortlaut. Bevor er das System verlässt, müssen Namen, Unterschriften und Unternehmen darin ersetzt werden (nur die Kennungen der Kanzlei-Personen lässt der Export schon weg).
- [ ] **AVV und DSFA.** Mit jedem Dienstleister, der Daten verarbeitet, braucht es einen Auftragsverarbeitungsvertrag; bei hohem Risiko zusätzlich eine Datenschutz-Folgenabschätzung.
- [ ] **Konfliktprüfung vor der Annahme.** Bevor die Kanzlei ein Mandat annimmt, muss feststehen, dass sie nicht schon die Gegenseite in derselben Sache berät oder vertritt (§ 43a Abs. 4 BRAO). Der Prototyp kennt keine Gegenseite und prüft das nicht; „Annehmen“ setzt hier nur Status und Einordnung.
- [ ] **Fristenkontrolle bleibt beim Menschen.** Die Fristen im KI-Vorschlag sind Hinweise zum Prüfen, keine Fristenkontrolle: Ein Datum fehlt, wenn etwa Zustellung oder Absendung nicht im Text stehen, und es kann falsch berechnet sein. Fristen trägt eine Person in den Fristenkalender ein und überwacht sie. Kein KI-Datum wird automatisch eingetragen oder ersetzt eine Vorfrist.
- [ ] **Aufbewahrung und Löschkonzept.** Daten dürfen nur so lange bleiben, wie es einen Grund gibt; legen Sie Fristen und den Löschweg fest, auch für Backups. Im Mandatseingang gehören dazu abgelehnte Anfragen, Triagen, Verlauf und jede exportierte Trainingsdatei, denn sie enthält die Anfragetexte. Für angenommene Mandate gilt die Aufbewahrung der Handakte (sechs Jahre, § 50 BRAO).

## Technik und Fachregeln

- [ ] **Sammelabfragen statt Einzelabfragen.** Der Eingang liest Triage und Entscheidung je Anfrage einzeln nach, der Trainingsexport jede Anfrage einzeln (N+1). Für viele Anfragen braucht es eine View oder Funktion in der Datenbank, die alles in einer Abfrage liefert.
- [ ] **Strengere Entscheidungsregeln auch im Server.** Die Oberfläche verlangt für „Annehmen“ einen verwendbaren KI-Vorschlag und für „Korrigieren“ beide Werte und eine Änderung. API und Datenbank nehmen weiterhin auch „Annehmen“ ohne Vorschlag und einen einzelnen Wert an; den fehlenden ergänzen sie aus dem KI-Vorschlag. Nach Review durch einen Menschen gehören die Regeln in `apps/api/src/domain/regeln.ts` und den Trigger der Entscheidungen.
- [ ] **Entscheidung an die gesehene Triage binden.** Die Oberfläche zeigt eine Triage, die API nimmt bei „Annehmen“ aber die neueste zum Zeitpunkt der Sperre, nicht die, die die Person sah (erscheint dazwischen eine neue, gilt diese). Die Entscheidung sollte die `triageId` mitschicken, auf der sie beruht, und der Server mit 409 antworten, wenn sie nicht mehr die neueste ist.
- [ ] **Ein Datum für „heute“.** Außerhalb der Demo rechnen „Stand“, „in N Tagen“ und der Zähler „Frist in höchstens 7 Tagen“ im Browser mit dem echten Datum, die Triage im Server dagegen mit `STICHTAG` (lokal 2026-12-20). Im Betrieb `STICHTAG` leer lassen oder beide Seiten aus derselben Quelle speisen.
- [ ] **Web-App aufteilen.** Der Haupt-Chunk ist größer als 500 kB, Vite warnt beim Build. Seiten per `import()` nachladen.

## Siehe auch

- [Freigaben und Releases](adr/0004-freigaben-und-releases.md)
- [Review-Protokoll](review-protokoll.md)
