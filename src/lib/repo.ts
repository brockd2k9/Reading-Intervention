// Write operations. All multi-table changes run inside a single transaction so
// related records stay consistent even if the browser is closed mid-save.

import { db, newId, nowISO, setMeta } from './db';
import { calculateFluency } from './calc';
import type {
  Assessment,
  AssessmentTemplate,
  Benchmark,
  InterventionPlan,
  ReadingGroup,
  Resource,
  SessionLog,
  Skill,
  SkillCategory,
  SkillRecord,
  Student,
} from './types';
import { todayISO } from './dates';

type New<T> = Omit<T, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

function stamp<T extends { id?: string }>(rec: T, existing?: { createdAt: string }) {
  const now = nowISO();
  return { ...rec, id: rec.id || newId(), createdAt: existing?.createdAt ?? now, updatedAt: now };
}

// ---------- Students ----------

export async function saveStudent(input: New<Student>): Promise<Student> {
  const existing = input.id ? await db.students.get(input.id) : undefined;
  const rec = stamp(
    {
      ...input,
      firstName: input.firstName.trim(),
      lastName: (input.lastName ?? '').trim(),
      dateAdded: input.dateAdded || todayISO(),
    },
    existing,
  ) as Student;
  if (existing?.isSample) rec.isSample = true;
  await db.students.put(rec);
  return rec;
}

export async function archiveStudent(id: string) {
  await db.students.update(id, { status: 'archived', archivedAt: nowISO(), updatedAt: nowISO() });
}

export async function restoreStudent(id: string) {
  await db.students.update(id, { status: 'active', archivedAt: undefined, updatedAt: nowISO() });
}

/** Permanently delete a student and every record that belongs to them. */
export async function deleteStudentPermanently(id: string) {
  await db.transaction('rw', [db.students, db.assessments, db.skillRecords, db.plans, db.sessions, db.groups, db.importDocuments, db.fluencyPractice, db.passageAssignments, db.phonicsDrafts], async () => {
    // Stored copies of this student's imported documents go with their results.
    const ids = (await db.assessments.where('studentId').equals(id).primaryKeys()) as string[];
    if (ids.length) await db.importDocuments.where('assessmentId').anyOf(ids).delete();
    await db.assessments.where('studentId').equals(id).delete();
    await db.skillRecords.where('studentId').equals(id).delete();
    await db.plans.where('studentId').equals(id).delete();
    await db.sessions.where('studentId').equals(id).delete();
    await db.fluencyPractice.where('studentId').equals(id).delete();
    await db.passageAssignments.where('studentId').equals(id).delete();
    await db.phonicsDrafts.where('studentId').equals(id).delete();
    const groups = await db.groups.toArray();
    for (const g of groups) {
      if (g.studentIds.includes(id)) {
        await db.groups.update(g.id, { studentIds: g.studentIds.filter((s) => s !== id), updatedAt: nowISO() });
      }
    }
    await db.students.delete(id);
  });
}

export async function studentRecordCounts(id: string) {
  const [assessments, skills, plans, sessions] = await Promise.all([
    db.assessments.where('studentId').equals(id).count(),
    db.skillRecords.where('studentId').equals(id).count(),
    db.plans.where('studentId').equals(id).count(),
    db.sessions.where('studentId').equals(id).count(),
  ]);
  return { assessments, skills, plans, sessions };
}

// ---------- Assessments ----------

export async function saveAssessment(input: New<Assessment>): Promise<Assessment> {
  const existing = input.id ? await db.assessments.get(input.id) : undefined;
  const rec = stamp(input, existing) as Assessment;
  if (rec.category === 'fluency' && rec.fluency) {
    const calc = calculateFluency(rec.fluency);
    rec.fluency = { ...rec.fluency, wcpm: calc.wcpm, accuracy: calc.accuracy };
  }
  if (existing?.isSample) rec.isSample = true;
  await db.assessments.put(rec);
  return rec;
}

export async function deleteAssessment(id: string) {
  await db.transaction('rw', [db.assessments, db.plans, db.importDocuments], async () => {
    await db.importDocuments.where('assessmentId').equals(id).delete();
    // Unlink as plan baseline (the plan keeps its written baseline summary).
    const linked = await db.plans.filter((p) => p.baselineAssessmentId === id).toArray();
    for (const p of linked) await db.plans.update(p.id, { baselineAssessmentId: undefined });
    await db.assessments.delete(id);
  });
}

export async function saveTemplate(input: New<AssessmentTemplate>): Promise<AssessmentTemplate> {
  const existing = input.id ? await db.templates.get(input.id) : undefined;
  const rec = stamp({ ...input, builtIn: false, category: 'custom' as const }, existing) as AssessmentTemplate;
  await db.templates.put(rec);
  return rec;
}

export async function deleteTemplate(id: string): Promise<{ ok: boolean; inUse: number }> {
  const inUse = await db.assessments.where('templateId').equals(id).count();
  if (inUse > 0) return { ok: false, inUse };
  await db.transaction('rw', [db.templates, db.benchmarks], async () => {
    await db.benchmarks.where('templateId').equals(id).delete();
    await db.templates.delete(id);
  });
  return { ok: true, inUse: 0 };
}

