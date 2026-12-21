import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { RimDatabase, useDatabase, db } from '../../src/lib/db';
import { saveStudent, deleteStudentPermanently } from '../../src/lib/repo';
import { createBackup, validateBackupText, restoreBackup, clearAllData } from '../../src/lib/backup';
import {
  saveImportTemplate,
  duplicateImportTemplate,
  deleteImportTemplate,
  setTemplateArchived,
  exportTemplatesJson,
  parseTemplatesJson,
  saveImportedAssessment,
  updateImportedItems,
  storeDocument,
  deleteAllDocuments,
  validateTemplate,
} from '../../src/lib/importer/store';
import { buildDetails, gradeItem } from '../../src/lib/importer/grading';
import { DEFAULT_RULES } from '../../src/lib/importer/recognize';
import type { ImportTemplate } from '../../src/lib/importer/types';

let n = 0;
beforeEach(async () => {
  const fresh = new RimDatabase(`imp-test-${++n}`);
  useDatabase(fresh);
  await fresh.open();
});

const tpl = (over: Partial<ImportTemplate> = {}): ImportTemplate => ({
  id: 'tpl-1',
  name: 'Week 4 Spelling',
  type: 'spelling',
  form: 'Form A',
  sections: [{ id: 'sec-1', name: 'Words', tasks: [] }],
  questions: [
    { id: 'q1', sectionId: 'sec-1', label: '1', prompt: '', kind: 'spelling', points: 1, answerKey: { accepted: ['ship'] } },
    { id: 'q2', sectionId: 'sec-1', label: '2', prompt: '', kind: 'spelling', points: 1, answerKey: { accepted: ['chop'] } },
  ],
  rules: { ...DEFAULT_RULES },
  hasComments: false,
  formLabels: [],
  linkedTemplateId: 'imp-tpl-1',
  archived: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
});

const student = (first: string) => saveStudent({ firstName: first, lastName: 'Test', grade: '2', status: 'active', dateAdded: '2026-01-05', concerns: [], interventionStatus: 'tier-2', targetSkills: [] });

async function grade(t: ImportTemplate, answers: string[]) {
  const items = t.questions.map((q, i) => gradeItem(q, { source: 'text-layer', recognized: answers[i] ?? null, confidence: null, blank: !answers[i] }, t.rules));
  return buildDetails({ template: t, items, sourceKind: 'text', sourceFileName: 'a.pdf' });
}

describe('template library', () => {
  it('validates templates and refuses invented structure problems', () => {
    expect(validateTemplate(tpl())).toEqual([]);
    expect(validateTemplate(tpl({ name: ' ' }))[0]).toMatch(/name/);
    const bad = tpl();
    bad.questions[0] = { ...bad.questions[0], kind: 'multiple-choice', options: ['A', 'B'], answerKey: { accepted: ['C'] } };
    expect(validateTemplate(bad).join(' ')).toMatch(/not one of the choices/);
  });

  it('saves with a linked assessment type, duplicates, archives and deletes', async () => {
    const t = await saveImportTemplate(tpl());
    const linked = await db.templates.get('imp-tpl-1');
    expect(linked?.importTemplateId).toBe(t.id);
    expect(linked?.category).toBe('spelling');
    expect(linked?.fields.map((f) => [f.id, f.defaultTotal])).toEqual([
      ['sec-1', 2],
      ['total', 2],
    ]);
    const copy = await duplicateImportTemplate(t.id);
    expect(copy.id).not.toBe(t.id);
    expect(copy.name).toBe('Week 4 Spelling (copy)');
    expect(copy.questions.map((q) => q.answerKey?.accepted[0])).toEqual(['ship', 'chop']);
    expect(copy.sections[0].id).not.toBe('sec-1');
    expect(copy.questions.every((q) => q.sectionId === copy.sections[0].id)).toBe(true);
    await setTemplateArchived(t.id, true);
    expect((await db.importTemplates.get(t.id))?.archived).toBe(true);
    expect((await deleteImportTemplate(copy.id)).ok).toBe(true);
    expect(await db.templates.get(copy.linkedTemplateId)).toBeUndefined();
  });

  it('exports and imports templates as JSON with new ids', async () => {
    const t = await saveImportTemplate(tpl());
    const json = exportTemplatesJson([t]);
    const parsed = parseTemplatesJson(json);
    expect(parsed.errors).toEqual([]);
    expect(parsed.templates).toHaveLength(1);
    expect(parsed.templates[0].id).not.toBe(t.id);
    expect(parsed.templates[0].questions[1].answerKey?.accepted).toEqual(['chop']);
    expect(parseTemplatesJson('{"app":"x"}').errors[0]).toMatch(/not an assessment template file/);
    expect(parseTemplatesJson('nope').errors[0]).toMatch(/not valid JSON/);
  });
});

