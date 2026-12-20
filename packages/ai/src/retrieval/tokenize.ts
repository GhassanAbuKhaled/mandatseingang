const STOPWORDS = new Set(
  (
    'aber alle als also am an auch auf aus bei bin bis bist da damit dann das dass dein deine dem den ' +
    'der des dessen die dies diese diesem diesen dieser dieses doch dort du durch ein eine einem einen ' +
    'einer eines er es etwas euch euer fur gegen gewesen hab habe haben hat hatte hatten hier hin ' +
    'hinter ich ihr ihre ihrem ihren ihrer im in indem ins ist ja jede jedem jeden jeder jedes jetzt ' +
    'kann kein keine keinem keinen keiner man mehr mein meine mit muss musste nach nicht noch nun nur ' +
    'ob oder ohne sehr sein seine seinem seinen seiner sich sie sind so soll sollen sollte sondern ' +
    'um und uns unser unter vom von vor war waren warst was weil wenn wer werde werden wie wieder will ' +
    'wir wird wirst wo wollen wurde wurden zu zum zur zwischen'
  ).split(' '),
);

const SUFFIXES = ['ungen', 'ung', 'en', 'er', 'es', 'e', 'n', 's'];
const FOLD: Record<string, string> = { ä: 'a', ö: 'o', ü: 'u', ß: 'ss' };

/**
 * Normalisiert Text zu Suchbegriffen: Kleinschreibung, NFC, Umlaute gefaltet, Trennung an allem
 * außer a–z/0–9, ohne Kurzwörter (< 2 Zeichen) und Stoppwörter, mit der ersten passenden Endung
 * entfernt (sofern mindestens 4 Zeichen bleiben).
 */
export function tokenize(text: string): string[] {
  const folded = text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[äöüß]/g, (c) => FOLD[c] ?? c);
  const tokens: string[] = [];
  for (const word of folded.split(/[^a-z0-9]+/)) {
    if (word.length < 2 || STOPWORDS.has(word)) continue;
    const suffix = SUFFIXES.find((s) => word.endsWith(s));
    tokens.push(suffix && word.length - suffix.length >= 4 ? word.slice(0, -suffix.length) : word);
  }
  return tokens;
}
