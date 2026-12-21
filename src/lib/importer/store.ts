/**
 * Storage for the Assessment Importer: template library, stored source documents and saving
 * finalized results into a student's assessment history. Results are always added as new
 * assessments; existing results are never overwritten.
 */
import { db, newId, nowISO } from '../db';
import type { Assessment, AssessmentCategory, AssessmentField, AssessmentTemplate } from '../types';
import type { GradedItem, ImportAssessmentType, ImportTemplate, ImportedDetails, StoredDocument, TemplateQuestion, TemplateSection } from './types';
import { DEFAULT_RULES } from './recognize';
import { calculate, reviewCounts } from './grading';

export const TYPE_LABELS: Record<ImportAssessmentType, string> = {
  phonics: 'Phonics',
  spelling: 'Spelling',
  comprehension: 'Reading comprehension',
  fluency: 'Reading fluency',
  vocabulary: 'Vocabulary',
  math: 'Math',
  general: 'General assessment',
  custom: 'Custom assessment',
};

/** Category used in assessment history. Fluency imports are item scores, not WCPM, so they are filed as General. */
export function categoryFor(type: ImportAssessmentType): AssessmentCategory {
  switch (type) {
    case 'phonics':
      return 'phonics';
    case 'spelling':
      return 'spelling';
    case 'comprehension':
      return 'comprehension';
    case 'custom':
      return 'custom';
    default:
      return 'general';
  }
}

export const sectionMax = (t: Pick<ImportTemplate, 'questions'>, sectionId: string) =>
  t.questions.filter((q) => q.sectionId === sectionId).reduce((a, q) => a + (Number.isFinite(q.points) ? q.points : 0), 0);
export const templateMax = (t: Pick<ImportTemplate, 'questions'>) => t.questions.reduce((a, q) => a + (Number.isFinite(q.points) ? q.points : 0), 0);

/** Builds the assessment type that stores this template's section scores in history. */
export function linkedTemplateFor(t: ImportTemplate, existing?: AssessmentTemplate, keepFieldIds: Set<string> = new Set()): AssessmentTemplate {
  const fields: AssessmentField[] = t.sections.map((s) => ({ id: s.id, label: s.name, kind: 'score', defaultTotal: sectionMax(t, s.id) || undefined }));
  fields.push({ id: 'total', label: 'Total score', kind: 'score', defaultTotal: templateMax(t) || undefined });
  // Keep fields that recorded assessments still use, so older results stay readable.
  for (const f of existing?.fields ?? []) {
    if (keepFieldIds.has(f.id) && !fields.some((x) => x.id === f.id)) fields.push({ ...f, label: `${f.label} (earlier version)` });
  }
  const now = nowISO();
  return {
    id: t.linkedTemplateId,
    name: t.form ? `${t.name} (${t.form})` : t.name,
    category: categoryFor(t.type),
    description: `Imported assessment template. ${TYPE_LABELS[t.type]}.`,
    builtIn: false,
    fields,
    order: 1000,
    importTemplateId: t.id,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    ...(t.isSample ? { isSample: true } : {}),
  };
}

/** Problems that prevent saving a template. */
export function validateTemplate(t: ImportTemplate): string[] {
  const errors: string[] = [];
  if (!t.name.trim()) errors.push('Enter a name for the assessment.');
  if (!t.sections.length) errors.push('Add at least one section.');
  const ids = new Set(t.sections.map((s) => s.id));
  t.sections.forEach((s, i) => {
    if (!s.name.trim()) errors.push(`Section ${i + 1} needs a name.`);
  });
  if (!t.questions.length) errors.push('Add at least one question or scored item.');
  t.questions.forEach((q) => {
    const where = `Question ${q.label || '(no number)'}`;
    if (!ids.has(q.sectionId)) errors.push(`${where} is not in a section.`);
    if (!Number.isFinite(q.points) || q.points <= 0) errors.push(`${where}: points must be more than 0.`);
    if (q.kind === 'multiple-choice' && (q.options?.length ?? 0) < 2) errors.push(`${where}: a multiple-choice question needs at least two choices.`);
    if (q.answerKey?.accepted.length && (q.kind === 'multiple-choice' || q.kind === 'true-false')) {
      const bad = q.answerKey.accepted.filter((a) => !(q.options ?? []).includes(a));
      if (bad.length) errors.push(`${where}: the correct answer "${bad.join(', ')}" is not one of the choices.`);
    }
    if (q.kind === 'numeric' && q.answerKey?.accepted.some((a) => !Number.isFinite(parseNumber(a)))) errors.push(`${where}: the correct answer must be a number.`);
    if (q.rubric?.some((r) => !Number.isFinite(r.points) || r.points < 0 || r.points > q.points)) errors.push(`${where}: rubric points must be between 0 and ${q.points}.`);
  });
  const labels = new Map<string, number>();
  for (const q of t.questions) {
    const k = `${q.sectionId}|${q.label}`;
    labels.set(k, (labels.get(k) ?? 0) + 1);
  }
  for (const [k, n] of labels) if (n > 1) errors.push(`Question ${k.split('|')[1]} appears ${n} times in the same section.`);
  return errors;
}

