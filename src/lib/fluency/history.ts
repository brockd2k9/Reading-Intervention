/**
 * Fluency history for one student. Formal assessments (Assessment records, category 'fluency',
 * including readings entered by hand in 1.0) and practice attempts are kept apart: practice never
 * enters formal trends. Comparisons say when passages differ, because a different or familiar
 * passage can change WCPM without any change in the student's reading.
 */
import { DIFFICULTY_ORDER, GRADE_ORDER, GRADE_LABEL, DIFFICULTY_LABEL } from './labels';
import type { Assessment } from '../types';
import type { PracticeAttempt, PassageGrade, Difficulty } from './types';

export interface FormalReading {
  id: string;
  date: string;
  createdAt: string;
  purpose: string;
  passageTitle: string;
  passageId?: string;
  passageGrade?: PassageGrade;
  passageDifficulty?: Difficulty;
  wcpm: number | null;
  accuracy: number | null;
  wordsAttempted: number | null;
  errors: number | null;
  selfCorrections: number | null;
  seconds: number | null;
  notes?: string;
  /** False for readings typed into the 1.0 assessment form (no word-level detail). */
  detailed: boolean;
  comprehension?: { correct: number; scored: number; total: number };
}

export function formalReadings(assessments: Assessment[], studentId: string): FormalReading[] {
  return assessments
    .filter((a) => a.studentId === studentId && a.category === 'fluency' && a.fluency)
    .map((a) => {
      const f = a.fluency!;
      const d = f.details;
      return {
        id: a.id,
        date: a.date,
        createdAt: a.createdAt,
        purpose: a.assessmentType,
        passageTitle: d?.passageTitle ?? f.passage ?? '',
        passageId: d?.passageId,
        passageGrade: d?.passageGrade,
        passageDifficulty: d?.passageDifficulty,
        wcpm: f.wcpm,
        accuracy: f.accuracy,
        wordsAttempted: f.wordsAttempted,
        errors: f.errors,
        selfCorrections: d ? d.score.selfCorrections : null,
        seconds: f.seconds,
        notes: a.notes,
        detailed: !!d,
        comprehension: d?.comprehension ? { correct: d.comprehension.correct, scored: d.comprehension.scored, total: d.comprehension.responses.length } : undefined,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export interface HistoryFilter {
  from?: string;
  to?: string;
  purpose?: string;
  passageId?: string;
  grade?: PassageGrade;
}

export function filterFormal(list: FormalReading[], f: HistoryFilter): FormalReading[] {
  return list.filter(
    (r) =>
      (!f.from || r.date >= f.from) &&
      (!f.to || r.date <= f.to) &&
      (!f.purpose || r.purpose === f.purpose) &&
      (!f.passageId || r.passageId === f.passageId) &&
      (!f.grade || r.passageGrade === f.grade),
  );
}

export function filterPractice(list: PracticeAttempt[], f: HistoryFilter): PracticeAttempt[] {
  return list.filter((r) => (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to) && (!f.passageId || r.passageId === f.passageId));
}

export type Comparability = 'same-passage' | 'similar' | 'different' | 'unknown';

/**
 * How comparable two readings are. Same passage: comparable but familiarity may raise WCPM.
 * Same grade and at most one difficulty step apart: similar. Otherwise: substantially different.
 */
export function comparability(a: FormalReading, b: FormalReading): { kind: Comparability; note: string } {
  if (a.passageId && a.passageId === b.passageId)
    return { kind: 'same-passage', note: 'Same passage both times. Familiarity with a passage can raise WCPM on a repeat reading.' };
  if (!a.passageGrade || !b.passageGrade || !a.passageDifficulty || !b.passageDifficulty)
    return { kind: 'unknown', note: 'Passage level is not recorded for one of these readings, so the passages may not be comparable.' };
  const g = Math.abs(GRADE_ORDER[a.passageGrade] - GRADE_ORDER[b.passageGrade]);
  const d = Math.abs(DIFFICULTY_ORDER[a.passageDifficulty] - DIFFICULTY_ORDER[b.passageDifficulty]);
  if (g === 0 && d <= 1) return { kind: 'similar', note: 'Different passages at a similar level. Passages still vary, so read small changes with care.' };
  return {
    kind: 'different',
    note: `Different passages (${GRADE_LABEL[a.passageGrade]} ${DIFFICULTY_LABEL[a.passageDifficulty].toLowerCase()} and ${GRADE_LABEL[b.passageGrade]} ${DIFFICULTY_LABEL[b.passageDifficulty].toLowerCase()}). A change in WCPM here does not by itself show improvement or decline.`,
  };
}

export interface ChangeSummary {
  latest: FormalReading | null;
  previous: FormalReading | null;
  wcpmChange: number | null;
  accuracyChange: number | null;
  comparability: { kind: Comparability; note: string } | null;
}

export function latestChange(list: FormalReading[]): ChangeSummary {
  const withScores = list.filter((r) => r.wcpm !== null || r.accuracy !== null);
  const latest = withScores[withScores.length - 1] ?? null;
  const previous = withScores[withScores.length - 2] ?? null;
  const diff = (x: number | null | undefined, y: number | null | undefined) => (x === null || x === undefined || y === null || y === undefined ? null : Math.round((x - y) * 10) / 10);
  return {
    latest,
    previous,
    wcpmChange: diff(latest?.wcpm, previous?.wcpm),
    accuracyChange: diff(latest?.accuracy, previous?.accuracy),
    comparability: latest && previous ? comparability(latest, previous) : null,
  };
}

/** Practice attempts grouped by passage, oldest first, with change from first to latest attempt. */
export function practiceByPassage(list: PracticeAttempt[]) {
  const map = new Map<string, PracticeAttempt[]>();
  for (const a of [...list].sort((x, y) => x.date.localeCompare(y.date) || x.attemptNumber - y.attemptNumber)) {
    const arr = map.get(a.passageId) ?? [];
    arr.push(a);
    map.set(a.passageId, arr);
  }
  return [...map.entries()].map(([passageId, attempts]) => {
    const first = attempts[0];
    const last = attempts[attempts.length - 1];
    const change = first.score.wcpm !== null && last.score.wcpm !== null && attempts.length > 1 ? Math.round((last.score.wcpm - first.score.wcpm) * 10) / 10 : null;
    return { passageId, passageTitle: last.passageTitle, attempts, first, last, wcpmChange: change };
  });
}
