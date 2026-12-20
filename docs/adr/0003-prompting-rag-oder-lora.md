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

Ein Beispiel für ein LoRA-Fine-Tuning mit Auswertung ist [cv-job-matcher](https://github.com/GhassanAbuKhaled/cv-job-matcher): ein kleines Modell (Qwen3.5-4B), per LoRA trainiert und auf Testdaten bewertet, die es nie gesehen hat. Es ist nicht Teil dieser Vorlage.

## Folgen

- Standardanbieter ist `mock`; echte Anbieter werden über `AI_PROVIDER` gewählt (siehe `.env.example`).
- Wissen, das sich ändert, gehört in die Suche, nicht ins Modell. Ein Fine-Tuning müsste sonst neu trainiert werden.
- Ein selbst betriebenes Modell bringt Betriebsaufwand (GPU, Updates, Überwachung). Das gehört in die [Checkliste](../prototyp-zu-produktion.md).
- Prompts sind Änderungen, die ein Mensch prüft.

## Alternativen

- **Sofort Fine-Tuning:** teuer, schwer zu aktualisieren, ohne Quellenangabe. Verworfen als erster Schritt.
- **Nur ein großes Modell über eine Cloud-API:** einfach, aber ungeeignet, wenn Daten das Haus nicht verlassen dürfen. Bleibt Standard, solange das erlaubt ist.