export function parseNumber(s: string): number {
  const t = s.trim().replace(/[−–]/g, '-').replace(/,(?=\d{3}\b)/g, '');
  const frac = t.match(/^(-?\d+)\s*\/\s*(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const mixed = t.match(/^(-?\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) return Number(mixed[1]) + Math.sign(Number(mixed[1]) || 1) * (Number(mixed[2]) / Number(mixed[3]));
  return /^-?\d*\.?\d+$/.test(t) ? Number(t) : NaN;
}

// ---------------------------------------------------------------- templates

export async function saveImportTemplate(t: ImportTemplate): Promise<ImportTemplate> {
  const errors = validateTemplate(t);
  if (errors.length) throw new Error(errors[0]);
  const rec: ImportTemplate = { ...t, name: t.name.trim(), updatedAt: nowISO() };
  await db.transaction('rw', [db.importTemplates, db.templates, db.assessments], async () => {
    const existing = await db.templates.get(rec.linkedTemplateId);
    const used = new Set<string>();
    if (existing) {
      const rows = await db.assessments.where('templateId').equals(rec.linkedTemplateId).toArray();
      for (const a of rows) for (const k of Object.keys(a.values)) used.add(k);
    }
    await db.importTemplates.put(rec);
    await db.templates.put(linkedTemplateFor(rec, existing, used));
  });
  return rec;
}

export async function duplicateImportTemplate(id: string): Promise<ImportTemplate> {
  const t = await db.importTemplates.get(id);
  if (!t) throw new Error('Template not found.');
  const copy = cloneTemplate(t, { name: `${t.name} (copy)` });
  return saveImportTemplate(copy);
}

/** Copies a template with new ids for the template, sections, tasks and questions. */
export function cloneTemplate(t: ImportTemplate, patch: Partial<ImportTemplate> = {}): ImportTemplate {
  const map = new Map<string, string>();
  const nid = (old: string, prefix: string) => {
    if (!map.has(old)) map.set(old, `${prefix}-${newId()}`);
    return map.get(old)!;
  };
  const id = newId();
  const now = nowISO();
  const sections: TemplateSection[] = t.sections.map((s) => ({ ...s, id: nid(s.id, 'sec'), tasks: s.tasks.map((k) => ({ ...k, id: nid(k.id, 'task') })) }));
  const questions: TemplateQuestion[] = t.questions.map((q) => ({
    ...q,
    id: nid(q.id, 'q'),
    sectionId: nid(q.sectionId, 'sec'),
    taskId: q.taskId ? nid(q.taskId, 'task') : undefined,
  }));
  const { isSample: _s, sourceDocumentId: _d, ...rest } = t;
  void _s;
  void _d;
  return { ...rest, ...patch, id, sections, questions, linkedTemplateId: `imp-${id}`, archived: false, createdAt: now, updatedAt: now };
}

export async function setTemplateArchived(id: string, archived: boolean) {
  await db.importTemplates.update(id, { archived, updatedAt: nowISO() });
}

/** Number of saved results that use this template. */
export async function templateResultCount(id: string): Promise<number> {
  const t = await db.importTemplates.get(id);
  return t ? db.assessments.where('templateId').equals(t.linkedTemplateId).count() : 0;
}

/** Deletes a template that has no recorded results. Templates with results can be archived instead. */
export async function deleteImportTemplate(id: string): Promise<{ ok: boolean; inUse: number }> {
  const t = await db.importTemplates.get(id);
  if (!t) return { ok: true, inUse: 0 };
  const inUse = await db.assessments.where('templateId').equals(t.linkedTemplateId).count();
  if (inUse > 0) return { ok: false, inUse };
  await db.transaction('rw', [db.importTemplates, db.templates, db.benchmarks, db.importDocuments], async () => {
    await db.importDocuments.where('templateId').equals(id).delete();
    await db.benchmarks.where('templateId').equals(t.linkedTemplateId).delete();
    await db.templates.delete(t.linkedTemplateId);
    await db.importTemplates.delete(id);
  });
  return { ok: true, inUse: 0 };
}

// ---------------------------------------------------------------- template files (JSON)

export const TEMPLATE_FILE_ID = 'reading-intervention-manager/assessment-templates';

export function exportTemplatesJson(templates: ImportTemplate[]): string {
  return JSON.stringify(
    {
      app: TEMPLATE_FILE_ID,
      formatVersion: 1,
      exportedAt: nowISO(),
      templates: templates.map((t) => {
        const { sourceDocumentId: _d, isSample: _s, ...rest } = t;
        void _d;
        void _s;
        return rest;
      }),
    },
    null,
    2,
  );
}

/** Reads a template file. Imported templates always get new ids, so nothing existing is replaced. */
export function parseTemplatesJson(text: string): { templates: ImportTemplate[]; errors: string[] } {
  let p: unknown;
  try {
    p = JSON.parse(text);
  } catch {
    return { templates: [], errors: ['This file is not valid JSON.'] };
  }
  const f = p as { app?: string; formatVersion?: number; templates?: unknown };
  if (!f || f.app !== TEMPLATE_FILE_ID || !Array.isArray(f.templates)) return { templates: [], errors: ['This is not an assessment template file from Reading Intervention Manager.'] };
  if (typeof f.formatVersion !== 'number' || f.formatVersion > 1) return { templates: [], errors: ['This template file was made by a newer version of the application.'] };
  const out: ImportTemplate[] = [];
  const errors: string[] = [];
  f.templates.forEach((raw, i) => {
    const t = raw as Partial<ImportTemplate>;
    if (!t || typeof t.name !== 'string' || !Array.isArray(t.sections) || !Array.isArray(t.questions)) {
      errors.push(`Template ${i + 1} is not complete and was skipped.`);
      return;
    }
    const full: ImportTemplate = {
      id: String(t.id ?? newId()),
      name: t.name,
      type: (Object.keys(TYPE_LABELS) as ImportAssessmentType[]).includes(t.type as ImportAssessmentType) ? (t.type as ImportAssessmentType) : 'custom',
      form: typeof t.form === 'string' ? t.form : '',
      description: t.description,
      scoringInstructions: t.scoringInstructions,
      sections: t.sections.map((s) => ({ ...s, tasks: Array.isArray(s.tasks) ? s.tasks : [] })),
      questions: t.questions,
      rules: { ...DEFAULT_RULES, ...(t.rules ?? {}) },
      hasComments: !!t.hasComments,
      formLabels: Array.isArray(t.formLabels) ? t.formLabels : [],
      layout: t.layout,
      sourceFileName: t.sourceFileName,
      linkedTemplateId: '',
      archived: false,
      createdAt: nowISO(),
      updatedAt: nowISO(),
    };
    const copy = cloneTemplate(full);
    const problems = validateTemplate(copy);
    if (problems.length) errors.push(`"${t.name}": ${problems[0]} (skipped)`);
    else out.push(copy);
  });
  return { templates: out, errors };
}

// ---------------------------------------------------------------- stored documents

export async function storeDocument(input: Omit<StoredDocument, 'id' | 'createdAt'>): Promise<StoredDocument> {
  const rec: StoredDocument = { ...input, id: newId(), createdAt: nowISO() };
  await db.importDocuments.put(rec);
  return rec;
}

export async function deleteDocument(id: string) {
  await db.importDocuments.delete(id);
  // Clear references so the app does not offer a removed document.
  await db.importTemplates.filter((t) => t.sourceDocumentId === id).modify({ sourceDocumentId: undefined });
  const rows = await db.assessments.filter((a) => a.imported?.sourceDocumentId === id).toArray();
  for (const a of rows) await db.assessments.update(a.id, { imported: { ...a.imported!, sourceDocumentId: undefined } });
}

export async function storedDocumentStats(): Promise<{ count: number; bytes: number }> {
  let bytes = 0;
  let count = 0;
  await db.importDocuments.each((d) => {
    count++;
    bytes += d.size;
  });
  return { count, bytes };
}

export async function deleteAllDocuments(): Promise<number> {
  const n = await db.importDocuments.count();
  await db.transaction('rw', [db.importDocuments, db.importTemplates, db.assessments], async () => {
    await db.importDocuments.clear();
    await db.importTemplates.filter((t) => !!t.sourceDocumentId).modify({ sourceDocumentId: undefined });
    await db.assessments.filter((a) => !!a.imported?.sourceDocumentId).modify((a: Assessment) => {
      if (a.imported) a.imported = { ...a.imported, sourceDocumentId: undefined };
    });
  });
  return n;
}

// ---------------------------------------------------------------- results

export interface SaveResultInput {
  studentId: string;
  date: string;
  assessmentType: string;
  notes?: string;
  template: ImportTemplate;
  details: ImportedDetails;
}

/** Adds a finalized imported assessment to the student's history (always a new record). */
export async function saveImportedAssessment(input: SaveResultInput): Promise<Assessment> {
  const { template, details } = input;
  if (details.items.some((i) => i.status === 'uncertain')) throw new Error('Resolve every uncertain answer before saving.');
  if (!(await db.students.get(input.studentId))) throw new Error('Choose a student before saving.');
  const values: Assessment['values'] = {};
  for (const s of details.sections) values[s.sectionId] = { correct: s.score, total: s.max };
  values.total = { correct: details.totals.score, total: details.totals.max };
  const now = nowISO();
  const rec: Assessment = {
    id: newId(),
    studentId: input.studentId,
    templateId: template.linkedTemplateId,
    category: categoryFor(template.type),
    date: input.date,
    assessmentType: input.assessmentType,
    values,
    notes: input.notes?.trim() || undefined,
    imported: details,
    createdAt: now,
    updatedAt: now,
  };
  await db.transaction('rw', [db.assessments, db.templates, db.importTemplates], async () => {
    // Make sure the linked assessment type exists (e.g. after restoring an older backup).
    if (!(await db.templates.get(template.linkedTemplateId))) await db.templates.put(linkedTemplateFor(template));
    await db.assessments.add(rec);
  });
  return rec;
}

/**
 * Teacher adjustment of a saved imported result (e.g. a score changed after a conference).
 * Recalculates totals from the items and updates only this assessment.
 */
export async function updateImportedItems(assessmentId: string, items: GradedItem[]): Promise<Assessment> {
  const a = await db.assessments.get(assessmentId);
  if (!a?.imported) throw new Error('This assessment was not imported.');
  if (items.some((i) => i.status === 'uncertain')) throw new Error('Resolve every uncertain answer before saving.');
  const sections = a.imported.sections.map((s) => ({ id: s.sectionId, name: s.name, skillSet: s.skillSet, category: s.category, tasks: a.imported!.tasks.filter((t) => t.sectionId === s.sectionId).map((t) => ({ id: t.taskId, name: t.name })) }));
  const calc = calculate(items, { sections }, a.imported.rules);
  const imported: ImportedDetails = { ...a.imported, items, ...calc, review: reviewCounts(items), adjustedAt: nowISO() };
  const values: Assessment['values'] = { ...a.values };
  for (const s of calc.sections) values[s.sectionId] = { correct: s.score, total: s.max };
  values.total = { correct: calc.totals.score, total: calc.totals.max };
  const next: Assessment = { ...a, values, imported, updatedAt: nowISO() };
  await db.assessments.put(next);
  return next;
}

/** "Form A" for a form stored as "A" or "Form A" (never "Form Form A"). */
export function formLabel(form: string | undefined | null): string {
  const f = (form ?? '').trim();
  if (!f) return '';
  return /^(form|version|level|set)\b/i.test(f) ? f : `Form ${f}`;
}
