/** CSV exports for fluency data. Formal assessments and practice readings are separate files. */
import { toCsv } from '../csv';
import { ERROR_TYPES, type PracticeAttempt } from './types';
import { ERROR_LABELS } from './scoring';
import { GRADE_LABEL, DIFFICULTY_LABEL } from './labels';
import type { Assessment, Student } from '../types';

const name = (m: Map<string, Student>, id: string) => {
  const s = m.get(id);
  return s ? `${s.firstName} ${s.lastName ?? ''}`.trim() : 'Deleted student';
};

export function fluencyAssessmentsCsv(assessments: Assessment[], students: Map<string, Student>): string {
  const rows = assessments
    .filter((a) => a.category === 'fluency' && a.fluency)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((a) => {
      const f = a.fluency!;
      const d = f.details;
      return [
        a.date,
        name(students, a.studentId),
        students.get(a.studentId)?.grade ?? '',
        'Formal assessment',
        a.assessmentType,
        d?.passageTitle ?? f.passage ?? '',
        d ? GRADE_LABEL[d.passageGrade] : (f.passageLevel ?? ''),
        d ? DIFFICULTY_LABEL[d.passageDifficulty] : '',
        d?.passageWordCount ?? '',
        d?.plannedSeconds ?? '',
        f.seconds,
        f.wordsAttempted,
        f.errors,
        d ? d.score.selfCorrections : '',
        f.wcpm,
        f.accuracy,
        ...ERROR_TYPES.map((t) => (d ? d.score.byType[t] : '')),
        d?.rules.name ?? 'Entered on the assessment form',
        d?.comprehension ? `${d.comprehension.correct} of ${d.comprehension.scored} scored (${d.comprehension.responses.length} questions)` : '',
        d?.incomplete ? 'Yes' : '',
        a.notes ?? '',
      ];
    });
  return toCsv(
    ['Date', 'Student', 'Student grade', 'Kind', 'Assessment type', 'Passage', 'Passage grade', 'Passage difficulty', 'Passage words', 'Planned seconds', 'Seconds read', 'Words attempted', 'Errors counted', 'Self-corrections', 'WCPM', 'Accuracy %', ...ERROR_TYPES.map((t) => `${ERROR_LABELS[t]} (marked)`), 'Scoring rules', 'Comprehension', 'Incomplete', 'Comments'],
    rows,
  );
}

export function practiceCsv(list: PracticeAttempt[], students: Map<string, Student>): string {
  const rows = [...list]
    .sort((a, b) => a.date.localeCompare(b.date) || a.attemptNumber - b.attemptNumber)
    .map((p) => [p.date, name(students, p.studentId), 'Practice', p.passageTitle, p.attemptNumber, p.plannedSeconds, p.elapsedSeconds, p.score.wordsAttempted, p.score.countedErrors, p.score.selfCorrections, p.score.wcpm, p.score.accuracy, p.assignmentId ? 'Yes' : 'No', p.notes ?? '']);
  return toCsv(['Date', 'Student', 'Kind', 'Passage', 'Reading number', 'Planned seconds', 'Seconds read', 'Words attempted', 'Errors counted', 'Self-corrections', 'WCPM', 'Accuracy %', 'From an assignment', 'Notes'], rows);
}
