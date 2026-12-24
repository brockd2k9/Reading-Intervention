/**
 * Oral reading fluency scoring. Pure functions, unit-tested.
 *
 * Method (documented in the user guide):
 * - Words attempted = every passage word from the first word up to and including the last word the
 *   student reached (the teacher marks it). Words after that point are not attempted, even if the
 *   passage is longer. Omitted words inside that range are attempted words read incorrectly.
 * - Each passage word can carry one mark (substitution, omission, mispronunciation, hesitation,
 *   teacher-supplied word, repetition). Insertions are extra words between passage words.
 * - Counted errors = marks whose type counts under the scoring rules. By default substitutions,
 *   omissions, mispronunciations, hesitations and teacher-supplied words count; insertions and
 *   repetitions are recorded but do not count. Self-corrected words never count by default.
 * - Counted errors can never exceed words attempted (words correct never drops below 0).
 * - Words correct = words attempted - counted errors.
 * - WCPM = words correct / (elapsed seconds / 60), using the actual elapsed time, rounded to 0.1.
 * - Accuracy = words correct / words attempted x 100, rounded to 0.1. Not available when no word
 *   was attempted. WCPM is not available when no time elapsed. Nothing divides by zero.
 * These are the same formulas as the 1.0 fluency calculator (src/lib/calc.ts).
 */
import { round } from '../calc';
import type { ComprehensionResponse, ComprehensionResult, ErrorType, FluencyScore, PassageQuestion, ScoringRules, WordMark } from './types';
import { ERROR_TYPES } from './types';

export const DEFAULT_RULES: ScoringRules = {
  name: 'Default rules',
  counted: {
    substitution: true,
    omission: true,
    mispronunciation: true,
    hesitation: true,
    'teacher-supplied': true,
    insertion: false,
    repetition: false,
  },
  countSelfCorrections: false,
};

export const RULE_PRESETS: ScoringRules[] = [
  DEFAULT_RULES,
  {
    name: 'Count insertions',
    counted: { ...DEFAULT_RULES.counted, insertion: true },
    countSelfCorrections: false,
  },
  {
    name: 'Count insertions and repetitions',
    counted: { ...DEFAULT_RULES.counted, insertion: true, repetition: true },
    countSelfCorrections: false,
  },
];

export function normalizeRules(r: Partial<ScoringRules> | undefined | null): ScoringRules {
  if (!r || typeof r !== 'object') return DEFAULT_RULES;
  const counted = { ...DEFAULT_RULES.counted };
  for (const t of ERROR_TYPES) if (typeof r.counted?.[t] === 'boolean') counted[t] = r.counted[t];
  return { name: typeof r.name === 'string' && r.name ? r.name : 'Custom rules', counted, countSelfCorrections: !!r.countSelfCorrections };
}

export const ERROR_LABELS: Record<ErrorType, string> = {
  substitution: 'Substitution',
  omission: 'Omission',
  insertion: 'Insertion',
  mispronunciation: 'Mispronunciation',
  hesitation: 'Hesitation',
  repetition: 'Repetition',
  'teacher-supplied': 'Teacher-supplied word',
};

export const ERROR_SHORT: Record<ErrorType, string> = {
  substitution: 'S',
  omission: 'O',
  insertion: 'I',
  mispronunciation: 'M',
  hesitation: 'H',
  repetition: 'R',
  'teacher-supplied': 'T',
};

export const ERROR_HELP: Record<ErrorType, string> = {
  substitution: 'Read a different word.',
  omission: 'Skipped the word.',
  insertion: 'Added a word that is not in the passage (after this word).',
  mispronunciation: 'Said the word incorrectly.',
  hesitation: 'Paused too long on the word (for example about 3 seconds).',
  repetition: 'Repeated the word or phrase.',
  'teacher-supplied': 'You said the word for the student.',
};

export function emptyByType(): Record<ErrorType, number> {
  return { substitution: 0, omission: 0, insertion: 0, mispronunciation: 0, hesitation: 0, repetition: 0, 'teacher-supplied': 0 };
}

