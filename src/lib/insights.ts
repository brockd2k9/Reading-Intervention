// Derived information computed from stored records. Every figure the UI shows
// comes from these functions, so nothing on the dashboard is invented.

import type {
  Assessment,
  InterventionPlan,
  PlanGoal,
  SessionLog,
  Skill,
  SkillRecord,
  SkillStatus,
  Student,
} from './types';
import { addDays, daysBetween, startOfMonth, startOfWeek } from './dates';
import { goalDirection } from './calc';
import { SKILL_STATUSES } from './defaults';

export function fullName(s: Pick<Student, 'firstName' | 'lastName'> | undefined | null): string {
  if (!s) return 'Unknown student';
  return `${s.firstName} ${s.lastName ?? ''}`.trim();
}

export function initials(s: Pick<Student, 'firstName' | 'lastName'>): string {
  return ((s.firstName?.[0] ?? '') + (s.lastName?.[0] ?? '')).toUpperCase() || '?';
}

/** Records sorted newest first (by date, then creation time). */
export function newestFirst<T extends { date: string; createdAt: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));
}

export function oldestFirst<T extends { date: string; createdAt: string }>(rows: T[]): T[] {
  return newestFirst(rows).reverse();
}

/** Current status for each skill = most recent record. Key: `${studentId}|${skillId}`. */
export function latestSkillStatus(records: SkillRecord[]): Map<string, SkillRecord> {
  const map = new Map<string, SkillRecord>();
  for (const r of newestFirst(records)) {
    const k = `${r.studentId}|${r.skillId}`;
    if (!map.has(k)) map.set(k, r);
  }
  return map;
}

export function skillStatusCounts(
  studentId: string,
  skills: Skill[],
  latest: Map<string, SkillRecord>,
): Record<SkillStatus, number> {
  const counts = Object.fromEntries(SKILL_STATUSES.map((s) => [s, 0])) as Record<SkillStatus, number>;
  for (const sk of skills) {
    const r = latest.get(`${studentId}|${sk.id}`);
    counts[r ? r.status : 'not-introduced']++;
  }
  return counts;
}

export function latestGoalValue(goal: PlanGoal): number | null {
  const withValue = [...goal.progress]
    .filter((p) => typeof p.value === 'number')
    .sort((a, b) => b.date.localeCompare(a.date));
  return withValue.length ? (withValue[0].value as number) : null;
}

export function lastGoalUpdate(goal: PlanGoal): string | null {
  if (!goal.progress.length) return null;
  return [...goal.progress].sort((a, b) => b.date.localeCompare(a.date))[0].date;
}

export interface ReviewReason {
  studentId: string;
  reason: string;
  kind: 'plan-review' | 'skill-review' | 'assessment-due';
  date?: string;
}

/** Students needing review: overdue plan review date, skill marked "needs review", or assessment due date passed. */
export function studentsRequiringReview(
  students: Student[],
  plans: InterventionPlan[],
  skillLatest: Map<string, SkillRecord>,
  today: string,
): ReviewReason[] {
  const active = new Set(students.filter((s) => s.status === 'active').map((s) => s.id));
  const out: ReviewReason[] = [];
  for (const p of plans) {
    if (!active.has(p.studentId)) continue;
    if ((p.status === 'active' || p.status === 'planned') && p.reviewDate && p.reviewDate < today) {
      out.push({ studentId: p.studentId, kind: 'plan-review', reason: `Plan review overdue: ${p.title}`, date: p.reviewDate });
    }
  }
  const skillCounts = new Map<string, number>();
  for (const r of skillLatest.values()) {
    if (r.status === 'needs-review' && active.has(r.studentId)) {
      skillCounts.set(r.studentId, (skillCounts.get(r.studentId) ?? 0) + 1);
    }
  }
  for (const [studentId, n] of skillCounts) {
    out.push({ studentId, kind: 'skill-review', reason: `${n} skill${n === 1 ? '' : 's'} marked "Needs review"` });
  }
  for (const s of students) {
    if (s.status === 'active' && s.nextAssessmentDate && s.nextAssessmentDate < today) {
      out.push({ studentId: s.id, kind: 'assessment-due', reason: 'Scheduled assessment date has passed', date: s.nextAssessmentDate });
    }
  }
  return out;
}

