/**
 * Quick Phonics Assessment storage. Every write goes through here.
 *
 * - Unfinished assessments are drafts (their own table) and never appear in formal history.
 * - Finishing a draft adds a new Assessment record; earlier results are never overwritten.
 *   Editing a finished result works on a draft copy and updates only that one record when finished.
 * - Built-in forms and configurations live in code and are never changed.
 */
import { db, newId, nowISO } from '../db';
import { saveAssessment } from '../repo';
import { todayISO } from '../dates';
import type { Assessment } from '../types';
import { BUILT_IN_CONFIGS, BUILT_IN_FORMS, FORM_A } from './forms';
import { finalizeProblems, QPA_TEMPLATE_ID, resultValues, scoreSession, taskMax } from './scoring';
import { MODE_LABEL } from './labels';
import type {
  AssessmentMode,
  CustomPhonicsConfig,
  CustomPhonicsForm,
  DisplayState,
  ItemResponse,
  PhonicsConfig,
  PhonicsDraft,
  PhonicsForm,
  PhonicsItem,
  PhonicsTask,
  QuickPhonicsDetails,
} from './types';

export async function allForms(): Promise<PhonicsForm[]> {
  const custom = await db.phonicsForms.toArray();
  return [...BUILT_IN_FORMS, ...custom.sort((a, b) => a.name.localeCompare(b.name))];
}
export async function getForm(id: string): Promise<PhonicsForm | undefined> {
  return BUILT_IN_FORMS.find((f) => f.id === id) ?? (await db.phonicsForms.get(id));
}
export async function allConfigs(): Promise<PhonicsConfig[]> {
  const custom = await db.phonicsConfigs.toArray();
  return [...BUILT_IN_CONFIGS, ...custom.sort((a, b) => a.name.localeCompare(b.name))];
}

function firstPosition(form: PhonicsForm, sets: number[]) {
  const t = form.tasks.find((x) => sets.includes(x.skillSet)) ?? form.tasks[0];
  return { taskId: t?.id ?? '', itemIndex: 0 };
}

export interface NewAssessmentInput {
  studentId: string;
  date?: string;
  form: PhonicsForm;
  mode: AssessmentMode;
  skillSets: number[];
  configId?: string;
  configName?: string;
  fontSize?: number;
}

export async function startAssessment(input: NewAssessmentInput): Promise<PhonicsDraft> {
  const sets = [...new Set(input.skillSets)].filter((n) => input.form.tasks.some((t) => t.skillSet === n)).sort((a, b) => a - b);
  if (!input.studentId) throw new Error('Choose a student.');
  if (!sets.length) throw new Error('Choose at least one skill set.');
  const pos = firstPosition(input.form, sets);
  const task = input.form.tasks.find((t) => t.id === pos.taskId);
  const now = nowISO();
  const d: PhonicsDraft = {
    id: newId(),
    createdAt: now,
    updatedAt: now,
    studentId: input.studentId,
    date: input.date || todayISO(),
    mode: input.mode,
    skillSets: sets,
    configId: input.configId,
    configName: input.configName,
    form: structuredClone(input.form),
    responses: {},
    stoppedSets: [],
    setNotes: {},
    current: pos,
    display: { taskId: pos.taskId, itemIndex: 0, view: task?.view ?? 'list', blank: false, fontSize: input.fontSize ?? 72 },
  };
  await db.phonicsDrafts.put(d);
  return d;
}

/** Saves the draft as it is now (autosave). */
export async function saveDraft(d: PhonicsDraft): Promise<PhonicsDraft> {
  const rec = { ...d, updatedAt: nowISO() };
  await db.phonicsDrafts.put(rec);
  return rec;
}

export async function pauseDraft(d: PhonicsDraft): Promise<PhonicsDraft> {
  return saveDraft({ ...d, pausedAt: nowISO() });
}

export async function updateDisplay(id: string, display: DisplayState) {
  await db.phonicsDrafts.update(id, { display });
}

export async function deleteDraft(id: string) {
  await db.phonicsDrafts.delete(id);
}

export function setResponse(d: PhonicsDraft, r: ItemResponse): PhonicsDraft {
  const responses = { ...d.responses };
  if (!r.mark && !r.response && !r.note) delete responses[r.itemId];
  else responses[r.itemId] = r;
  return { ...d, responses };
}