export async function saveBenchmark(input: New<Benchmark>): Promise<Benchmark> {
  const existing = input.id ? await db.benchmarks.get(input.id) : undefined;
  const rec = stamp(input, existing) as Benchmark;
  await db.benchmarks.put(rec);
  return rec;
}

export async function deleteBenchmark(id: string) {
  await db.benchmarks.delete(id);
}

// ---------- Skills ----------

export async function recordSkillStatus(input: New<SkillRecord>): Promise<SkillRecord> {
  const existing = input.id ? await db.skillRecords.get(input.id) : undefined;
  const rec = stamp(input, existing) as SkillRecord;
  await db.skillRecords.put(rec);
  return rec;
}

export async function deleteSkillRecord(id: string) {
  await db.skillRecords.delete(id);
}

export async function saveSkillCategory(input: New<SkillCategory>): Promise<SkillCategory> {
  const existing = input.id ? await db.skillCategories.get(input.id) : undefined;
  const rec = stamp({ ...input, builtIn: false }, existing) as SkillCategory;
  await db.skillCategories.put(rec);
  return rec;
}

export async function saveSkill(input: New<Skill>): Promise<Skill> {
  const existing = input.id ? await db.skills.get(input.id) : undefined;
  const rec = stamp({ ...input, builtIn: false }, existing) as Skill;
  await db.skills.put(rec);
  return rec;
}

export async function deleteCustomSkill(id: string): Promise<{ ok: boolean; inUse: number }> {
  const inUse = await db.skillRecords.where('skillId').equals(id).count();
  if (inUse > 0) return { ok: false, inUse };
  await db.skills.delete(id);
  return { ok: true, inUse: 0 };
}

export async function deleteCustomSkillCategory(id: string): Promise<{ ok: boolean; skills: number }> {
  const skills = await db.skills.where('categoryId').equals(id).count();
  if (skills > 0) return { ok: false, skills };
  await db.skillCategories.delete(id);
  return { ok: true, skills: 0 };
}

// ---------- Plans ----------

export async function savePlan(input: New<InterventionPlan>): Promise<InterventionPlan> {
  const existing = input.id ? await db.plans.get(input.id) : undefined;
  const rec = stamp(input, existing) as InterventionPlan;
  rec.goals = rec.goals.map((g) => ({ ...g, id: g.id || newId(), progress: (g.progress ?? []).map((p) => ({ ...p, id: p.id || newId() })) }));
  if (existing?.isSample) rec.isSample = true;
  await db.plans.put(rec);
  return rec;
}

export async function deletePlan(id: string) {
  await db.transaction('rw', [db.plans, db.sessions], async () => {
    const linked = await db.sessions.where('planId').equals(id).toArray();
    for (const s of linked) await db.sessions.update(s.id, { planId: undefined });
    await db.plans.delete(id);
  });
}

// ---------- Sessions ----------

export async function saveSession(input: New<SessionLog>): Promise<SessionLog> {
  const existing = input.id ? await db.sessions.get(input.id) : undefined;
  const rec = stamp(input, existing) as SessionLog;
  if (existing?.isSample) rec.isSample = true;
  await db.sessions.put(rec);
  return rec;
}

/** Log the same session for several students at once (group session). */
export async function saveGroupSession(
  base: Omit<New<SessionLog>, 'studentId'>,
  perStudent: { studentId: string; attendance: 'present' | 'absent'; performance?: string; notes?: string }[],
): Promise<string> {
  const groupSessionId = newId();
  await db.transaction('rw', db.sessions, async () => {
    for (const p of perStudent) {
      await db.sessions.put(
        stamp({
          ...base,
          id: undefined,
          studentId: p.studentId,
          attendance: p.attendance,
          performance: p.attendance === 'absent' ? undefined : p.performance,
          notes: p.notes || base.notes,
          groupSessionId,
        }) as SessionLog,
      );
    }
  });
  return groupSessionId;
}

export async function deleteSession(id: string) {
  await db.sessions.delete(id);
}

// ---------- Groups ----------

export async function saveGroup(input: New<ReadingGroup>): Promise<ReadingGroup> {
  const existing = input.id ? await db.groups.get(input.id) : undefined;
  const rec = stamp(input, existing) as ReadingGroup;
  if (existing?.isSample) rec.isSample = true;
  await db.groups.put(rec);
  return rec;
}

export async function deleteGroup(id: string) {
  await db.transaction('rw', [db.groups, db.sessions], async () => {
    const linked = await db.sessions.where('groupId').equals(id).toArray();
    for (const s of linked) await db.sessions.update(s.id, { groupId: undefined });
    await db.groups.delete(id);
  });
}

// ---------- Resources ----------

export async function saveResource(input: New<Resource>): Promise<Resource> {
  const existing = input.id ? await db.resources.get(input.id) : undefined;
  const rec = stamp(input, existing) as Resource;
  if (existing?.isSample) rec.isSample = true;
  await db.resources.put(rec);
  return rec;
}

export async function deleteResource(id: string) {
  await db.resources.delete(id);
}

// ---------- Meta ----------

export async function markBackupDone() {
  await setMeta('lastBackupAt', nowISO());
}
