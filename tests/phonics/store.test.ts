import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { RimDatabase, useDatabase, db, loadSettings } from '../../src/lib/db';
import { saveStudent, deleteStudentPermanently } from '../../src/lib/repo';
import { createBackup, validateBackupText, restoreBackup, removeSampleData } from '../../src/lib/backup';
import { loadSampleData } from '../../src/lib/sample';
import { FORM_A, FORM_B } from '../../src/lib/phonics/forms';
import { ALL_SETS, QPA_TEMPLATE_ID, responseForPoints } from '../../src/lib/phonics/scoring';
import {
  copyForm,
  deleteCustomForm,
  deleteDraft,
  editResult,
  finishDraft,
  pauseDraft,
  resultsFor,
  saveConfig,
  saveCustomForm,
  saveDraft,
  setResponse,
  startAssessment,
  allConfigs,
  allForms,
} from '../../src/lib/phonics/store';
import { compareResults, latestBySet, movement, previousBySet, setHistory, summaries } from '../../src/lib/phonics/history';
import { phonicsItemsCsv, phonicsResultsCsv } from '../../src/lib/phonics/csv';
import type { PhonicsDraft, PhonicsForm } from '../../src/lib/phonics/types';
import type { Student } from '../../src/lib/types';

let n = 0;
beforeEach(async () => {
  const fresh = new RimDatabase(`phonics-${++n}`);
  useDatabase(fresh);
  await fresh.open();
});

const student = (first = 'Jordan') =>
  saveStudent({ firstName: first, lastName: 'Test', grade: '1', status: 'active', dateAdded: '2026-09-01', concerns: [], interventionStatus: 'tier-2', targetSkills: [] } as unknown as Student);

/** Scores every item in the draft's skill sets: the first `wrong` items of each task incorrect. */
function scoreAll(d: PhonicsDraft, wrong = 0): PhonicsDraft {
  let out = d;
  for (const t of d.form.tasks.filter((x) => d.skillSets.includes(x.skillSet))) {
    t.items.forEach((it, i) => {
      out = t.scoring.method === 'parts' ? setResponse(out, responseForPoints(t, it.id, i < wrong ? 1 : 2)) : setResponse(out, { itemId: it.id, mark: i < wrong ? 'incorrect' : 'correct', errorCategory: i < wrong ? t.defaultError : undefined });
    });
  }
  return out;
}

describe('drafts, pause and resume', () => {
  it('starts a draft that is not part of history, and resumes with every response kept', async () => {
    const s = await student();
    let d = await startAssessment({ studentId: s.id, date: '2027-01-10', form: FORM_A, mode: 'full', skillSets: ALL_SETS });
    expect(d.current).toEqual({ taskId: 's1a', itemIndex: 0 });
    d = setResponse(d, { itemId: 'qpa-a-s1a-1', mark: 'correct' });
    d = setResponse(d, { itemId: 'qpa-a-s1a-2', mark: 'incorrect', errorCategory: 'letter-confusion', response: 'n', note: 'Reversed' });
    d = await pauseDraft({ ...d, current: { taskId: 's1a', itemIndex: 2 } });
    expect(d.pausedAt).toBeTruthy();
    expect(await resultsFor(s.id)).toEqual([]);
    expect(await db.assessments.count()).toBe(0);
    const resumed = (await db.phonicsDrafts.get(d.id))!;
    expect(resumed.responses['qpa-a-s1a-2']).toMatchObject({ mark: 'incorrect', response: 'n', note: 'Reversed', errorCategory: 'letter-confusion' });
    expect(resumed.current.itemIndex).toBe(2);
  });

  it('clearing a response removes it', async () => {
    const s = await student();
    let d = await startAssessment({ studentId: s.id, form: FORM_A, mode: 'single', skillSets: [1] });
    d = setResponse(d, { itemId: 'qpa-a-s1a-1', mark: 'correct' });
    d = setResponse(d, { itemId: 'qpa-a-s1a-1', mark: null });
    expect(d.responses).toEqual({});
  });

  it('refuses a draft without a student or skill sets; ignores skill sets the form lacks', async () => {
    await expect(startAssessment({ studentId: '', form: FORM_A, mode: 'full', skillSets: ALL_SETS })).rejects.toThrow(/student/);
    const s = await student();
    await expect(startAssessment({ studentId: s.id, form: FORM_A, mode: 'selected', skillSets: [] })).rejects.toThrow(/skill set/);
    const d = await startAssessment({ studentId: s.id, form: FORM_A, mode: 'selected', skillSets: [13, 3, 3, 99] });
    expect(d.skillSets).toEqual([3, 13]);
    expect(d.current.taskId).toBe('s3a');
  });
});