/** Builds the stored details (with computed results) from a session. */
export function detailsFrom(d: Pick<PhonicsDraft, 'studentId' | 'date' | 'mode' | 'skillSets' | 'configId' | 'configName' | 'form' | 'responses' | 'stoppedSets' | 'setNotes' | 'notes'>): QuickPhonicsDetails {
  // Keep only responses to items in the included skill sets.
  const included = new Set(d.skillSets);
  const itemIds = new Set(d.form.tasks.filter((t) => included.has(t.skillSet)).flatMap((t) => t.items.map((i) => i.id)));
  const responses = Object.fromEntries(Object.entries(d.responses).filter(([id]) => itemIds.has(id)));
  const session = { ...d, responses, stoppedSets: (d.stoppedSets ?? []).filter((n) => included.has(n)) };
  return {
    studentId: d.studentId,
    date: d.date,
    mode: d.mode,
    skillSets: d.skillSets,
    configId: d.configId,
    configName: d.configName,
    form: d.form,
    responses,
    stoppedSets: session.stoppedSets,
    setNotes: Object.fromEntries(Object.entries(d.setNotes ?? {}).filter(([k, v]) => included.has(Number(k)) && v.trim())),
    notes: d.notes?.trim() || undefined,
    results: scoreSession(session),
  };
}

/**
 * Finishes a draft: saves a new assessment (or updates the one being edited) and removes the draft.
 * Refused while items in an included skill set are unscored.
 */
export async function finishDraft(d: PhonicsDraft): Promise<Assessment> {
  const problems = finalizeProblems(d);
  if (problems.length) throw new Error(problems[0]);
  const details = detailsFrom(d);
  const existing = d.editingAssessmentId ? await db.assessments.get(d.editingAssessmentId) : undefined;
  if (d.editingAssessmentId && !existing) throw new Error('The result being edited no longer exists.');
  let saved!: Assessment;
  await db.transaction('rw', [db.assessments, db.phonicsDrafts], async () => {
    saved = await saveAssessment({
      ...(existing ? { id: existing.id } : {}),
      studentId: d.studentId,
      templateId: QPA_TEMPLATE_ID,
      category: 'phonics',
      date: d.date,
      assessmentType: d.configName ?? MODE_LABEL[d.mode],
      values: resultValues(details.results),
      notes: details.notes,
      quickPhonics: details,
    });
    await db.phonicsDrafts.delete(d.id);
  });
  return saved;
}

/** Opens a finished result for editing as a draft. The saved result is unchanged until finished. */
export async function editResult(assessmentId: string): Promise<PhonicsDraft> {
  const a = await db.assessments.get(assessmentId);
  if (!a?.quickPhonics) throw new Error('This is not a Quick Phonics result.');
  const existing = await db.phonicsDrafts.filter((x) => x.editingAssessmentId === assessmentId).first();
  if (existing) return existing;
  const q = a.quickPhonics;
  const pos = firstPosition(q.form, q.skillSets);
  const now = nowISO();
  const d: PhonicsDraft = {
    id: newId(),
    createdAt: now,
    updatedAt: now,
    editingAssessmentId: a.id,
    studentId: a.studentId,
    date: a.date,
    mode: q.mode,
    skillSets: [...q.skillSets],
    configId: q.configId,
    configName: q.configName,
    form: structuredClone(q.form),
    responses: structuredClone(q.responses),
    stoppedSets: [...(q.stoppedSets ?? [])],
    setNotes: { ...(q.setNotes ?? {}) },
    notes: q.notes,
    current: pos,
    display: { taskId: pos.taskId, itemIndex: 0, view: 'list', blank: false, fontSize: 72 },
  };
  await db.phonicsDrafts.put(d);
  return d;
}