export interface ScoreInput {
  totalWords: number;
  /** Index of the last word the student reached; -1 when no word was read. */
  lastWordIndex: number;
  marks: WordMark[];
  elapsedSeconds: number;
  plannedSeconds?: number;
  rules?: ScoringRules;
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

export function scoreReading(input: ScoreInput): FluencyScore {
  const rules = input.rules ?? DEFAULT_RULES;
  const totalWords = finite(input.totalWords) && input.totalWords > 0 ? Math.floor(input.totalWords) : 0;
  const last = finite(input.lastWordIndex) ? Math.floor(input.lastWordIndex) : -1;
  const wordsAttempted = Math.max(0, Math.min(totalWords, last + 1));
  const elapsedSeconds = finite(input.elapsedSeconds) && input.elapsedSeconds > 0 ? round(input.elapsedSeconds, 1) : 0;
  const byType = emptyByType();
  let counted = 0;
  let uncountedMarks = 0;
  let selfCorrections = 0;
  let ignoredMarks = 0;
  const warnings: string[] = [];

  for (const m of input.marks) {
    if (!m || !ERROR_TYPES.includes(m.type) || !finite(m.wordIndex)) continue;
    if (m.wordIndex > last || m.wordIndex < 0 || wordsAttempted === 0) {
      ignoredMarks++;
      continue;
    }
    if (m.selfCorrected) {
      selfCorrections++;
      if (rules.countSelfCorrections && rules.counted[m.type]) counted++;
      continue;
    }
    byType[m.type]++;
    if (rules.counted[m.type]) counted++;
    else uncountedMarks++;
  }

  if (counted > wordsAttempted) {
    warnings.push(`More errors were marked (${counted}) than words attempted (${wordsAttempted}); words correct is set to 0.`);
    counted = wordsAttempted;
  }
  const wordsCorrect = wordsAttempted - counted;
  const wcpm = elapsedSeconds > 0 ? round(wordsCorrect / (elapsedSeconds / 60), 1) : null;
  const accuracy = wordsAttempted > 0 ? round((wordsCorrect / wordsAttempted) * 100, 1) : null;
  const finishedPassage = totalWords > 0 && wordsAttempted === totalWords;

  if (elapsedSeconds <= 0) warnings.push('No reading time was recorded, so WCPM cannot be calculated.');
  if (wordsAttempted === 0) warnings.push('No words were marked as read. Mark the last word the student reached.');
  if (ignoredMarks) warnings.push(`${ignoredMarks} mark(s) after the last word read are not counted.`);
  const planned = finite(input.plannedSeconds) ? input.plannedSeconds : 0;
  if (planned > 0 && elapsedSeconds > 0 && elapsedSeconds < planned - 0.5 && !finishedPassage)
    warnings.push(`The reading stopped before the time was up (${fmtSeconds(elapsedSeconds)} of ${fmtSeconds(planned)}). WCPM uses the actual time.`);
  if (elapsedSeconds > 0 && elapsedSeconds < 15) warnings.push('Very short reading time: WCPM from a short sample is less reliable.');

  return {
    totalWords,
    wordsAttempted,
    countedErrors: counted,
    uncountedMarks,
    selfCorrections,
    wordsCorrect,
    elapsedSeconds,
    wcpm,
    accuracy,
    byType,
    ignoredMarks,
    finishedPassage,
    warnings,
  };
}

/** "1:05" for 65 s; decimals shown only when present ("0:47.3"). */
export function fmtSeconds(s: number): string {
  if (!finite(s) || s < 0) return '–';
  const whole = Math.floor(s + 1e-9);
  const tenth = Math.round((s - whole) * 10);
  const m = Math.floor(whole / 60);
  const sec = whole % 60;
  const base = `${m}:${String(sec).padStart(2, '0')}`;
  return tenth > 0 && tenth < 10 ? `${base}.${tenth}` : base;
}

/** Toggle or replace the mark on a word (one word mark per word; insertions are kept separately). */
export function setMark(marks: WordMark[], mark: WordMark | null, wordIndex: number, insertion = false): WordMark[] {
  const rest = marks.filter((m) => !(m.wordIndex === wordIndex && (m.type === 'insertion') === insertion));
  return mark ? [...rest, mark].sort((a, b) => a.wordIndex - b.wordIndex) : rest;
}

export function wordMark(marks: WordMark[], wordIndex: number): WordMark | undefined {
  return marks.find((m) => m.wordIndex === wordIndex && m.type !== 'insertion');
}

export function insertionsAfter(marks: WordMark[], wordIndex: number): WordMark | undefined {
  return marks.find((m) => m.wordIndex === wordIndex && m.type === 'insertion');
}

// ---------- comprehension ----------

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{N}' ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Objective questions (multiple choice, true/false) are graded automatically when there is a key.
 * Short-answer and open responses are always scored by the teacher (score null until they do).
 * A teacher score that is already set is kept.
 */
export function gradeComprehension(questions: PassageQuestion[], responses: ComprehensionResponse[]): ComprehensionResult {
  const out: ComprehensionResponse[] = [];
  for (const q of questions) {
    const r = responses.find((x) => x.questionId === q.id) ?? { questionId: q.id, response: '', score: null, auto: false };
    const objective = (q.kind === 'mc' || q.kind === 'tf') && !!q.answer;
    if (objective && !(r.score !== null && !r.auto)) {
      const answered = r.response.trim() !== '';
      out.push({ ...r, score: answered ? (norm(r.response) === norm(q.answer!) ? 1 : 0) : null, auto: answered });
    } else out.push({ ...r, auto: objective ? r.auto : false });
  }
  const scored = out.filter((r) => r.score !== null);
  const answeredOrScored = out.filter((r) => r.response.trim() !== '' || r.score !== null);
  return {
    responses: out,
    scored: scored.length,
    correct: round(scored.reduce((n, r) => n + (r.score ?? 0), 0), 2),
    unscored: answeredOrScored.filter((r) => r.score === null).length,
  };
}
