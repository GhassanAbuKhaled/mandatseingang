# Review-Protokoll: Was bei KI-generiertem Code aufgefallen ist

Hier steht nur, was wirklich gefunden wurde. Jeder Eintrag nennt, wer das Problem gefunden hat („Build-Agent (Selbstprüfung)“, „Review-Agent“, „Test/CI“ oder „Ghassan“). Es gibt keine erfundenen Einträge und keine nachträglich geschönten Befunde.

| Datum      | Was                                                                | Gefunden von | Behebung                                                     | Commit                                                        |
| ---------- | ------------------------------------------------------------------ | ------------ | ------------------------------------------------------------ | ------------------------------------------------------------- |
| 20.12.2026 | Finder-Liste im Review-Protokoll wich von der Regel ab             | Review-Agent | Liste auf die vier festgelegten Finder angepasst             | chore: align review log, pin Node types, typecheck root tests |
| 20.12.2026 | `@types/node` 26 bei Laufzeit Node 24 – hätte Node-26-APIs erlaubt | Review-Agent | `@types/node` auf `^24` festgelegt                           | chore: align review log, pin Node types, typecheck root tests |
| 20.12.2026 | `tsc -b` prüfte keine Datei                                        | Review-Agent | tsconfig für Root-Tests und Config angelegt und referenziert | chore: align review log, pin Node types, typecheck root tests |
| 20.12.2026 | Rechte-Matrix war zur Laufzeit veränderbar                         | Review-Agent | `definePolicy` friert Matrix und `actions` ein               | fix(auth): freeze the permission matrix                       |