describe('finishing and history', () => {
  it('cannot finish while items are unscored; finishing saves a new assessment and removes the draft', async () => {
    const s = await student();
    let d = await startAssessment({ studentId: s.id, date: '2027-01-10', form: FORM_A, mode: 'full', skillSets: ALL_SETS });
    await expect(finishDraft(d)).rejects.toThrow(/not scored yet/);
    d = await saveDraft(scoreAll(d, 2));
    const a = await finishDraft(d);
    expect(await db.phonicsDrafts.count()).toBe(0);
    expect(a).toMatchObject({ templateId: QPA_TEMPLATE_ID, category: 'phonics', date: '2027-01-10', assessmentType: 'Full Phonics Assessment' });
    expect(a.values.ss3).toEqual({ correct: 26, total: 30 }); // A 8/10 + B 18/20 (two items at 1 point)
    expect(a.values.ss3a).toEqual({ correct: 8, total: 10 });
    expect(a.values.ss3b).toEqual({ correct: 18, total: 20 });
    expect(a.values.ss2Consonants).toBeDefined();
    expect(a.quickPhonics!.results).toHaveLength(13);
    expect(a.quickPhonics!.form.version).toBe('1.3');
  });

  it('a second assessment never overwrites the first; history and comparisons by skill set', async () => {
    const s = await student();
    const first = await finishDraft(scoreAll(await startAssessment({ studentId: s.id, date: '2027-01-10', form: FORM_A, mode: 'full', skillSets: ALL_SETS }), 4));
    const second = await finishDraft(scoreAll(await startAssessment({ studentId: s.id, date: '2027-02-10', form: FORM_B, mode: 'selected', skillSets: [3, 9] }), 1));
    const list = await resultsFor(s.id);
    expect(list.map((a) => a.id)).toEqual([first.id, second.id]);
    const sums = summaries(list);
    expect(latestBySet(sums).get(3)!.s.id).toBe(second.id);
    expect(latestBySet(sums).get(1)!.s.id).toBe(first.id); // not reassessed: the earlier result stays the latest
    expect(previousBySet(sums).get(3)!.s.id).toBe(first.id);
    expect(setHistory(sums, 3).map((h) => [h.date, h.score, h.max, h.tasks.map((t) => t.score)])).toEqual([
      ['2027-01-10', 22, 30, [6, 16]],
      ['2027-02-10', 28, 30, [9, 19]],
    ]);
    const cmp = compareResults(sums[0], sums[1]);
    expect(cmp.sameForm).toBe(false);
    expect(cmp.changes.find((c) => c.skillSet === 3)!.change).toBe(20);
    expect(cmp.changes.find((c) => c.skillSet === 1)!.after).toBeNull();
    expect(movement(sums).up.map((c) => c.skillSet)).toEqual([9, 3]);
  });

  it('editing a result works on a draft copy and updates only that result', async () => {
    const s = await student();
    const a = await finishDraft(scoreAll(await startAssessment({ studentId: s.id, date: '2027-01-10', form: FORM_A, mode: 'single', skillSets: [4] }), 3));
    const other = await finishDraft(scoreAll(await startAssessment({ studentId: s.id, date: '2027-01-11', form: FORM_A, mode: 'single', skillSets: [4] }), 0));
    let d = await editResult(a.id);
    expect(d.editingAssessmentId).toBe(a.id);
    expect((await editResult(a.id)).id).toBe(d.id); // one edit draft per result
    expect((await db.assessments.get(a.id))!.values.ss4).toEqual({ correct: 14, total: 20 });
    d = setResponse(d, { itemId: 'qpa-a-s4a-1', mark: 'self-corrected' });
    const saved = await finishDraft(d);
    expect(saved.id).toBe(a.id);
    expect(saved.values.ss4).toEqual({ correct: 15, total: 20 });
    expect(await db.assessments.count()).toBe(2);
    expect((await db.assessments.get(other.id))!.values.ss4).toEqual({ correct: 20, total: 20 });
  });

  it('deleting a draft or a student removes drafts; results of other students stay', async () => {
    const s = await student();
    const t = await student('Other');
    const d = await startAssessment({ studentId: s.id, form: FORM_A, mode: 'full', skillSets: ALL_SETS });
    await startAssessment({ studentId: s.id, form: FORM_A, mode: 'full', skillSets: ALL_SETS });
    await finishDraft(scoreAll(await startAssessment({ studentId: t.id, form: FORM_A, mode: 'single', skillSets: [1] })));
    await deleteDraft(d.id);
    expect(await db.phonicsDrafts.count()).toBe(1);
    await deleteStudentPermanently(s.id);
    expect(await db.phonicsDrafts.count()).toBe(0);
    expect(await resultsFor(t.id)).toHaveLength(1);
  });
});

