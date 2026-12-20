# 0003: Prompting, RAG oder LoRA

Status: angenommen

## Kontext

Für KI-Funktionen gibt es drei Wege, ein Modell an eine Aufgabe anzupassen. Ohne Regel greifen Teams oft zum aufwendigsten, bevor sie den einfachsten gemessen haben.

## Entscheidung

Immer in dieser Reihenfolge, und nach jedem Schritt messen:

1. **Prompting.** Klare Anweisung, Beispiele, Ausgabeformat. Jede Antwort läuft über `generateChecked` und wird gegen ein Schema geprüft.
2. **RAG (Suche im eigenen Wissen)** für Wissen, das sich ändert. Die Antwort zeigt ihre Quellen, damit ein Mensch sie nachprüfen kann. Bausteine: `packages/ai` (BM25, Vektor, hybrid) und das Wissen des Produkts in `wissen/` (Gesetzesauszüge sowie fiktive Leitfäden und Musterfälle). Die Suchqualität misst `npm run eval:suche`.
3. **LoRA-Fine-Tuning** für festes Verhalten (z. B. Klassifikation, Ton, Format) und wenn ein kleines offenes Modell im eigenen Haus oder in der EU laufen soll, weil die Daten das Haus nicht verlassen dürfen (z. B. Mandatsgeheimnis). `openai-compatible` ist der Anbieter dafür.

Erst wenn Prompting und RAG gemessen nicht reichen, kommt LoRA in Frage. Ein Fine-Tuning ohne Auswertung auf ungesehenen Daten gilt nicht als Ergebnis.

Ein Beispiel für ein LoRA-Fine-Tuning mit Auswertung ist [cv-job-matcher](https://github.com/GhassanAbuKhaled/cv-job-matcher): ein kleines Modell (Qwen3.5-4B), per LoRA trainiert und auf Testdaten bewertet, die es nie gesehen hat. Es ist nicht Teil dieses Repositorys.

## Folgen

- Standardanbieter ist `mock`; echte Anbieter werden über `AI_PROVIDER` gewählt (siehe `.env.example`).
- Wissen, das sich ändert, gehört in die Suche, nicht ins Modell. Ein Fine-Tuning müsste sonst neu trainiert werden.
- Ein selbst betriebenes Modell bringt Betriebsaufwand (GPU, Updates, Überwachung). Das gehört in die [Checkliste](../prototyp-zu-produktion.md).
- Prompts sind Änderungen, die ein Mensch prüft.

## Alternativen

- **Sofort Fine-Tuning:** teuer, schwer zu aktualisieren, ohne Quellenangabe. Verworfen als erster Schritt.
- **Nur ein großes Modell über eine Cloud-API:** einfach, aber ungeeignet, wenn Daten das Haus nicht verlassen dürfen. Bleibt Standard, solange das erlaubt ist.

## Nachtrag: Mandatseingang (20.12.2026)

### Warum hier RAG

- **Recht ändert sich.** Gesetze werden geändert, Leitfäden der Kanzlei auch. In der Suche genügt es, eine Passage in `wissen/` auszutauschen; ein trainiertes Modell müsste neu lernen und kennt bis dahin den alten Stand.
- **Quellen müssen sichtbar sein.** Eine Kanzlei übernimmt keine Frist, die sie nicht nachprüfen kann. Jede Frist im Vorschlag trägt ein wörtliches Zitat aus der Anfrage und, wenn eine Passage sie stützt, deren Kennung. Die Prüfung in `apps/api/src/domain/pruefung.ts` lässt nur Quellen gelten, die die Suche für diese Anfrage gefunden hat.

Heute läuft Stufe 1 plus 2: ein Prompt (`apps/api/src/domain/prompt.ts`), die Stichwortsuche (BM25) über 37 Passagen mit den fünf besten Treffern je Anfrage und `generateChecked` mit Schema- und Fachprüfung. Die Suche ist [gemessen](../messung-suche.md): Hit@3 0,70 auf 20 Testanfragen.

### Der Weg zu LoRA

Falls die Messung später zeigt, dass Prompting und Suche für die Einordnung nicht reichen, oder die Anfragen das Haus nicht verlassen dürfen:

1. **Daten:** Der Trainingsdaten-Export (`GET /api/training/export`, nur Partnerinnen und Partner) schreibt JSON Lines im Chat-Format: Anfrage als Nutzernachricht, die endgültige Einordnung der Kanzlei als Antwort, der KI-Vorschlag zum Vergleich in `meta`. Aufgenommen werden nur angenommene und korrigierte Anfragen, zu denen bei der Entscheidung ein gültiger KI-Vorschlag vorlag; abgelehnte sagen nichts über die Einordnung, weitergeleitete fehlen, weil niemand ihre Einordnung bestätigt hat (der Server füllt sie dort aus dem KI-Vorschlag). Die Zeilen enthalten die Anfragetexte im Wortlaut und müssen vor der Weitergabe pseudonymisiert werden.
2. **Training:** Ein kleines offenes Modell lernt per LoRA nur die Einordnung (Rechtsgebiet und Dringlichkeit). Fristen mit Zitat und Quellen liefert weiter ein großes Modell mit Suche und Prüfung – dürfen die Daten das Haus nicht verlassen, muss auch das ein selbst betriebenes Modell sein.
3. **Betrieb:** Das Modell läuft in der EU oder im eigenen Haus und wird über den `OpenAICompatibleProvider` angebunden (`AI_PROVIDER=openai-compatible`). Neuer Anbieter-Code ist nicht nötig; die Triage braucht aber einen eigenen Aufruf für die Einordnung (Systemprompt `KLASSIFIKATION_SYSTEM` wie im Export).
4. **Messung:** Auf Anfragen, die das Modell nie gesehen hat, gegen Claude vergleichen, zum Beispiel auf den 20 Testanfragen mit ihrem Rechtsgebiet (`wissen/eval/anfragen.json`) und auf zurückgehaltenen Entscheidungen. Nur ein besseres oder gleich gutes Ergebnis rechtfertigt den Betriebsaufwand.

Wie so ein Training mit Auswertung aussieht, zeigt [cv-job-matcher](https://github.com/GhassanAbuKhaled/cv-job-matcher).

### Bewusst nicht gemacht

- **Kein Fine-Tuning in diesem Repository.** Es gibt keine echten Entscheidungen als Trainingsdaten, und ohne Messung auf ungesehenen Daten wäre ein Ergebnis wertlos (siehe oben).
- **Noch keine Vektorsuche.** Gemessen ist nur BM25. Vektor- und Hybridsuche mit pgvector sind der nächste Schritt und werden auf denselben 20 Testanfragen gemessen; die Bausteine dafür liegen in `packages/ai`, angeschlossen sind sie nicht.
- **Keine Live-KI in der Demo.** Die Antworten zu den sieben Beispielanfragen wurden einmal am 20.12.2026 mit Claude aufgezeichnet und werden abgespielt; neue Anfragen beantwortet ein regelbasierter Testmodus. So kostet die Demo nichts, schickt keine Eingaben an einen Anbieter und zeigt bei jedem Besuch dasselbe.
