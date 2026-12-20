import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { RimDatabase, useDatabase, db, loadSettings, saveSettings } from '../src/lib/db';
import {
  archiveStudent,
  deleteStudentPermanently,
  restoreStudent,
  saveAssessment,
  saveGroup,
  savePlan,
  saveSession,
  saveStudent,
  recordSkillStatus,
  saveGroupSession,
  deleteTemplate,
  saveTemplate,
} from '../src/lib/repo';
import {
  createBackup,
  validateBackupText,
  restoreBackup,
  undoLastRestore,
  removeSampleData,
  clearAllData,
  countRecords,
} from '../src/lib/backup';
import { loadSampleData, buildSampleData, buildSampleBackup } from '../src/lib/sample';
import { latestSkillStatus, studentsRequiringReview, goalsNeedingUpdate, studentsMakingProgress, summarizeSessions, upcomingItems, fillPeriods } from '../src/lib/insights';
import type { Student } from '../src/lib/types';

let n = 0;
beforeEach(async () => {
  const fresh = new RimDatabase(`test-${++n}`);
  useDatabase(fresh);
  await fresh.open();
});

const student = (first: string, extra: Partial<Student> = {}) =>
  saveStudent({ firstName: first, lastName: 'Test', grade: '2', status: 'active', dateAdded: '2026-01-05', concerns: [], interventionStatus: 'tier-2', targetSkills: [], ...extra });

describe('students', () => {
  it('adds, edits, archives and restores', async () => {
    const s = await student('  Ana ');
    expect(s.firstName).toBe('Ana');
    expect(s.id).toBeTruthy();
    const edited = await saveStudent({ ...s, grade: '3' });
    expect(edited.createdAt).toBe(s.createdAt);
    expect((await db.students.get(s.id))?.grade).toBe('3');
    await archiveStudent(s.id);
    expect((await db.students.get(s.id))?.status).toBe('archived');
    await restoreStudent(s.id);
    expect((await db.students.get(s.id))?.status).toBe('active');
  });

  it('permanent delete removes related records and group membership only for that student', async () => {
    const a = await student('A');
    const b = await student('B');
    await saveAssessment({ studentId: a.id, templateId: 'tpl-phonics', category: 'phonics', date: '2026-02-01', assessmentType: 'x', values: {} });
    await saveAssessment({ studentId: b.id, templateId: 'tpl-phonics', category: 'phonics', date: '2026-02-01', assessmentType: 'x', values: {} });
    await saveSession({ studentId: a.id, date: '2026-02-01', durationMinutes: 20, skill: 's', activity: 'a' });
    await recordSkillStatus({ studentId: a.id, skillId: 'sk-alphabet-1', status: 'developing', date: '2026-02-01' });
    await savePlan({ studentId: a.id, title: 'P', startDate: '2026-02-01', targetSkill: '', strategy: '', frequency: '', duration: '', monitoringMethod: '', status: 'active', goals: [] });
    const g = await saveGroup({ name: 'G', studentIds: [a.id, b.id], targetSkills: [], frequency: '', durationMinutes: 20, schedule: [], active: true });
    await deleteStudentPermanently(a.id);
    expect(await db.students.count()).toBe(1);
    expect(await db.assessments.count()).toBe(1);
    expect(await db.sessions.count()).toBe(0);
    expect(await db.skillRecords.count()).toBe(0);
    expect(await db.plans.count()).toBe(0);
    expect((await db.groups.get(g.id))?.studentIds).toEqual([b.id]);
  });
});