describe('custom item sets and custom assessments', () => {
  it('copies a built-in form without changing it; edits count the version up; results keep their copy', async () => {
    const before = JSON.stringify(FORM_A);
    const copy = await copyForm(FORM_A, 'My short vowel words');
    expect(copy).toMatchObject({ builtIn: false, basedOn: 'qpa-a', version: '1' });
    expect(JSON.stringify(FORM_A)).toBe(before);
    const s3a = copy.tasks.find((t) => t.id === 's3a')!;
    s3a.items[0] = { ...s3a.items[0], display: 'jam', expected: 'jam' };
    s3a.items.push({ id: `${s3a.items[0].id}-x`, display: 'pod', expected: 'pod' });
    const saved = await saveCustomForm(copy);
    expect(saved.version).toBe('2');
    expect((await allForms()).map((f) => f.name)).toEqual(['Form A', 'Form B', 'My short vowel words']);
    const s = await student();
    const a = await finishDraft(scoreAll(await startAssessment({ studentId: s.id, form: saved, mode: 'single', skillSets: [3] })));
    expect(a.values.ss3a).toEqual({ correct: 11, total: 11 });
    await deleteCustomForm(saved.id);
    expect((await db.assessments.get(a.id))!.quickPhonics!.form.tasks.find((t) => t.id === 's3a')!.items[0].display).toBe('jam');
  });

  it('refuses invalid item sets and changes to built-in forms', async () => {
    const copy = await copyForm(FORM_B, 'Empty');
    copy.tasks[0].items = [];
    await expect(saveCustomForm(copy)).rejects.toThrow(/has no items/);
    await expect(saveCustomForm({ ...(FORM_A as PhonicsForm), builtIn: false, createdAt: '', updatedAt: '' } as never)).rejects.toThrow(/Built-in forms cannot be changed/);
  });

  it('saves custom assessment configurations without changing the built-in ones', async () => {
    const c = await saveConfig({ id: 'my-cfg', name: '  Digraph check ', skillSets: [4, 4, 2, 20] });
    expect(c).toMatchObject({ name: 'Digraph check', skillSets: [2, 4], builtIn: false });
    await expect(saveConfig({ id: 'qpc-full', name: 'x', skillSets: [1] })).rejects.toThrow(/Built-in/);
    await expect(saveConfig({ id: 'y', name: 'x', skillSets: [] })).rejects.toThrow(/skill set/);
    const all = await allConfigs();
    expect(all.find((x) => x.id === 'qpc-full')!.skillSets).toHaveLength(13);
    expect(all.at(-1)!.name).toBe('Digraph check');
  });
});

