// Misst die Suche über die Wissensbasis in wissen/ mit den Testanfragen aus wissen/eval (Hit@3, MRR).
// Aufruf: npm run eval:suche -- --help
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Bm25Retriever,
  evaluate,
  jsonPfadZu,
  messungJson,
  messungMarkdown,
  messungTabelle,
} from '@plattform/ai';
import { loadEvalCases, loadPassages } from '@plattform/ai/node';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const USAGE = `Aufruf: npm run eval:suche -- [--nur-bm25] [--schreiben <datei>] [--mindestens <zahl>] [--help]
  --nur-bm25            nur BM25 messen (Standard)
  --schreiben <datei>   Tabelle als Markdown speichern und daneben <datei>.json (für /messung),
                        z. B. docs/messung-suche.md und docs/messung-suche.json
  --mindestens <zahl>   Exit 1, wenn Hit@3 von BM25 darunter liegt (0 bis 1)`;

function fail(message: string): never {
  console.error(`${message}\n${USAGE}`);
  process.exit(1);
}

function parseArgs(argv: string[]) {
  const out: { schreiben?: string; mindestens?: number } = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    }
    if (arg === '--nur-bm25') continue;
    if (arg === '--schreiben') {
      out.schreiben = argv[++i];
      if (!out.schreiben || out.schreiben.startsWith('--'))
        fail('--schreiben braucht einen Dateinamen.');
    } else if (arg === '--mindestens') {
      const value = Number(argv[++i]);
      if (!Number.isFinite(value) || value < 0 || value > 1)
        fail('--mindestens braucht eine Zahl zwischen 0 und 1.');
      out.mindestens = value;
    } else {
      fail(`Unbekannte Option: ${arg}`);
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const passages = await loadPassages(resolve(root, 'wissen'));
const cases = await loadEvalCases(resolve(root, 'wissen/eval/anfragen.json'));
const report = await evaluate(new Bm25Retriever(passages), cases, 3);

const messung = messungJson({
  zeit: new Date(),
  faelle: cases.length,
  passagen: passages.length,
  berichte: [report],
});
console.log(`${messungTabelle(messung)}\n\n${cases.length} Anfragen, ${passages.length} Passagen.`);

if (args.schreiben) {
  const target = resolve(args.schreiben);
  const jsonTarget = jsonPfadZu(target);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, messungMarkdown(messung));
  await writeFile(jsonTarget, `${JSON.stringify(messung, null, 2)}\n`);
  console.log(`Geschrieben: ${args.schreiben} und ${jsonPfadZu(args.schreiben)}`);
}
const fmt = (n: number) => n.toFixed(2).replace('.', ',');
if (args.mindestens !== undefined && report.hitAtK < args.mindestens) {
  console.error(`Hit@3 ${fmt(report.hitAtK)} liegt unter dem Mindestwert ${fmt(args.mindestens)}.`);
  process.exit(1);
}