describe('assessments', () => {
  it('stores calculated fluency and never overwrites earlier assessments', async () => {
    const s = await student('F');
    const a1 = await saveAssessment({ studentId: s.id, templateId: 'tpl-fluency', category: 'fluency', date: '2026-01-10', assessmentType: 'PM', values: {}, fluency: { passage: 'P1', seconds: 60, wordsAttempted: 50, errors: 4, wcpm: null, accuracy: null } });
    const a2 = await saveAssessment({ studentId: s.id, templateId: 'tpl-fluency', category: 'fluency', date: '2026-01-24', assessmentType: 'PM', values: {}, fluency: { passage: 'P2', seconds: 90, wordsAttempted: 100, errors: 10, wcpm: 999, accuracy: 1 } });
    expect(a1.fluency?.wcpm).toBe(46);
    expect(a1.fluency?.accuracy).toBe(92);
    expect(a2.fluency?.wcpm).toBe(60); // recalculated, not trusted from input
    expect(await db.assessments.count()).toBe(2);
    await saveAssessment({ ...a1, notes: 'edited' });
    expect(await db.assessments.count()).toBe(2);
    expect((await db.assessments.get(a2.id))?.fluency?.passage).toBe('P2');
  });

  it('invalid fluency input is stored with null results, not NaN', async () => {
    const s = await student('Z');
    const a = await saveAssessment({ studentId: s.id, templateId: 'tpl-fluency', category: 'fluency', date: '2026-01-10', assessmentType: 'PM', values: {}, fluency: { passage: 'P', seconds: 0, wordsAttempted: 10, errors: 0, wcpm: null, accuracy: null } });
    expect(a.fluency?.wcpm).toBeNull();
    expect(a.fluency?.accuracy).toBeNull();
  });

  it('custom templates cannot be deleted while in use', async () => {
    const s = await student('T');
    const t = await saveTemplate({ name: 'Rhyme check', category: 'custom', builtIn: false, order: 9, fields: [{ id: 'r', label: 'Rhymes', kind: 'score' }] });
    await saveAssessment({ studentId: s.id, templateId: t.id, category: 'custom', date: '2026-01-10', assessmentType: 'x', values: { r: { correct: 3, total: 5 } } });
    expect((await deleteTemplate(t.id)).ok).toBe(false);
  });
});

describe('skills and insights', () => {
  it('latest skill status uses the most recent record and keeps history', async () => {
    const s = await student('S');
    await recordSkillStatus({ studentId: s.id, skillId: 'k1', status: 'introduced', date: '2026-01-01' });
    await recordSkillStatus({ studentId: s.id, skillId: 'k1', status: 'needs-review', date: '2026-03-01' });
    await recordSkillStatus({ studentId: s.id, skillId: 'k1', status: 'developing', date: '2026-02-01' });
    const latest = latestSkillStatus(await db.skillRecords.toArray());
    expect(latest.get(`${s.id}|k1`)?.status).toBe('needs-review');
    expect(await db.skillRecords.count()).toBe(3);
  });

  it('review, goal and progress insights are derived only from data', async () => {
    const s = await student('R', { nextAssessmentDate: '2026-03-01' });
    const plan = await savePlan({
      studentId: s.id, title: 'Plan', startDate: '2026-01-01', reviewDate: '2026-02-01', targetSkill: 'x', strategy: '', frequency: '', duration: '', monitoringMethod: '', status: 'active',
      goals: [
        { id: '', description: 'up', baseline: 20, target: 40, status: 'in-progress', progress: [{ id: '', date: '2026-02-20', value: 30 }] },
        { id: '', description: 'stale', baseline: 1, target: 5, status: 'in-progress', progress: [] },
      ],
    });
    const today = '2026-03-10';
    const reasons = studentsRequiringReview([s], [plan], new Map(), today);
    expect(reasons.map((r) => r.kind).sort()).toEqual(['assessment-due', 'plan-review']);
    const stale = goalsNeedingUpdate([plan], today, 21);
    expect(stale.map((g) => g.goal.description)).toEqual(['stale']);
    expect(studentsMakingProgress([plan]).has(s.id)).toBe(true);
    const upcoming = upcomingItems([{ ...s, nextAssessmentDate: '2026-03-15' }], [], today);
    expect(upcoming).toHaveLength(1);
  });

  it('summarizes sessions by week and excludes absences', async () => {
    const s = await student('W');
    await saveSession({ studentId: s.id, date: '2026-12-14', durationMinutes: 30, skill: '', activity: '' });
    await saveSession({ studentId: s.id, date: '2026-12-16', durationMinutes: 20, skill: '', activity: '' });
    await saveSession({ studentId: s.id, date: '2026-12-16', durationMinutes: 20, skill: '', activity: '', attendance: 'absent' });
    await saveSession({ studentId: s.id, date: '2026-12-21', durationMinutes: 15, skill: '', activity: '' });
    const weeks = summarizeSessions(await db.sessions.toArray(), 'week');
    expect(weeks).toEqual([
      { period: '2026-12-14', sessions: 2, minutes: 50, students: 1 },
      { period: '2026-12-21', sessions: 1, minutes: 15, students: 1 },
    ]);
    const filled = fillPeriods(weeks, 'week', '2026-12-28', 4);
    expect(filled.map((w) => w.sessions)).toEqual([0, 2, 1, 0]);
    const months = fillPeriods(summarizeSessions(await db.sessions.toArray(), 'month'), 'month', '2027-01-05', 3);
    expect(months.map((m) => m.period)).toEqual(['2026-11-01', '2026-12-01', '2027-01-01']);
  });

  it('group sessions create one record per student with a shared id', async () => {
    const a = await student('GA');
    const b = await student('GB');
    const gsid = await saveGroupSession({ date: '2026-01-05', durationMinutes: 25, skill: 'Blending', activity: 'Game', groupId: 'g1' }, [
      { studentId: a.id, attendance: 'present', performance: 'Independent' },
      { studentId: b.id, attendance: 'absent', performance: 'Independent' },
    ]);
    const rows = await db.sessions.where('groupSessionId').equals(gsid).toArray();
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.studentId === b.id)?.performance).toBeUndefined();
  });
});