export interface GoalRef {
  plan: InterventionPlan;
  goal: PlanGoal;
  lastUpdate: string | null;
}

/** Goals in active plans with no progress recorded within `days` days. */
export function goalsNeedingUpdate(plans: InterventionPlan[], today: string, days: number, activeStudentIds?: Set<string>): GoalRef[] {
  const out: GoalRef[] = [];
  for (const plan of plans) {
    if (plan.status !== 'active') continue;
    if (activeStudentIds && !activeStudentIds.has(plan.studentId)) continue;
    for (const goal of plan.goals) {
      if (goal.status !== 'in-progress') continue;
      const last = lastGoalUpdate(goal) ?? plan.startDate;
      if (!last || daysBetween(last, today) > days) out.push({ plan, goal, lastUpdate: lastGoalUpdate(goal) });
    }
  }
  return out;
}

/**
 * Students whose most recent recorded goal value moved toward the goal target
 * compared with the goal baseline (in an active or completed plan).
 * This only reflects data entered by the educator.
 */
export function studentsMakingProgress(plans: InterventionPlan[], activeStudentIds?: Set<string>): Set<string> {
  const out = new Set<string>();
  for (const plan of plans) {
    if (plan.status !== 'active' && plan.status !== 'completed') continue;
    if (activeStudentIds && !activeStudentIds.has(plan.studentId)) continue;
    for (const g of plan.goals) {
      if (g.status === 'met' || goalDirection(g.baseline, g.target, latestGoalValue(g)) === 'toward') {
        out.add(plan.studentId);
      }
    }
  }
  return out;
}

export interface UpcomingItem {
  date: string;
  studentId: string;
  label: string;
  kind: 'assessment' | 'plan-review' | 'goal-target';
}

