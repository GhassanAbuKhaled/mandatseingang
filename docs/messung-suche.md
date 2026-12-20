# Messung der Suche

Gemessen mit `npm run eval:suche` auf 20 Anfragen.

| Datum | Modell | Verfahren | Hit@3 | MRR |
| --- | --- | --- | --- | --- |
| 2026-12-20 | – (kein Modell) | bm25 | 0,70 | 0,70 |

## Einordnung

<!-- Diesen Abschnitt schreibt `npm run eval:suche` nicht. Nach einem neuen Lauf mit `--schreiben` wieder anfügen und an die neuen Zahlen anpassen. -->

Die Stichwortsuche findet bei 14 von 20 Testanfragen mindestens eine erwartete Passage unter den ersten drei Treffern. Der MRR (genau 0,70375) ist fast so hoch wie Hit@3; ein Treffer steht also meist schon auf Platz 1. Die Fehlschläge sind vor allem Anfragen, die andere Wörter wählen als die Wissensbasis, etwa die Anfrage zu einem gestohlenen Firmenlaptop mit Kundendaten, in der das Wort „Datenpanne“ nicht vorkommt. Bei 20 Fällen verschiebt jeder einzelne Fall Hit@3 um 0,05; kleine Unterschiede zwischen zwei Verfahren belegen also nichts. Die Messlatte ist eher streng: Einige passende Passagen wie `lf-auskunftsersuchen`, `mf-stadtwerke-netzentgelt` und `enwg-21` stehen bei keiner Testanfrage unter den erwarteten; landet eine davon weit oben, zählt sie nicht als Treffer. Als Nächstes kommen Vektor- und Hybridsuche (pgvector) und werden auf denselben 20 Fällen gemessen.
