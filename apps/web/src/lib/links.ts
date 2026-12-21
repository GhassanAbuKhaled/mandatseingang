// Alle Links der Oberfläche auf Repositorys, Dokumente und Belege an einer Stelle. Nur echte
// Adressen: Was noch nicht veröffentlicht ist, steht hier als `null` und wird ohne Link gezeigt.
const REPO = 'https://github.com/GhassanAbuKhaled/mandatseingang';
const datei = (pfad: string) => `${REPO}/blob/main/${pfad}`;

export const LINKS: {
  vorlageRepo: string;
  vorlageStartseite: string;
  repo: string;
  adr0003: string;
  messungDoku: string;
  testanfragen: string;
  reviewProtokoll: string;
  triageTests: string;
  cvMatcher: string;
  /** Demo-Pull-Request der Vertragsprüfung (benennt ein Feld um, CI wird rot; wird nie zusammengeführt); `null` zeigt nur Text. */
  vertragsPr: string | null;
} = {
  vorlageRepo: 'https://github.com/GhassanAbuKhaled/prototyp-starter',
  vorlageStartseite: 'https://ghassanabukhaled.github.io/prototyp-starter/',
  repo: REPO,
  adr0003: datei('docs/adr/0003-prompting-rag-oder-lora.md'),
  messungDoku: datei('docs/messung-suche.md'),
  testanfragen: datei('wissen/eval/anfragen.json'),
  reviewProtokoll: datei('docs/review-protokoll.md'),
  triageTests: datei('apps/api/test/domain/triage.test.ts'),
  cvMatcher: 'https://github.com/GhassanAbuKhaled/cv-job-matcher',
  vertragsPr: 'https://github.com/GhassanAbuKhaled/mandatseingang/pull/1',
};
