/**
 * Transparent passage suggestions. Every suggestion lists the reasons it was made, the teacher can
 * ignore them, and nothing is assigned automatically. These are not reading-level placements:
 * WCPM alone never sets a reading level.
 */
import { DIFFICULTY_ORDER, GRADE_ORDER, PHONICS_LABEL, toPassageGrade, GRADE_LABEL } from './labels';
import { countPattern } from './patterns';
import { tokenize } from './wordcount';
import type { Passage, PassageGrade, PhonicsFocus } from './types';

export interface RecommendationContext {
  studentGrade: string;
  /** Formal assessments, newest first. */
  formal: { date: string; passageId?: string; passageGrade?: PassageGrade; accuracy: number | null; wcpm: number | null }[];
  practicedPassageIds: Set<string>;
  /** Phonics foci the teacher is working on, with where that came from (shown as the reason). */
  foci: { focus: PhonicsFocus; because: string }[];
  mode: 'assessment' | 'practice';
}

export interface Recommendation {
  passage: Passage;
  score: number;
  reasons: string[];
  cautions: string[];
}

const SKILL_CATEGORY_FOCUS: Record<string, PhonicsFocus[]> = {
  'cat-short-vowels': ['short-vowels'],
  'cat-long-vowels': ['long-vowels', 'silent-e'],
  'cat-blends': ['blends'],
  'cat-digraphs': ['digraphs'],
  'cat-vowel-teams': ['vowel-teams'],
  'cat-r-controlled': ['r-controlled'],
  'cat-syllables': ['multisyllabic'],
};
const DIPHTHONG_SKILL = /(oi|oy|ou|ow)/i;

/** Skills still being learned (introduced, developing, practicing, needs review) → phonics foci. */
export function fociFromSkills(skills: { name: string; categoryId: string; status: string }[]): { focus: PhonicsFocus; because: string }[] {
  const out = new Map<PhonicsFocus, string>();
  const learning = ['introduced', 'developing', 'practicing', 'needs-review'];
  for (const s of skills) {
    if (!learning.includes(s.status)) continue;
    let foci = SKILL_CATEGORY_FOCUS[s.categoryId] ?? [];
    if (s.categoryId === 'cat-vowel-teams' && DIPHTHONG_SKILL.test(s.name) && /oi|oy/i.test(s.name)) foci = ['diphthongs'];
    if (s.categoryId === 'cat-vowel-teams' && /ou \/ ow/i.test(s.name)) foci = ['diphthongs'];
    for (const f of foci) if (!out.has(f)) out.set(f, `Skill Tracker: "${s.name}" is ${s.status.replace('-', ' ')}`);
  }
  return [...out.entries()].map(([focus, because]) => ({ focus, because }));
}

const FOCUS_WORDS: [RegExp, PhonicsFocus][] = [
  [/short vowel|cvc/i, 'short-vowels'],
  [/long vowel/i, 'long-vowels'],
  [/blend/i, 'blends'],
  [/digraph/i, 'digraphs'],
  [/silent e|magic e|vce|cvce/i, 'silent-e'],
  [/r-controlled|r controlled|bossy r/i, 'r-controlled'],
  [/vowel team/i, 'vowel-teams'],
  [/diphthong/i, 'diphthongs'],
  [/multisyllab|syllable/i, 'multisyllabic'],
];

/** Phonics foci named in active intervention plans (title, target skill or goals). */
export function fociFromPlans(plans: { title: string; targetSkill: string; goals: { description: string }[] }[]): { focus: PhonicsFocus; because: string }[] {
  const out = new Map<PhonicsFocus, string>();
  for (const p of plans) {
    const text = [p.title, p.targetSkill, ...p.goals.map((g) => g.description)].join(' ');
    for (const [re, f] of FOCUS_WORDS) if (re.test(text) && !out.has(f)) out.set(f, `Intervention plan "${p.title}"`);
  }
  return [...out.entries()].map(([focus, because]) => ({ focus, because }));
}

export function recommendPassages(passages: Passage[], ctx: RecommendationContext, limit = 6): Recommendation[] {
  const sg = toPassageGrade(ctx.studentGrade);
  const last = ctx.formal.find((f) => f.accuracy !== null);
  const assessed = new Map<string, string>();
  for (const f of ctx.formal) if (f.passageId && !assessed.has(f.passageId)) assessed.set(f.passageId, f.date);

  let target: number | null = sg ? GRADE_ORDER[sg] : null;
  let targetWhy = sg ? `${GRADE_LABEL[sg]} matches the student's grade` : '';
  let preferEasier = false;
  let preferHarder = false;
  if (last && last.accuracy !== null) {
    if (last.accuracy < 90) {
      preferEasier = true;
      if (target !== null && target > 0) {
        target -= 1;
        targetWhy = `One grade below the student's grade, because accuracy on the last assessment (${last.date}) was ${last.accuracy}%`;
      }
    } else if (last.accuracy >= 97) preferHarder = true;
  }

  const recs: Recommendation[] = [];
  for (const p of passages) {
    const reasons: string[] = [];
    const cautions: string[] = [];
    let score = 0;
    const pg = GRADE_ORDER[p.grade];
    if (target !== null) {
      const d = Math.abs(pg - target);
      if (d === 0) {
        score += 3;
        reasons.push(targetWhy.startsWith('One grade') ? targetWhy : `${GRADE_LABEL[p.grade]} matches the student's grade`);
      } else if (d === 1) {
        score += 1;
        reasons.push(`${GRADE_LABEL[p.grade]} is one grade from the suggested level`);
      } else continue;
    }
    const dIdx = DIFFICULTY_ORDER[p.difficulty];
    if (preferEasier && dIdx <= 1) {
      score += 1;
      reasons.push(`${p.difficulty === 'beginning' ? 'Beginning' : 'Developing'} difficulty, since the last accuracy was below 90%`);
    }
    if (preferHarder && dIdx >= 2) {
      score += 1;
      reasons.push(`More challenging text (${p.difficulty}), since the last accuracy was ${last?.accuracy}%`);
    }
    if (ctx.foci.length) {
      const words = tokenize(p.text).words;
      for (const { focus, because } of ctx.foci) {
        const pc = countPattern(words, focus);
        const tagged = p.phonicsFocus.includes(focus);
        const share = words.length ? pc.count / words.length : 0;
        if (tagged || (pc.count >= 5 && share >= 0.12)) {
          score += tagged ? 2.5 : 1.5;
          reasons.push(
            `Practises ${PHONICS_LABEL[focus].toLowerCase()} (${because})${pc.count ? `: ${pc.count} matching word${pc.count === 1 ? '' : 's'}, e.g. ${pc.examples.slice(0, 4).join(', ')}` : ''}`,
          );
        }
      }
    }
    const when = assessed.get(p.id);
    if (when) {
      if (ctx.mode === 'assessment') {
        score -= 4;
        cautions.push(`Already used for an assessment on ${when}. A familiar passage can raise WCPM.`);
      } else {
        score += 0.5;
        reasons.push(`The student read this passage in an assessment on ${when}`);
      }
    }
    if (ctx.practicedPassageIds.has(p.id)) {
      if (ctx.mode === 'assessment') {
        score -= 3;
        cautions.push('The student has practised this passage, so it is familiar.');
      } else reasons.push('Already in the student’s practice history');
    }
    if (!reasons.length) continue;
    recs.push({ passage: p, score, reasons, cautions });
  }
  return recs.sort((a, b) => b.score - a.score || a.passage.title.localeCompare(b.passage.title)).slice(0, limit);
}
