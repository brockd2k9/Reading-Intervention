/**
 * Storage for the Fluency Passage Library. Formal assessments are added as new Assessment records
 * (never replacing an earlier one); practice attempts live in their own table so they never enter
 * formal progress trends.
 */
import { db, newId, nowISO } from '../db';
import { saveAssessment } from '../repo';
import type { Assessment } from '../types';
import { GRADE_LABEL, PURPOSE_LABEL } from './labels';
import { normalizePassageText } from './wordcount';
import type {
  AssessmentPurpose,
  AssignmentKind,
  ComprehensionResult,
  CustomPassage,
  FluencyDetails,
  Passage,
  PassageAssignment,
  PassageCollection,
  PracticeAttempt,
  ScoringRules,
  WordMark,
  FluencyScore,
} from './types';

export const FLUENCY_TEMPLATE_ID = 'tpl-fluency';

// ---------- custom passages ----------

export type CustomPassageInput = Omit<CustomPassage, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

export function validateCustomPassage(p: Partial<CustomPassageInput>): string[] {
  const errs: string[] = [];
  if (!p.title?.trim()) errs.push('Enter a title.');
  if (!p.text || !p.text.trim()) errs.push('Enter the passage text.');
  for (const q of p.questions ?? []) {
    if (!q.prompt.trim()) errs.push('Every question needs a question text.');
    if (q.kind === 'mc') {
      const opts = (q.options ?? []).filter((o) => o.trim());
      if (opts.length < 2) errs.push(`Question "${q.prompt || 'untitled'}" needs at least two choices.`);
      if (q.answer && !opts.includes(q.answer)) errs.push(`The answer to "${q.prompt}" must be one of its choices.`);
    }
  }
  return [...new Set(errs)];
}