describe('backup and restore', () => {
  it('round-trips all records and relationships', async () => {
    const s = await student('B1');
    await saveAssessment({ studentId: s.id, templateId: 'tpl-phonics', category: 'phonics', date: '2026-02-01', assessmentType: 'x', values: { letterId: { correct: 20, total: 26 } } });
    const settings = await loadSettings();
    await saveSettings({ ...settings, teacherName: 'Ms. Example' });
    const backup = await createBackup();
    const text = JSON.stringify(backup);

    await clearAllData();
    expect(await db.students.count()).toBe(0);

    const v = validateBackupText(text);
    expect(v.ok).toBe(true);
    expect(v.counts?.students).toBe(1);
    await restoreBackup(v.backup!, 'replace');
    const restored = await db.assessments.toArray();
    expect(restored[0].studentId).toBe(s.id);
    expect((await loadSettings()).teacherName).toBe('Ms. Example');
  });

  it('merge adds only new records and never overwrites existing ones', async () => {
    const s = await student('Keep');
    const backup = await createBackup();
    await saveStudent({ ...s, firstName: 'Changed locally' });
    const other = await student('Other');
    // backup contains old version of s; merge must keep local edit
    const v = validateBackupText(JSON.stringify(backup));
    await db.students.delete(other.id);
    const r = await restoreBackup(v.backup!, 'merge');
    expect(r.skipped).toBe(1);
    expect(r.added).toBe(0);
    expect((await db.students.get(s.id))?.firstName).toBe('Changed locally');
  });

  it('replace keeps a pre-restore copy that can be undone', async () => {
    await student('Original');
    const empty = validateBackupText(JSON.stringify({ app: 'reading-intervention-manager', formatVersion: 1, data: {} }));
    expect(empty.ok).toBe(true);
    expect(empty.warnings).toContain('This backup contains no records.');
    await restoreBackup(empty.backup!, 'replace');
    expect(await db.students.count()).toBe(0);
    expect(await undoLastRestore()).toBe(true);
    expect((await db.students.toArray())[0].firstName).toBe('Original');
  });

  it('rejects malformed and foreign files with helpful messages', () => {
    expect(validateBackupText('not json').errors[0]).toMatch(/not valid JSON/);
    expect(validateBackupText('[]').ok).toBe(false);
    expect(validateBackupText('{"hello":1}').errors[0]).toMatch(/not created by Reading Intervention Manager/);
    expect(validateBackupText(JSON.stringify({ app: 'reading-intervention-manager', formatVersion: 99, data: {} })).errors[0]).toMatch(/newer version/);
    const bad = validateBackupText(JSON.stringify({ app: 'reading-intervention-manager', formatVersion: 1, data: { students: [{ id: 'x' }], assessments: 'oops' } }));
    expect(bad.ok).toBe(false);
    expect(bad.errors.join(' ')).toMatch(/missing "firstName"/);
    expect(bad.errors.join(' ')).toMatch(/not a list/);
    const dup = validateBackupText(JSON.stringify({ app: 'reading-intervention-manager', formatVersion: 1, data: { groups: [{ id: 'g', name: 'a' }, { id: 'g', name: 'b' }] } }));
    expect(dup.errors.join(' ')).toMatch(/duplicated/);
    const badDate = validateBackupText(JSON.stringify({ app: 'reading-intervention-manager', formatVersion: 1, data: { sessions: [{ id: 's', studentId: 'x', date: '2026-13-45' }] } }));
    expect(badDate.errors.join(' ')).toMatch(/invalid date/);
  });

  it('warns about orphaned records', () => {
    const v = validateBackupText(JSON.stringify({ app: 'reading-intervention-manager', formatVersion: 1, data: { sessions: [{ id: 's', studentId: 'missing', date: '2026-01-01' }] } }));
    expect(v.ok).toBe(true);
    expect(v.warnings.join(' ')).toMatch(/refer to a student not in this backup/);
  });

  it('a failed restore leaves existing data untouched (atomic)', async () => {
    await student('Safe');
    const before = await db.students.count();
    const backup = await createBackup();
    // two students with the same id make bulkAdd fail inside the transaction
    backup.data.students = [backup.data.students[0], backup.data.students[0]];
    backup.data.groups = [{ id: 'g', name: 'G' } as never];
    await expect(restoreBackup(backup, 'replace')).rejects.toBeTruthy();
    expect(await db.students.count()).toBe(before);
    expect(await db.groups.count()).toBe(0);
  });
});

