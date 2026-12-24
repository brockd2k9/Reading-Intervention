// Checks a built-in passage file while it is being written. Usage:
//   node --experimental-strip-types scripts/check-passages.mts src/lib/fluency/passages/grade-2.ts
// Uses the application's own word-counting engine.
import path from 'node:path';
import { countWords, tokenize, bareWord } from '../src/lib/fluency/wordcount.ts';
import { GRADE_WORD_RANGE, lengthClass } from '../src/lib/fluency/lengths.ts';

const file = path.resolve(process.argv[2]);
const mod = await import(file);
const list = Object.values(mod).find(Array.isArray) as any[];
let problems = 0;
const ids = new Set<string>();
const titles = new Set<string>();
for (const p of list) {
  const n = countWords(p.text);
  const words = new Set(tokenize(p.text).words.map(bareWord));
  const issues: string[] = [];
  const [lo, hi] = GRADE_WORD_RANGE[p.grade as keyof typeof GRADE_WORD_RANGE] ?? [0, 0];
  if (n < lo || n > hi) issues.push(`word count ${n} outside ${lo}-${hi} for grade ${p.grade}`);
  if (ids.has(p.id)) issues.push('duplicate id');
  if (titles.has(p.title.toLowerCase())) issues.push('duplicate title');
  ids.add(p.id);
  titles.add(p.title.toLowerCase());
  for (const v of p.vocabulary ?? []) {
    const parts = v.toLowerCase().split(/\s+/);
    if (!parts.every((w: string) => words.has(w))) issues.push(`vocabulary "${v}" not found as a word in the text`);
  }
  for (const q of p.questions ?? []) {
    if (q.kind === 'mc' && (!q.options || q.options.length < 3 || !q.options.includes(q.answer))) issues.push(`question ${q.id}: mc needs 3+ options and the answer must be one of them`);
    if (q.kind === 'tf' && q.answer !== 'true' && q.answer !== 'false') issues.push(`question ${q.id}: tf answer must be 'true' or 'false'`);
  }
  if (!p.text.includes('\n\n') && n > 90) issues.push('long passage with a single paragraph');
  problems += issues.length;
  console.log(`${p.id.padEnd(12)} ${String(n).padStart(4)} words  ${lengthClass(p.grade, n).padEnd(6)} ${p.title}${issues.length ? '\n    ! ' + issues.join('\n    ! ') : ''}`);
}
console.log(`\n${list.length} passages, ${problems} problem(s)`);
process.exit(problems ? 1 : 0);