export async function saveCustomPassage(input: CustomPassageInput): Promise<CustomPassage> {
  const errs = validateCustomPassage(input);
  if (errs.length) throw new Error(errs.join(' '));
  const existing = input.id ? await db.customPassages.get(input.id) : undefined;
  const now = nowISO();
  const rec: CustomPassage = {
    ...input,
    id: existing?.id ?? input.id ?? `cp-${newId()}`,
    title: input.title.trim(),
    text: normalizePassageText(input.text),
    vocabulary: input.vocabulary.map((v) => v.trim()).filter(Boolean),
    questions: input.questions.map((q) => ({ ...q, options: q.kind === 'mc' ? (q.options ?? []).map((o) => o.trim()).filter(Boolean) : undefined })),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await db.customPassages.put(rec);
  return rec;
}

/** Results keep their own copy of the passage text, so deleting a passage never removes or breaks results. */
export async function deleteCustomPassage(id: string): Promise<void> {
  await db.transaction('rw', [db.customPassages, db.passageFavorites, db.passageAssignments, db.passageCollections], async () => {
    await db.passageFavorites.delete(id);
    const now = nowISO();
    await db.passageCollections
      .filter((c) => c.passageIds.includes(id))
      .modify((c) => {
        c.passageIds = c.passageIds.filter((x) => x !== id);
        c.updatedAt = now;
      });
    await db.passageAssignments.where('passageId').equals(id).filter((a) => a.status === 'active').delete();
    await db.customPassages.delete(id);
  });
}

export async function passageUsage(id: string): Promise<{ assessments: number; practice: number }> {
  const [assessments, practice] = await Promise.all([
    db.assessments.filter((a) => a.fluency?.details?.passageId === id).count(),
    db.fluencyPractice.where('passageId').equals(id).count(),
  ]);
  return { assessments, practice };
}

// ---------- favorites ----------

export async function toggleFavorite(passageId: string): Promise<boolean> {
  const has = await db.passageFavorites.get(passageId);
  if (has) await db.passageFavorites.delete(passageId);
  else await db.passageFavorites.put({ passageId, createdAt: nowISO() });
  return !has;
}

// ---------- collections ----------

export const COLLECTION_NAME_MAX = 60;

function cleanName(name: string): string {
  const n = name.replace(/\s+/g, ' ').trim();
  if (!n) throw new Error('Give the collection a name.');
  if (n.length > COLLECTION_NAME_MAX) throw new Error(`Collection names can be up to ${COLLECTION_NAME_MAX} characters.`);
  return n;
}

async function nameTaken(name: string, exceptId?: string): Promise<boolean> {
  const lower = name.toLowerCase();
  return (await db.passageCollections.filter((c) => c.id !== exceptId && c.name.toLowerCase() === lower).count()) > 0;
}

export async function createCollection(name: string, passageIds: string[] = []): Promise<PassageCollection> {
  const n = cleanName(name);
  if (await nameTaken(n)) throw new Error(`There is already a collection called "${n}".`);
  const now = nowISO();
  const rec: PassageCollection = { id: newId(), name: n, passageIds: [...new Set(passageIds)], createdAt: now, updatedAt: now };
  await db.passageCollections.add(rec);
  return rec;
}

export async function renameCollection(id: string, name: string): Promise<void> {
  const n = cleanName(name);
  if (await nameTaken(n, id)) throw new Error(`There is already a collection called "${n}".`);
  const updated = await db.passageCollections.update(id, { name: n, updatedAt: nowISO() });
  if (!updated) throw new Error('That collection no longer exists.');
}

/** Deleting a collection never deletes passages, results or practice. */
export async function deleteCollection(id: string): Promise<void> {
  await db.passageCollections.delete(id);
}

/** Add a passage to a collection or take it out. Returns whether it is now in the collection. */
export async function setInCollection(collectionId: string, passageId: string, include: boolean): Promise<boolean> {
  return db.transaction('rw', db.passageCollections, async () => {
    const c = await db.passageCollections.get(collectionId);
    if (!c) throw new Error('That collection no longer exists.');
    const has = c.passageIds.includes(passageId);
    if (has === include) return include;
    const passageIds = include ? [...c.passageIds, passageId] : c.passageIds.filter((x) => x !== passageId);
    await db.passageCollections.update(collectionId, { passageIds, updatedAt: nowISO() });
    return include;
  });
}

// ---------- formal assessments ----------

export interface ReadingRecord {
  studentId: string;
  date: string;
  passage: Passage;
  plannedSeconds: number;
  lastWordIndex: number;
  marks: WordMark[];
  rules: ScoringRules;
  score: FluencyScore;
  notes?: string;
}

export function detailsFor(r: ReadingRecord, purpose: AssessmentPurpose, comprehension?: ComprehensionResult, incomplete?: boolean): FluencyDetails {
  return {
    passageId: r.passage.id,
    passageTitle: r.passage.title,
    passageGrade: r.passage.grade,
    passageDifficulty: r.passage.difficulty,
    passageWordCount: r.passage.wordCount,
    passageBuiltIn: r.passage.builtIn,
    contentVersion: r.passage.contentVersion,
    passageText: r.passage.text,
    purpose,
    plannedSeconds: r.plannedSeconds,
    elapsedSeconds: r.score.elapsedSeconds,
    lastWordIndex: r.lastWordIndex,
    marks: r.marks,
    rules: r.rules,
    score: r.score,
    comprehension,
    incomplete: incomplete || undefined,
  };
}

export async function saveFormalAssessment(
  r: ReadingRecord & { purpose: AssessmentPurpose; comprehension?: ComprehensionResult; incomplete?: boolean; id?: string; assignmentId?: string },
): Promise<Assessment> {
  const existing = r.id ? await db.assessments.get(r.id) : undefined;
  const details = detailsFor(r, r.purpose, r.comprehension, r.incomplete);
  const rec = await saveAssessment({
    ...(existing ?? {}),
    id: existing?.id,
    studentId: r.studentId,
    templateId: FLUENCY_TEMPLATE_ID,
    category: 'fluency',
    date: r.date,
    assessmentType: PURPOSE_LABEL[r.purpose],
    values: existing?.values ?? {},
    notes: r.notes?.trim() || undefined,
    fluency: {
      passage: r.passage.title,
      passageLevel: GRADE_LABEL[r.passage.grade],
      seconds: r.score.elapsedSeconds || null,
      wordsAttempted: r.score.wordsAttempted,
      errors: r.score.countedErrors,
      wcpm: r.score.wcpm,
      accuracy: r.score.accuracy,
      details,
    },
  } as Assessment);
  if (r.assignmentId) await completeAssignment(r.assignmentId, r.date);
  return rec;
}

// ---------- practice ----------

export async function practiceAttempts(studentId: string, passageId?: string): Promise<PracticeAttempt[]> {
  const rows = await db.fluencyPractice.where('studentId').equals(studentId).toArray();
  return rows.filter((r) => !passageId || r.passageId === passageId).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export async function savePracticeAttempt(
  r: ReadingRecord & { assignmentId?: string; id?: string },
): Promise<PracticeAttempt> {
  const existing = r.id ? await db.fluencyPractice.get(r.id) : undefined;
  const now = nowISO();
  const attemptNumber = existing?.attemptNumber ?? (await practiceAttempts(r.studentId, r.passage.id)).length + 1;
  const rec: PracticeAttempt = {
    id: existing?.id ?? newId(),
    studentId: r.studentId,
    passageId: r.passage.id,
    passageTitle: r.passage.title,
    passageText: r.passage.text,
    assignmentId: r.assignmentId ?? existing?.assignmentId,
    attemptNumber,
    date: r.date,
    plannedSeconds: r.plannedSeconds,
    elapsedSeconds: r.score.elapsedSeconds,
    lastWordIndex: r.lastWordIndex,
    marks: r.marks,
    rules: r.rules,
    score: r.score,
    notes: r.notes?.trim() || undefined,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    isSample: existing?.isSample,
  };
  await db.fluencyPractice.put(rec);
  return rec;
}

export async function deletePracticeAttempt(id: string) {
  await db.fluencyPractice.delete(id);
}

// ---------- assignments ----------

export async function assignPassage(input: { studentId: string; passage: Passage; kind: AssignmentKind; targetReadings: number; assignedDate: string; notes?: string }): Promise<PassageAssignment> {
  const now = nowISO();
  const rec: PassageAssignment = {
    id: newId(),
    studentId: input.studentId,
    passageId: input.passage.id,
    passageTitle: input.passage.title,
    kind: input.kind,
    targetReadings: input.kind === 'practice' ? Math.max(1, Math.min(50, Math.round(input.targetReadings) || 1)) : 1,
    assignedDate: input.assignedDate,
    status: 'active',
    notes: input.notes?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };
  await db.passageAssignments.put(rec);
  return rec;
}

export async function completeAssignment(id: string, date: string) {
  await db.passageAssignments.update(id, { status: 'complete', completedDate: date, updatedAt: nowISO() });
}

export async function reopenAssignment(id: string) {
  await db.passageAssignments.update(id, { status: 'active', completedDate: undefined, updatedAt: nowISO() });
}

export async function deleteAssignment(id: string) {
  await db.passageAssignments.delete(id);
}

/** Readings done for an assignment: attempts linked to it. */
export function assignmentProgress(a: PassageAssignment, attempts: PracticeAttempt[]): { done: number; target: number; reached: boolean } {
  const done = attempts.filter((x) => x.assignmentId === a.id).length;
  return { done, target: a.targetReadings, reached: done >= a.targetReadings };
}