describe('sample data', () => {
  it('loads fictional records flagged as sample and removes them without touching user records', async () => {
    const mine = await student('Mine');
    const g = await saveGroup({ name: 'Mixed', studentIds: [mine.id], targetSkills: [], frequency: '', durationMinutes: 20, schedule: [], active: true });
    const added = await loadSampleData();
    expect(added).toBeGreaterThan(50);
    expect(await loadSampleData()).toBe(0); // not loaded twice
    const sampleStudents = await db.students.filter((s) => s.isSample === true).toArray();
    expect(sampleStudents).toHaveLength(5);
    expect(new Set(sampleStudents.map((s) => s.grade)).size).toBe(5);
    await db.groups.update(g.id, { studentIds: [mine.id, sampleStudents[0].id] });
    await removeSampleData();
    expect(await db.students.count()).toBe(1);
    expect(await db.assessments.count()).toBe(0);
    expect((await db.groups.get(g.id))?.studentIds).toEqual([mine.id]);
  });

  it('sample data references are internally consistent and valid as a backup', () => {
    const data = buildSampleData('2026-12-20');
    const ids = new Set(data.students.map((s) => s.id as string));
    for (const t of ['assessments', 'skillRecords', 'plans', 'sessions'] as const) {
      for (const r of data[t]) expect(ids.has(r.studentId as string)).toBe(true);
    }
    for (const r of data.assessments) {
      if (r.category === 'fluency') expect(typeof (r.fluency as { wcpm: number }).wcpm).toBe('number');
    }
    const v = validateBackupText(JSON.stringify(buildSampleBackup('2026-12-20')));
    expect(v.ok).toBe(true);
    expect(v.warnings).toEqual([]);
    expect(countRecords(v.backup!.data)).toBeGreaterThan(100);
  });
});
