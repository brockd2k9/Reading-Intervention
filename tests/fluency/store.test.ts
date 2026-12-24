import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { RimDatabase, useDatabase, db, loadSettings } from '../../src/lib/db';
import { saveStudent, deleteStudentPermanently, saveAssessment } from '../../src/lib/repo';
import { createBackup, validateBackupText, restoreBackup, clearAllData, removeSampleData } from '../../src/lib/backup';
import { loadSampleData } from '../../src/lib/sample';
import { BUILT_IN_PASSAGES } from '../../src/lib/fluency/passages';
import { fromBuiltIn } from '../../src/lib/fluency/library';
import { DEFAULT_RULES, scoreReading } from '../../src/lib/fluency/scoring';
import { formalReadings, latestChange } from '../../src/lib/fluency/history';
import {
  assignPassage,
  assignmentProgress,
  completeAssignment,
  deleteCustomPassage,
  passageUsage,
  saveCustomPassage,
  saveFormalAssessment,
  savePracticeAttempt,
  toggleFavorite,
  validateCustomPassage,
} from '../../src/lib/fluency/store';
import { fluencyAssessmentsCsv, practiceCsv } from '../../src/lib/fluency/csv';
import type { Passage, WordMark } from '../../src/lib/fluency/types';
import type { Student } from '../../src/lib/types';

let n = 0;
beforeEach(async () => {
  const fresh = new RimDatabase(`fluency-${++n}`);
  useDatabase(fresh);
  await fresh.open();
});

const student = () =>
  saveStudent({ firstName: 'Avery', lastName: 'Test', grade: '2', status: 'active', dateAdded: '2026-09-01', concerns: [], interventionStatus: 'tier-2', targetSkills: [] } as unknown as Student);

const passage = fromBuiltIn(BUILT_IN_PASSAGES.find((p) => p.id === 'flp-2-01')!);
const passage2 = fromBuiltIn(BUILT_IN_PASSAGES.find((p) => p.id === 'flp-2-05')!);

function reading(studentId: string, p: Passage, opts: { date?: string; last?: number; seconds?: number; marks?: WordMark[] } = {}) {
  const marks = opts.marks ?? [{ wordIndex: 3, type: 'substitution' as const }, { wordIndex: 7, type: 'omission' as const, selfCorrected: true }];
  const lastWordIndex = opts.last ?? 59;
  const score = scoreReading({ totalWords: p.wordCount, lastWordIndex, marks, elapsedSeconds: opts.seconds ?? 60, plannedSeconds: 60, rules: DEFAULT_RULES });
  return { studentId, date: opts.date ?? '2027-01-10', passage: p, plannedSeconds: 60, lastWordIndex, marks, rules: DEFAULT_RULES, score, notes: 'Read with expression.' };
}

