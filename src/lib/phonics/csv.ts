/** CSV exports for Quick Phonics Assessments: task scores, and item-level responses. */
import { toCsv } from '../csv';
import type { Assessment, Student } from '../types';
import { ERROR_LABEL, MARK_LABEL, MODE_LABEL } from './labels';
import { itemPoints, pointsPerItem, scoreSession } from './scoring';

const name = (m: Map<string, Student>, id: string) => {
  const s = m.get(id);
  return s ? `${s.firstName} ${s.lastName ?? ''}`.trim() : 'Deleted student';
};
const qpa = (list: Assessment[]) => list.filter((a) => a.quickPhonics).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

/** One row per task, with the skill set total and (Skill Set 2) the consonant and vowel subtotals. */
export function phonicsResultsCsv(assessments: Assessment[], students: Map<string, Student>): string {
  const rows = qpa(assessments).flatMap((a) => {
    const q = a.quickPhonics!;
    return scoreSession(q).flatMap((r) =>
      r.tasks.map((t) => [
        a.date,
        name(students, a.studentId),
        students.get(a.studentId)?.grade ?? '',
        q.configName ?? MODE_LABEL[q.mode],
        q.form.name,
        q.form.version,
        r.skillSet,
        r.name,
        `Task ${t.label}`,
        t.score,
        t.max,
        t.percent,
        r.score,
        r.max,
        r.percent,
        r.consonants ? `${r.consonants.score}/${r.consonants.max}` : '',
        r.vowels ? `${r.vowels.score}/${r.vowels.max}` : '',
        t.counts.correct,
        t.counts['self-corrected'],
        t.counts.partial,
        t.counts.incorrect,
        t.counts['not-attempted'],
        r.stopped ? 'Yes' : 'No',
        q.setNotes?.[String(r.skillSet)] ?? '',
        a.id,
      ]),
    );
  });
  return toCsv(
    [
      'Date',
      'Student',
      'Grade',
      'Assessment',
      'Form',
      'Form version',
      'Skill set',
      'Skill set name',
      'Task',
      'Task score',
      'Task max',
      'Task percent',
      'Skill set score',
      'Skill set max',
      'Skill set percent',
      'Consonant sounds',
      'Vowel sounds',
      'Correct',
      'Self-corrected',
      'Part credit',
      'Incorrect',
      'Not attempted',
      'Stopped early',
      'Skill set notes',
      'Result id',
    ],
    rows,
  );
}

/** One row per item. */
export function phonicsItemsCsv(assessments: Assessment[], students: Map<string, Student>): string {
  const rows = qpa(assessments).flatMap((a) => {
    const q = a.quickPhonics!;
    const included = new Set(q.skillSets);
    return q.form.tasks
      .filter((t) => included.has(t.skillSet))
      .flatMap((t) =>
        t.items.map((it) => {
          const r = q.responses[it.id];
          const mark = r?.mark ?? ((q.stoppedSets ?? []).includes(t.skillSet) ? 'not-attempted' : null);
          return [
            a.date,
            name(students, a.studentId),
            q.form.name,
            t.skillSet,
            `Task ${t.label}`,
            it.id,
            it.display,
            it.expected,
            it.pattern ?? '',
            mark ? MARK_LABEL[mark] : 'Not scored',
            itemPoints(t, r),
            pointsPerItem(t),
            r?.response ?? '',
            r?.errorCategory && (mark === 'incorrect' || mark === 'partial') ? ERROR_LABEL[r.errorCategory] : '',
            r?.note ?? '',
          ];
        }),
      );
  });
  return toCsv(['Date', 'Student', 'Form', 'Skill set', 'Task', 'Item id', 'Item', 'Expected response', 'Pattern', 'Score', 'Points', 'Max points', 'Student response', 'Error category', 'Teacher note'], rows);
}
