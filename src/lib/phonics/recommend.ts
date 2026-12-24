/**
 * Possible next instructional steps from a Quick Phonics Assessment. Every suggestion lists the
 * results that produced it. Nothing is assigned automatically and nothing here is a diagnosis.
 */
import type { Passage, PassageGrade, PhonicsFocus } from '../fluency/types';
import { PASSAGE_GRADES } from '../fluency/types';
import { ERROR_LABEL } from './labels';
import type { Band, ErrorPattern, Levels, MissedPattern } from './scoring';
import { bandFor } from './scoring';
import type { SkillSetResult } from './types';

export interface FocusSuggestion {
  skillSet: number;
  name: string;
  band: Band;
  reasons: string[];
  steps: string[];
  focus: PhonicsFocus[];
  passages: Passage[];
}

const STEPS: Record<number, string[]> = {
  1: ['Practise naming the letters that were missed, mixing uppercase and lowercase.', 'Use quick letter-matching games that pair each uppercase letter with its lowercase partner.'],
  2: ['Review the missed letter sounds with a key word for each sound.', 'Use short daily sound drills with letter cards, then apply the sounds in simple words.'],
  3: ['Give additional short-vowel instruction with the vowels that were missed.', 'Practise CVC decoding: say each sound, then blend the sounds into a word.', 'Use word chains that change one sound at a time (for example, map → mop → mob).'],
  4: ['Practise reading and sorting words by digraph (sh, ch, th, wh, ck).', 'Build words with digraph cards and read them back.'],
  5: ['Practise adding and removing a consonant to make blends (for example, lip → slip → slips).', 'Read word lists that mix beginning and ending blends.'],
  6: ['Contrast closed and silent-e words (for example, tap → tape, kit → kite).', 'Sort words by vowel sound before reading them.'],
  7: ['Sort and read words by r-controlled pattern (ar, or, er/ir/ur).', 'Practise spelling choices for the /er/ sound with known words.'],
  8: ['Teach and practise soft c and soft g before e, i and y.', 'Practise silent-letter pairs (kn, wr, mb) and the -dge and -tch endings with word sorts.'],
  9: ['Practise the vowel teams and diphthongs that were missed, with a key word for each.', 'Use targeted decoding activities such as vowel-team sorts and word building.'],
  10: ['Practise finding the base word, then reading the prefix or suffix and the whole word.', 'Build words with prefix and suffix cards.'],
  11: ['Practise syllable division: find the vowels, divide the word, read each part, then the whole word.', 'Teach common syllable patterns (closed, open, silent e, consonant-le).'],
  12: ['Practise dividing three-syllable words and reading each syllable before the whole word.', 'Read multisyllabic word lists and short passages with longer words.'],
  13: ['Practise dividing longer words into syllables, including common endings such as -tion.', 'Use multisyllabic reading activities that build from parts to whole words.'],
};

const FOCUS: Record<number, PhonicsFocus[]> = {
  3: ['short-vowels'],
  4: ['digraphs'],
  5: ['blends'],
  6: ['silent-e', 'long-vowels'],
  7: ['r-controlled'],
  9: ['vowel-teams', 'diphthongs'],
  10: ['multisyllabic'],
  11: ['multisyllabic'],
  12: ['multisyllabic'],
  13: ['multisyllabic'],
};

function gradeIndex(g: string | undefined): number {
  if (!g) return -1;
  const norm = g === 'Kindergarten' || g === 'K' ? 'K' : g.replace(/^grade\s*/i, '');
  return PASSAGE_GRADES.indexOf(norm as PassageGrade);
}

function passagesFor(focus: PhonicsFocus[], studentGrade: string | undefined, passages: Passage[], limit = 3): Passage[] {
  if (!focus.length) return [];
  const gi = gradeIndex(studentGrade);
  return passages
    .filter((p) => p.phonicsFocus.some((f) => focus.includes(f)))
    .map((p) => ({ p, d: gi < 0 ? 0 : Math.abs(PASSAGE_GRADES.indexOf(p.grade) - gi) + (PASSAGE_GRADES.indexOf(p.grade) > gi ? 0.5 : 0) }))
    .sort((a, b) => a.d - b.d || a.p.wordCount - b.p.wordCount)
    .slice(0, limit)
    .map((x) => x.p);
}

export function suggestFocus(input: {
  results: SkillSetResult[];
  levels: (setId: number) => Levels;
  errors: ErrorPattern[];
  missed: MissedPattern[];
  studentGrade?: string;
  passages: Passage[];
}): FocusSuggestion[] {
  const scored = input.results.filter((r) => r.max > 0 && r.percent !== null);
  const anyLevels = scored.some((r) => {
    const l = input.levels(r.skillSet);
    return l.strong !== null || l.developing !== null;
  });
  let chosen: { r: SkillSetResult; band: Band; why: string }[];
  if (anyLevels) {
    chosen = scored
      .map((r) => ({ r, band: bandFor(r.percent, input.levels(r.skillSet)) }))
      .filter((x) => x.band === 'needs' || x.band === 'developing')
      .map((x) => {
        const l = input.levels(x.r.skillSet);
        const why = x.band === 'needs' ? `below your "developing" level of ${l.developing}%` : `below your "strong" level of ${l.strong}%`;
        return { ...x, why };
      });
  } else {
    // No levels set: point to the lowest results in this assessment, without labelling them.
    chosen = scored
      .filter((r) => r.score < r.max)
      .sort((a, b) => (a.percent ?? 0) - (b.percent ?? 0))
      .slice(0, 3)
      .map((r) => ({ r, band: 'unclassified' as Band, why: 'one of the lowest results in this assessment (no levels are set in Settings > Quick Phonics)' }));
  }
  return chosen
    .sort((a, b) => (a.r.percent ?? 0) - (b.r.percent ?? 0))
    .map(({ r, band, why }) => {
      const reasons = [`${r.name}: ${r.score}/${r.max} (${r.percent}%), ${why}.`];
      if (r.tasks.length > 1) reasons.push(`Task scores: ${r.tasks.map((t) => `Task ${t.label} ${t.score}/${t.max}`).join(', ')}.`);
      if (r.consonants && r.vowels) reasons.push(`Consonant sounds ${r.consonants.score}/${r.consonants.max}; vowel sounds ${r.vowels.score}/${r.vowels.max}.`);
      const pats = input.missed.filter((m) => m.skillSet === r.skillSet);
      if (pats.length) reasons.push(`Patterns with missed items: ${pats.map((m) => `${m.pattern} (${m.missed} of ${m.total})`).join(', ')}.`);
      const errs = input.errors.filter((e) => e.examples.some((x) => x.skillSet === r.skillSet));
      if (errs.length) reasons.push(`Errors recorded: ${errs.map((e) => `${ERROR_LABEL[e.category].toLowerCase()} (${e.examples.filter((x) => x.skillSet === r.skillSet).length})`).join(', ')}.`);
      const focus = FOCUS[r.skillSet] ?? [];
      return { skillSet: r.skillSet, name: r.name, band, reasons, steps: STEPS[r.skillSet] ?? [], focus, passages: passagesFor(focus, input.studentGrade, input.passages) };
    });
}