describe('formal fluency assessments', () => {
  it('saves a scored reading as a new fluency assessment with the passage snapshot', async () => {
    const s = await student();
    const a = await saveFormalAssessment({ ...reading(s.id, passage), purpose: 'benchmark' });
    const stored = (await db.assessments.get(a.id))!;
    expect(stored.category).toBe('fluency');
    expect(stored.assessmentType).toBe('Benchmark');
    expect(stored.fluency?.wordsAttempted).toBe(60);
    expect(stored.fluency?.errors).toBe(1);
    expect(stored.fluency?.wcpm).toBe(59);
    expect(stored.fluency?.accuracy).toBe(98.3);
    expect(stored.fluency?.details?.passageText).toBe(passage.text);
    expect(stored.fluency?.details?.score.selfCorrections).toBe(1);
  });

  it('never overwrites an earlier assessment; editing by id changes only that one', async () => {
    const s = await student();
    const a1 = await saveFormalAssessment({ ...reading(s.id, passage, { date: '2027-01-10' }), purpose: 'progress-monitoring' });
    const a2 = await saveFormalAssessment({ ...reading(s.id, passage2, { date: '2027-01-17', last: 69 }), purpose: 'progress-monitoring' });
    expect(a1.id).not.toBe(a2.id);
    expect(await db.assessments.count()).toBe(2);
    await saveFormalAssessment({ ...reading(s.id, passage, { date: '2027-01-10', last: 49 }), purpose: 'progress-monitoring', id: a1.id });
    expect(await db.assessments.count()).toBe(2);
    expect((await db.assessments.get(a1.id))?.fluency?.wordsAttempted).toBe(50);
    expect((await db.assessments.get(a2.id))?.fluency?.wordsAttempted).toBe(70);
  });

  it('saves zero-word and incomplete readings without invalid numbers', async () => {
    const s = await student();
    const a = await saveFormalAssessment({ ...reading(s.id, passage, { last: -1, marks: [] }), purpose: 'other', incomplete: true });
    const f = (await db.assessments.get(a.id))!.fluency!;
    expect(f.wordsAttempted).toBe(0);
    expect(f.wcpm).toBe(0);
    expect(f.accuracy).toBeNull();
    expect(f.details?.incomplete).toBe(true);
    const z = await saveFormalAssessment({ ...reading(s.id, passage, { seconds: 0 }), purpose: 'other' });
    expect((await db.assessments.get(z.id))!.fluency!.wcpm).toBeNull();
  });

  it('keeps practice out of formal history and trends', async () => {
    const s = await student();
    await saveFormalAssessment({ ...reading(s.id, passage, { date: '2027-01-10', last: 49 }), purpose: 'progress-monitoring' });
    await savePracticeAttempt(reading(s.id, passage2, { date: '2027-01-12', last: 99 }));
    await savePracticeAttempt(reading(s.id, passage2, { date: '2027-01-13', last: 109 }));
    const formal = formalReadings(await db.assessments.toArray(), s.id);
    expect(formal).toHaveLength(1);
    expect(latestChange(formal).previous).toBeNull();
    expect(await db.fluencyPractice.count()).toBe(2);
  });
});

describe('practice and assignments', () => {
  it('numbers practice attempts per student and passage and tracks assignment progress', async () => {
    const s = await student();
    const asg = await assignPassage({ studentId: s.id, passage, kind: 'practice', targetReadings: 3, assignedDate: '2027-01-10' });
    const a1 = await savePracticeAttempt({ ...reading(s.id, passage, { last: 49 }), assignmentId: asg.id });
    const a2 = await savePracticeAttempt({ ...reading(s.id, passage, { last: 59 }), assignmentId: asg.id });
    const other = await savePracticeAttempt(reading(s.id, passage2));
    expect([a1.attemptNumber, a2.attemptNumber, other.attemptNumber]).toEqual([1, 2, 1]);
    let pr = assignmentProgress(asg, await db.fluencyPractice.toArray());
    expect(pr).toEqual({ done: 2, target: 3, reached: false });
    await savePracticeAttempt({ ...reading(s.id, passage), assignmentId: asg.id });
    pr = assignmentProgress(asg, await db.fluencyPractice.toArray());
    expect(pr.reached).toBe(true);
    // Reaching the target does not complete the assignment; the teacher does.
    expect((await db.passageAssignments.get(asg.id))?.status).toBe('active');
    await completeAssignment(asg.id, '2027-01-20');
    expect((await db.passageAssignments.get(asg.id))).toMatchObject({ status: 'complete', completedDate: '2027-01-20' });
    // Editing an attempt keeps its number.
    const edited = await savePracticeAttempt({ ...reading(s.id, passage, { last: 39 }), id: a1.id });
    expect(edited.attemptNumber).toBe(1);
    expect(await db.fluencyPractice.count()).toBe(4);
  });

  it('clamps practice targets and completes a formal assessment assignment when it is saved', async () => {
    const s = await student();
    expect((await assignPassage({ studentId: s.id, passage, kind: 'practice', targetReadings: 500, assignedDate: '2027-01-10' })).targetReadings).toBe(50);
    expect((await assignPassage({ studentId: s.id, passage, kind: 'practice', targetReadings: 0, assignedDate: '2027-01-10' })).targetReadings).toBe(1);
    const fa = await assignPassage({ studentId: s.id, passage, kind: 'assessment', targetReadings: 1, assignedDate: '2027-01-10' });
    await saveFormalAssessment({ ...reading(s.id, passage, { date: '2027-01-12' }), purpose: 'progress-monitoring', assignmentId: fa.id });
    expect((await db.passageAssignments.get(fa.id))?.status).toBe('complete');
  });

  it('deleting a student removes their practice and assignments', async () => {
    const s = await student();
    await assignPassage({ studentId: s.id, passage, kind: 'practice', targetReadings: 3, assignedDate: '2027-01-10' });
    await savePracticeAttempt(reading(s.id, passage));
    await deleteStudentPermanently(s.id);
    expect(await db.fluencyPractice.count()).toBe(0);
    expect(await db.passageAssignments.count()).toBe(0);
  });
});

