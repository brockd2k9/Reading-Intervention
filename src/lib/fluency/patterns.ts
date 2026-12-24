/**
 * Spelling-pattern counters used to describe passages and explain recommendations
 * ("Has 14 words with consonant blends, e.g. stop, clap"). These are spelling heuristics, not a
 * phonetic analysis: they can include a few exceptions, and the teacher sees the example words.
 */
import { bareWord } from './wordcount';
import type { PhonicsFocus } from './types';

const V = 'aeiou';
const vowelGroups = (w: string) => (w.replace(/e$/, '').match(/[aeiouy]+/g) ?? []).length;

const TESTS: Record<Exclude<PhonicsFocus, 'general'>, (w: string) => boolean> = {
  'short-vowels': (w) => /^[^aeiou]*[aeiou][^aeiouwyr]+$/.test(w) && w.length <= 6 && !/(igh|ght)$/.test(w),
  'silent-e': (w) => new RegExp(`[${V}][^${V}]e$`).test(w) && w.length >= 3 && !/(ve|se|ce)$/.test(w) && !['the', 'were', 'there', 'where', 'here', 'come', 'some', 'done', 'one', 'gone', 'none', 'once', 'give', 'have', 'love', 'move'].includes(w),
  blends: (w) => /^(bl|br|cl|cr|dr|fl|fr|gl|gr|pl|pr|sc|sk|sl|sm|sn|sp|st|sw|tr|tw|scr|spl|spr|str|squ)/.test(w) || /(nd|nt|st|mp|nk|lt|ft|sk|lk|lp|sp|ld|pt|ct)$/.test(w),
  digraphs: (w) => /(sh|ch|th|wh|ck|ph|ng)/.test(w),
  'vowel-teams': (w) => /(ai|ay|ee|ea|oa|oe|ie|igh|ue|ew|oo)/.test(w),
  diphthongs: (w) => /(oi|oy|ou|ow)/.test(w),
  'r-controlled': (w) => /(ar|er|ir|or|ur)/.test(w),
  'long-vowels': (w) => /(ai|ay|ee|ea|oa|igh|ue)/.test(w) || new RegExp(`[${V}][^${V}]e$`).test(w) || /^(go|no|so|he|she|me|we|be|hi|my|by|fly|cry|try|why)$/.test(w),
  multisyllabic: (w) => vowelGroups(w) >= 3,
};

export interface PatternCount {
  focus: PhonicsFocus;
  count: number;
  /** Distinct example words, most frequent first. */
  examples: string[];
}

export function countPattern(words: string[], focus: PhonicsFocus): PatternCount {
  if (focus === 'general') return { focus, count: 0, examples: [] };
  const test = TESTS[focus];
  const freq = new Map<string, number>();
  let count = 0;
  for (const raw of words) {
    const w = bareWord(raw);
    if (!/^[a-z'-]+$/.test(w) || w.length < 2) continue;
    if (test(w.replace(/'s$/, ''))) {
      count++;
      freq.set(w, (freq.get(w) ?? 0) + 1);
    }
  }
  const examples = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w).slice(0, 6);
  return { focus, count, examples };
}