export function upcomingItems(students: Student[], plans: InterventionPlan[], today: string, horizonDays = 30): UpcomingItem[] {
  const end = addDays(today, horizonDays);
  const active = new Set(students.filter((s) => s.status === 'active').map((s) => s.id));
  const out: UpcomingItem[] = [];
  for (const s of students) {
    if (active.has(s.id) && s.nextAssessmentDate && s.nextAssessmentDate >= today && s.nextAssessmentDate <= end) {
      out.push({ date: s.nextAssessmentDate, studentId: s.id, label: 'Scheduled assessment', kind: 'assessment' });
    }
  }
  for (const p of plans) {
    if (!active.has(p.studentId) || !(p.status === 'active' || p.status === 'planned')) continue;
    if (p.reviewDate && p.reviewDate >= today && p.reviewDate <= end) {
      out.push({ date: p.reviewDate, studentId: p.studentId, label: `Plan review: ${p.title}`, kind: 'plan-review' });
    }
    for (const g of p.goals) {
      if (g.status === 'in-progress' && g.targetDate && g.targetDate >= today && g.targetDate <= end) {
        out.push({ date: g.targetDate, studentId: p.studentId, label: `Goal target date: ${g.description}`, kind: 'goal-target' });
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export interface FluencyPoint {
  date: string;
  wcpm: number | null;
  accuracy: number | null;
  passage: string;
  id: string;
}

export function fluencySeries(assessments: Assessment[], studentId: string, from?: string, to?: string): FluencyPoint[] {
  return oldestFirst(
    assessments.filter(
      (a) => a.studentId === studentId && a.category === 'fluency' && a.fluency && (!from || a.date >= from) && (!to || a.date <= to),
    ),
  ).map((a) => ({
    id: a.id,
    date: a.date,
    wcpm: a.fluency!.wcpm,
    accuracy: a.fluency!.accuracy,
    passage: a.fluency!.passage,
  }));
}

export interface PeriodSummary {
  period: string; // start date of week / month
  sessions: number;
  minutes: number;
  students: number;
}

export function summarizeSessions(sessions: SessionLog[], by: 'week' | 'month'): PeriodSummary[] {
  const map = new Map<string, { sessions: number; minutes: number; students: Set<string> }>();
  for (const s of sessions) {
    if (s.attendance === 'absent') continue;
    const key = by === 'week' ? startOfWeek(s.date) : startOfMonth(s.date);
    const e = map.get(key) ?? { sessions: 0, minutes: 0, students: new Set<string>() };
    e.sessions++;
    e.minutes += s.durationMinutes ?? 0;
    e.students.add(s.studentId);
    map.set(key, e);
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([period, e]) => ({ period, sessions: e.sessions, minutes: e.minutes, students: e.students.size }));
}

/** Consecutive periods ending at `endPeriod`, filling gaps with zeros. */
export function fillPeriods(rows: PeriodSummary[], by: 'week' | 'month', endDate: string, count: number): PeriodSummary[] {
  const keys: string[] = [];
  let cursor = by === 'week' ? startOfWeek(endDate) : startOfMonth(endDate);
  for (let i = 0; i < count; i++) {
    keys.unshift(cursor);
    if (by === 'week') cursor = addDays(cursor, -7);
    else {
      const [y, m] = cursor.split('-').map(Number);
      const prev = m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`;
      cursor = prev;
    }
  }
  const map = new Map(rows.map((r) => [r.period, r]));
  return keys.map((k) => map.get(k) ?? { period: k, sessions: 0, minutes: 0, students: 0 });
}

export interface ActivityItem {
  at: string; // ISO timestamp of the change
  kind: 'student' | 'assessment' | 'session' | 'plan' | 'skill' | 'group';
  text: string;
  studentId?: string;
  link: string;
}

export function recentActivity(
  data: {
    students: Student[];
    assessments: Assessment[];
    sessions: SessionLog[];
    plans: InterventionPlan[];
    skillRecords: SkillRecord[];
    templateName: (id: string) => string;
    skillName: (id: string) => string;
  },
  limit = 8,
): ActivityItem[] {
  const byId = new Map(data.students.map((s) => [s.id, s]));
  const name = (id: string) => fullName(byId.get(id));
  const items: ActivityItem[] = [];
  for (const s of data.students) {
    items.push({ at: s.createdAt, kind: 'student', text: `Added student ${fullName(s)}`, studentId: s.id, link: `#/students/${s.id}` });
  }
  for (const a of data.assessments) {
    items.push({
      at: a.createdAt,
      kind: 'assessment',
      text: `${data.templateName(a.templateId)} assessment recorded for ${name(a.studentId)}`,
      studentId: a.studentId,
      link: `#/assessments/${a.id}`,
    });
  }
  const seenGroupSessions = new Set<string>();
  for (const s of data.sessions) {
    if (s.groupSessionId) {
      if (seenGroupSessions.has(s.groupSessionId)) continue;
      seenGroupSessions.add(s.groupSessionId);
      items.push({ at: s.createdAt, kind: 'session', text: `Group session logged: ${s.skill || s.activity}`, link: `#/sessions` });
      continue;
    }
    items.push({
      at: s.createdAt,
      kind: 'session',
      text: `Session logged for ${name(s.studentId)}${s.skill ? ` (${s.skill})` : ''}`,
      studentId: s.studentId,
      link: `#/sessions`,
    });
  }
  for (const p of data.plans) {
    items.push({ at: p.createdAt, kind: 'plan', text: `Plan created: ${p.title} for ${name(p.studentId)}`, studentId: p.studentId, link: `#/plans/${p.id}` });
  }
  for (const r of data.skillRecords) {
    items.push({
      at: r.createdAt,
      kind: 'skill',
      text: `${name(r.studentId)}: ${data.skillName(r.skillId)} updated`,
      studentId: r.studentId,
      link: `#/skills?student=${r.studentId}`,
    });
  }
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/** Student sort comparator by name. */
export function byName(a: Student, b: Student): number {
  return (a.lastName || a.firstName).localeCompare(b.lastName || b.firstName) || a.firstName.localeCompare(b.firstName);
}