describe('custom passages and favorites', () => {
  const input = { title: 'Rain Day', text: "It's raining.   We can't go out.\n\n\n\nWe read a well-known book.", grade: '1' as const, difficulty: 'beginning' as const, genre: 'narrative' as const, topic: 'weather' as const, phonicsFocus: ['general' as const], vocabulary: [], questions: [], source: 'typed' as const };

  it('validates, saves with normalized text, edits and deletes while keeping results', async () => {
    expect(validateCustomPassage({ ...input, title: ' ' })).toContain('Enter a title.');
    expect(validateCustomPassage({ ...input, questions: [{ id: 'q', kind: 'mc', prompt: 'Which?', options: ['a', 'b'], answer: 'c' }] }).join(' ')).toMatch(/must be one of its choices/);
    const cp = await saveCustomPassage(input);
    expect(cp.id).toMatch(/^cp-/);
    expect(cp.text).toBe("It's raining. We can't go out.\n\nWe read a well-known book.");
    const edited = await saveCustomPassage({ ...input, id: cp.id, title: 'Rainy Day' });
    expect(edited.id).toBe(cp.id);
    expect(edited.createdAt).toBe(cp.createdAt);
    expect(await db.customPassages.count()).toBe(1);

    const s = await student();
    const p = { ...passage, id: cp.id, text: cp.text, wordCount: 11, builtIn: false };
    const a = await saveFormalAssessment({ ...reading(s.id, p, { last: 10, marks: [] }), purpose: 'other' });
    await toggleFavorite(cp.id);
    expect(await passageUsage(cp.id)).toEqual({ assessments: 1, practice: 0 });
    await deleteCustomPassage(cp.id);
    expect(await db.customPassages.count()).toBe(0);
    expect(await db.passageFavorites.count()).toBe(0);
    expect((await db.assessments.get(a.id))?.fluency?.details?.passageText).toBe(cp.text);
  });

  it('toggles favorites', async () => {
    expect(await toggleFavorite('flp-2-01')).toBe(true);
    expect(await db.passageFavorites.count()).toBe(1);
    expect(await toggleFavorite('flp-2-01')).toBe(false);
    expect(await db.passageFavorites.count()).toBe(0);
  });
});