describe('backups, exports and older data', () => {
  it('backs up and restores results, drafts, item sets and configurations', async () => {
    const s = await student();
    const a = await finishDraft(scoreAll(await startAssessment({ studentId: s.id, date: '2027-01-10', form: FORM_A, mode: 'full', skillSets: ALL_SETS }), 1));
    const d = await saveDraft(setResponse(await startAssessment({ studentId: s.id, form: FORM_B, mode: 'single', skillSets: [2] }), { itemId: 'qpa-b-s2a-1', mark: 'incorrect', note: 'Said /g/' }));
    const f = await copyForm(FORM_A, 'Copy');
    await saveConfig({ id: 'cfg', name: 'Mine', skillSets: [1, 2] });
    const backup = await createBackup();
    const text = JSON.stringify(backup);
    const v = validateBackupText(text);
    expect(v.ok).toBe(true);
    await restoreBackup(v.backup!, 'replace');
    expect((await db.assessments.get(a.id))!.quickPhonics!.responses).toEqual(a.quickPhonics!.responses);
    expect((await db.phonicsDrafts.get(d.id))!.responses['qpa-b-s2a-1'].note).toBe('Said /g/');
    expect((await db.phonicsForms.get(f.id))!.name).toBe('Copy');
    expect((await db.phonicsConfigs.get('cfg'))!.skillSets).toEqual([1, 2]);
  });

  it('rejects damaged Quick Phonics records', () => {
    const bad = validateBackupText(
      JSON.stringify({
        app: 'reading-intervention-manager',
        formatVersion: 1,
        data: {
          students: [{ id: 's', firstName: 'A', grade: '1', status: 'active' }],
          assessments: [{ id: 'a', studentId: 's', templateId: 'tpl-quick-phonics', category: 'phonics', date: '2027-01-01', quickPhonics: { responses: {} } }],
          phonicsForms: [{ id: 'f', name: 'x' }],
          phonicsDrafts: [{ id: 'd', studentId: 's', date: '2027-13-01', form: { tasks: [] }, responses: {}, skillSets: [] }],
        },
      }),
    );
    expect(bad.ok).toBe(false);
    const msg = bad.errors.join(' ');
    expect(msg).toMatch(/damaged Quick Phonics details/);
    expect(msg).toMatch(/has no task list/);
    expect(msg).toMatch(/invalid date/);
  });

  it('restores 1.0, 1.1 and 1.2 backups (no Quick Phonics tables or settings) with defaults', async () => {
    for (const version of ['1.0.0', '1.1.0', '1.2.0']) {
      const old = {
        app: 'reading-intervention-manager',
        formatVersion: 1,
        appVersion: version,
        exportedAt: '2026-11-01T00:00:00.000Z',
        settings: { teacherName: 'Ms. Old', fluency: { defaultSeconds: 90 } },
        data: {
          students: [{ id: 's1', firstName: 'Old', lastName: 'Kid', grade: '3', status: 'active', dateAdded: '2026-09-01', concerns: [], interventionStatus: 'tier-2', targetSkills: [], createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z' }],
          assessments: [{ id: 'a1', studentId: 's1', templateId: 'tpl-phonics', category: 'phonics', date: '2026-10-01', assessmentType: 'Screening', values: { letterId: { correct: 20, total: 26 } }, createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z' }],
        },
      };
      const v = validateBackupText(JSON.stringify(old));
      expect(v.ok, version).toBe(true);
      await restoreBackup(v.backup!, 'replace');
      const settings = await loadSettings();
      expect(settings.phonics).toMatchObject({ strong: null, developing: null, defaultFormId: 'qpa-a' });
      expect(settings.fluency.defaultSeconds).toBe(90);
      expect((await db.assessments.get('a1'))!.values.letterId).toEqual({ correct: 20, total: 26 });
      expect(await resultsFor('s1')).toEqual([]);
    }
  });

  it('exports task scores and item responses to CSV', async () => {
    const s = await student();
    let d = await startAssessment({ studentId: s.id, date: '2027-01-10', form: FORM_A, mode: 'selected', skillSets: [2, 3] });
    d = scoreAll(d, 1);
    d = setResponse(d, { itemId: 'qpa-a-s2a-1', mark: 'incorrect', response: 'n', errorCategory: 'letter-sound', note: 'b/d' });
    await finishDraft(d);
    const map = new Map((await db.students.toArray()).map((x) => [x.id, x]));
    const all = await db.assessments.toArray();
    const rows = phonicsResultsCsv(all, map).replace(/^\uFEFF/, '').split('\r\n').filter(Boolean);
    expect(rows[0]).toMatch(/^Date,Student,Grade,Assessment,Form,Form version,Skill set,Skill set name,Task,Task score,Task max/);
    expect(rows).toHaveLength(4); // 2a, 3a, 3b
    expect(rows[1]).toContain('2027-01-10,Jordan Test,1,Selected skill sets,Form A,1.3,2,Letter Sounds,Task A,25,26');
    expect(rows[1]).toMatch(/,(20|21)\/21,[45]\/5,/);
    expect(rows[3]).toContain(',3,VC and CVC,Task B,19,20,95,');
    const items = phonicsItemsCsv(all, map).replace(/^\uFEFF/, '').split('\r\n').filter(Boolean);
    expect(items).toHaveLength(1 + 26 + 10 + 10);
    expect(items[1]).toContain('qpa-a-s2a-1,r,/r/,r,Incorrect,0,1,n,Incorrect letter sound,b/d');
  });

  it('sample data includes Quick Phonics results, removed with the sample students', async () => {
    await loadSampleData();
    const sampleResults = (await db.assessments.toArray()).filter((a) => a.quickPhonics);
    expect(sampleResults.length).toBeGreaterThanOrEqual(2);
    const mine = await student();
    await startAssessment({ studentId: mine.id, form: FORM_A, mode: 'full', skillSets: ALL_SETS });
    await removeSampleData();
    expect((await db.assessments.toArray()).filter((a) => a.quickPhonics)).toHaveLength(0);
    expect(await db.phonicsDrafts.count()).toBe(1);
  });
});