/** All Quick Phonics results for a student, oldest first. */
export async function resultsFor(studentId: string): Promise<Assessment[]> {
  const list = await db.assessments.where('studentId').equals(studentId).toArray();
  return list.filter((a) => a.quickPhonics).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

// ---------- Teacher-made item sets ----------

export function validateForm(f: Pick<PhonicsForm, 'name' | 'tasks'>): string[] {
  const out: string[] = [];
  if (!f.name?.trim()) out.push('Give the item set a name.');
  if (!f.tasks.length) out.push('Add at least one task.');
  const ids = new Set<string>();
  for (const t of f.tasks) {
    if (!t.items.length) out.push(`Skill Set ${t.skillSet}, Task ${t.label} has no items.`);
    if (t.scoring.method === 'parts' && !(t.scoring.pointsPerItem >= 2)) out.push(`Skill Set ${t.skillSet}, Task ${t.label}: part-credit items must be worth at least 2 points.`);
    t.items.forEach((it, i) => {
      if (!it.display.trim()) out.push(`Skill Set ${t.skillSet}, Task ${t.label}, item ${i + 1} is empty.`);
      if (ids.has(it.id)) out.push(`Item ${it.id} appears twice.`);
      ids.add(it.id);
    });
  }
  return out;
}

/** Copies a form (built-in or teacher-made) into a new teacher item set. The original is unchanged. */
export async function copyForm(source: PhonicsForm, name: string): Promise<CustomPhonicsForm> {
  const id = newId();
  const now = nowISO();
  const f: CustomPhonicsForm = {
    id,
    name: name.trim() || `${source.name} (copy)`,
    version: '1',
    builtIn: false,
    basedOn: source.id,
    description: `Copied from ${source.name}.`,
    tasks: source.tasks.map((t) => ({ ...t, items: t.items.map((it, i) => ({ ...it, id: `${id.slice(0, 8)}-${t.id}-${i + 1}` })) })),
    createdAt: now,
    updatedAt: now,
  };
  await db.phonicsForms.put(f);
  return f;
}

export function newItemId(formId: string, task: PhonicsTask): string {
  return `${formId.slice(0, 8)}-${task.id}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Saves a teacher item set. Each save counts the version up; results keep their own copy. */
export async function saveCustomForm(f: CustomPhonicsForm): Promise<CustomPhonicsForm> {
  if (BUILT_IN_FORMS.some((b) => b.id === f.id)) throw new Error('Built-in forms cannot be changed. Make a copy instead.');
  const problems = validateForm(f);
  if (problems.length) throw new Error(problems[0]);
  const prev = await db.phonicsForms.get(f.id);
  const version = prev ? String((parseInt(prev.version, 10) || 1) + 1) : f.version || '1';
  const rec: CustomPhonicsForm = { ...f, builtIn: false, version, name: f.name.trim(), updatedAt: nowISO() };
  await db.phonicsForms.put(rec);
  return rec;
}

/** Deleting an item set keeps every result and draft that used it (they hold their own copy). */
export async function deleteCustomForm(id: string) {
  await db.phonicsForms.delete(id);
}

export function blankItem(formId: string, task: PhonicsTask, display = ''): PhonicsItem {
  return { id: newItemId(formId, task), display, expected: display };
}

export function formSummary(f: PhonicsForm) {
  return f.tasks.map((t) => `${t.skillSet}${t.label}: /${taskMax(t)}`).join(' · ');
}

// ---------- Custom assessment configurations ----------

export async function saveConfig(c: Omit<CustomPhonicsConfig, 'createdAt' | 'updatedAt' | 'builtIn'> & { createdAt?: string }): Promise<CustomPhonicsConfig> {
  if (BUILT_IN_CONFIGS.some((b) => b.id === c.id)) throw new Error('Built-in assessments cannot be changed. Save a new one instead.');
  if (!c.name.trim()) throw new Error('Give the assessment a name.');
  const sets = [...new Set(c.skillSets)].filter((n) => n >= 1 && n <= 13).sort((a, b) => a - b);
  if (!sets.length) throw new Error('Choose at least one skill set.');
  const now = nowISO();
  const rec: CustomPhonicsConfig = { ...c, name: c.name.trim(), skillSets: sets, builtIn: false, createdAt: c.createdAt ?? now, updatedAt: now };
  await db.phonicsConfigs.put(rec);
  return rec;
}

export async function deleteConfig(id: string) {
  await db.phonicsConfigs.delete(id);
}

export const DEFAULT_FORM = FORM_A;