describe('backup, restore and export with fluency data', () => {
  it('round-trips every fluency table, and merge restore keeps favorites unique', async () => {
    const s = await student();
    await saveFormalAssessment({ ...reading(s.id, passage), purpose: 'benchmark' });
    await savePracticeAttempt(reading(s.id, passage2));
    await assignPassage({ studentId: s.id, passage, kind: 'practice', targetReadings: 3, assignedDate: '2027-01-10' });
    await saveCustomPassage({ title: 'Mine', text: 'A short custom passage.', grade: '1', difficulty: 'beginning', genre: 'narrative', topic: 'school', phonicsFocus: ['general'], vocabulary: [], questions: [], source: 'typed' });
    await toggleFavorite('flp-3-01');
    const text = JSON.stringify(await createBackup());
    const v = validateBackupText(text);
    expect(v.ok).toBe(true);
    expect(v.counts).toMatchObject({ fluencyPractice: 1, passageAssignments: 1, customPassages: 1, passageFavorites: 1 });

    const r = await restoreBackup(v.backup!, 'merge');
    expect(r.added).toBe(0);
    expect(await db.passageFavorites.count()).toBe(1);

    await clearAllData();
    expect(await db.fluencyPractice.count()).toBe(0);
    await restoreBackup(validateBackupText(text).backup!, 'replace');
    expect(await db.fluencyPractice.count()).toBe(1);
    expect(await db.passageAssignments.count()).toBe(1);
    expect(await db.customPassages.count()).toBe(1);
    expect(await db.passageFavorites.count()).toBe(1);
    const a = (await db.assessments.toArray())[0];
    expect(a.fluency?.details?.marks).toHaveLength(2);
    expect((await loadSettings()).fluency.rules.counted.insertion).toBe(false);
  });

  it('restores a 1.1 backup that has no fluency tables or fluency settings', async () => {
    const old = {
      app: 'reading-intervention-manager',
      formatVersion: 1,
      appVersion: '1.1.0',
      exportedAt: '2026-11-01T00:00:00.000Z',
      settings: { teacherName: 'Ms. Old' },
      data: {
        students: [{ id: 's1', firstName: 'Old', lastName: 'Kid', grade: '3', status: 'active', dateAdded: '2026-09-01', concerns: [], interventionStatus: 'tier-2', targetSkills: [], createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z' }],
        assessments: [{ id: 'a1', studentId: 's1', templateId: 'tpl-fluency', category: 'fluency', date: '2026-10-01', assessmentType: 'Benchmark', values: {}, fluency: { passage: 'Old passage', seconds: 60, wordsAttempted: 80, errors: 4, wcpm: 76, accuracy: 95 }, createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z' }],
      },
    };
    const v = validateBackupText(JSON.stringify(old));
    expect(v.ok).toBe(true);
    await restoreBackup(v.backup!, 'replace');
    const settings = await loadSettings();
    expect(settings.teacherName).toBe('Ms. Old');
    expect(settings.fluency.defaultSeconds).toBe(60);
    expect(settings.fluency.rules.counted.substitution).toBe(true);
    const f = formalReadings(await db.assessments.toArray(), 's1');
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ wcpm: 76, detailed: false, passageTitle: 'Old passage' });
  });

  it('rejects malformed fluency records in a backup', () => {
    const bad = validateBackupText(JSON.stringify({ app: 'reading-intervention-manager', formatVersion: 1, data: { passageFavorites: [{ createdAt: 'x' }], fluencyPractice: [{ id: 'p', studentId: 's', passageId: 'x', date: '2027-02-30' }] } }));
    expect(bad.ok).toBe(false);
    expect(bad.errors.join(' ')).toMatch(/passageId/);
    expect(bad.errors.join(' ')).toMatch(/invalid date/);
  });

  it('removing sample data also removes practice recorded for sample students', async () => {
    await loadSampleData();
    const sample = (await db.students.toArray()).find((s) => s.isSample)!;
    await savePracticeAttempt(reading(sample.id, passage));
    const mine = await student();
    await savePracticeAttempt(reading(mine.id, passage));
    await removeSampleData();
    expect((await db.fluencyPractice.toArray()).map((p) => p.studentId)).toEqual([mine.id]);
  });

  it('exports formal results and practice to separate CSV files', async () => {
    const s = await student();
    await saveFormalAssessment({ ...reading(s.id, passage), purpose: 'benchmark' });
    await saveAssessment({ studentId: s.id, templateId: 'tpl-fluency', category: 'fluency', date: '2026-12-01', assessmentType: 'Benchmark', values: {}, fluency: { passage: 'Typed', seconds: 60, wordsAttempted: 40, errors: 0 } } as never);
    await savePracticeAttempt(reading(s.id, passage2));
    const map = new Map((await db.students.toArray()).map((x) => [x.id, x]));
    const csv = fluencyAssessmentsCsv(await db.assessments.toArray(), map).replace(/^\uFEFF/, '').split('\r\n').filter(Boolean);
    expect(csv[0]).toMatch(/^Date,Student,Student grade,Kind,Assessment type,Passage/);
    expect(csv).toHaveLength(3);
    expect(csv[1]).toMatch(/^2026-12-01,Avery Test,2,Formal assessment,Benchmark,Typed/);
    expect(csv[2]).toContain(',59,98.3,');
    const pcsv = practiceCsv(await db.fluencyPractice.toArray(), map).replace(/^\uFEFF/, '').split('\r\n').filter(Boolean);
    expect(pcsv).toHaveLength(2);
    expect(pcsv[1]).toContain('Practice');
  });
});