describe('saving results', () => {
  it('adds a new assessment each time, to the chosen student only, and blocks unresolved answers', async () => {
    const t = await saveImportTemplate(tpl());
    const a = await student('Ana');
    const b = await student('Ben');
    const d1 = await grade(t, ['ship', 'chp']);
    const r1 = await saveImportedAssessment({ studentId: a.id, date: '2026-03-01', assessmentType: 'Progress monitoring', template: t, details: d1 });
    const r2 = await saveImportedAssessment({ studentId: a.id, date: '2026-03-08', assessmentType: 'Progress monitoring', template: t, details: await grade(t, ['ship', 'chop']) });
    expect(r1.id).not.toBe(r2.id);
    const rows = await db.assessments.where('studentId').equals(a.id).toArray();
    expect(rows).toHaveLength(2);
    expect(await db.assessments.where('studentId').equals(b.id).count()).toBe(0);
    const first = rows.find((r) => r.id === r1.id)!;
    expect(first.values['sec-1']).toEqual({ correct: 1, total: 2 });
    expect(first.values.total).toEqual({ correct: 1, total: 2 });
    expect(first.imported?.items.map((i) => i.response)).toEqual(['ship', 'chp']);
    expect(first.category).toBe('spelling');

    // An unresolved (uncertain) item cannot be saved
    const unresolved = await grade(t, ['ship', 'chop']);
    unresolved.items[0] = { ...unresolved.items[0], status: 'uncertain' };
    await expect(saveImportedAssessment({ studentId: a.id, date: '2026-03-09', assessmentType: 'x', template: t, details: unresolved })).rejects.toThrow(/uncertain/);
    await expect(saveImportedAssessment({ studentId: 'nobody', date: '2026-03-09', assessmentType: 'x', template: t, details: d1 })).rejects.toThrow(/student/);

    // Templates in use cannot be deleted (archive instead); editing keeps old fields readable
    expect(await deleteImportTemplate(t.id)).toEqual({ ok: false, inUse: 2 });
    const edited = await saveImportTemplate({ ...t, sections: [{ id: 'sec-2', name: 'New words', tasks: [] }], questions: t.questions.map((q) => ({ ...q, sectionId: 'sec-2' })) });
    const linked = await db.templates.get(edited.linkedTemplateId);
    expect(linked?.fields.map((f) => f.id)).toEqual(['sec-2', 'total', 'sec-1']);
    // History snapshot is unchanged
    expect((await db.assessments.get(r1.id))?.imported?.sections[0].name).toBe('Words');

    // A teacher adjustment recalculates this record only
    const saved = (await db.assessments.get(r1.id))!;
    const items = saved.imported!.items.map((i) => (i.questionId === 'q2' ? { ...i, score: 1, outcome: 'correct' as const, status: 'confirmed' as const, corrected: true } : i));
    const adj = await updateImportedItems(r1.id, items);
    expect(adj.values.total).toEqual({ correct: 2, total: 2 });
    expect(adj.values['sec-1']).toEqual({ correct: 2, total: 2 });
    expect(adj.imported?.totals.percent).toBe(100);
    expect(adj.imported?.adjustedAt).toBeTruthy();
    expect((await db.assessments.get(r2.id))?.imported?.adjustedAt).toBeUndefined();
    await expect(updateImportedItems(r1.id, items.map((i) => ({ ...i, status: 'uncertain' as const })))).rejects.toThrow(/uncertain/);
  });

  it('backs up templates and results, restores them, and never includes stored PDFs', async () => {
    const t = await saveImportTemplate(tpl());
    const a = await student('Ana');
    await saveImportedAssessment({ studentId: a.id, date: '2026-03-01', assessmentType: 'x', template: t, details: await grade(t, ['ship', 'chop']) });
    await storeDocument({ kind: 'template-source', templateId: t.id, fileName: 'blank.pdf', size: 3, mime: 'application/pdf', data: new Blob(['abc']) });
    const backup = await createBackup();
    const text = JSON.stringify(backup);
    expect(text).not.toContain('blank.pdf');
    expect(backup.data.importTemplates).toHaveLength(1);
    const v = validateBackupText(text);
    expect(v.ok).toBe(true);
    await clearAllData();
    expect(await db.importDocuments.count()).toBe(0);
    await restoreBackup(v.backup!, 'replace');
    expect(await db.importTemplates.count()).toBe(1);
    const restored = (await db.assessments.toArray())[0];
    expect(restored.imported?.totals.percent).toBe(100);
    // Older (v1.0) backups without the new table still validate
    const old = JSON.parse(text);
    delete old.data.importTemplates;
    old.appVersion = '1.0.0';
    expect(validateBackupText(JSON.stringify(old)).ok).toBe(true);
  });

  it('deleting a student removes their imported results; deleting stored documents keeps results', async () => {
    const t = await saveImportTemplate(tpl());
    const a = await student('Ana');
    const r = await saveImportedAssessment({ studentId: a.id, date: '2026-03-01', assessmentType: 'x', template: t, details: await grade(t, ['ship', 'chop']) });
    const doc = await storeDocument({ kind: 'student-source', assessmentId: r.id, fileName: 'ana.pdf', size: 3, mime: 'application/pdf', data: new Blob(['abc']) });
    await db.assessments.update(r.id, { imported: { ...r.imported!, sourceDocumentId: doc.id } });
    expect(await deleteAllDocuments()).toBe(1);
    expect((await db.assessments.get(r.id))?.imported?.sourceDocumentId).toBeUndefined();
    await deleteStudentPermanently(a.id);
    expect(await db.assessments.count()).toBe(0);
  });
});
