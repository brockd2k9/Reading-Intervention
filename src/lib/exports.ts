// CSV export builders (pure functions over records).

import { toCsv } from './csv';
import { scorePercent, isScore } from './calc';
import { fullName } from './insights';
import type { Assessment, AssessmentTemplate, RatingScale, SessionLog, Skill, SkillCategory, SkillRecord, Student, ReadingGroup, InterventionPlan } from './types';
import { INTERVENTION_STATUS_LABELS, SKILL_STATUS_META, PLAN_STATUS_LABELS } from './defaults';

export function studentsCsv(students: Student[]): string {
  return toCsv(
    ['First name', 'Last name', 'Student ID', 'Grade', 'Status', 'Intervention status', 'Reading level', 'Primary concerns', 'Target skills', 'Date of birth', 'Date added', 'Next assessment due', 'Teacher notes', 'Sample record'],
    students.map((s) => [
      s.firstName,
      s.lastName,
      s.studentCode,
      s.grade,
      s.status === 'active' ? 'Active' : 'Archived',
      INTERVENTION_STATUS_LABELS[s.interventionStatus] ?? s.interventionStatus,
      s.readingLevel,
      s.concerns.join('; '),
      s.targetSkills.join('; '),
      s.dateOfBirth,
      s.dateAdded,
      s.nextAssessmentDate,
      s.notes,
      s.isSample ? 'Yes' : '',
    ]),
  );
}

type ScaleLookup = (id: string) => RatingScale;

function fieldValueText(a: Assessment, t: AssessmentTemplate | undefined, scale: ScaleLookup): string {
  if (!t) return '';
  const parts: string[] = [];
  for (const f of t.fields) {
    const v = a.values[f.id];
    if (v === null || v === undefined || v === '') continue;
    if (f.kind === 'score' && isScore(v)) {
      if (v.correct === null || v.total === null) continue;
      const p = scorePercent(v);
      parts.push(`${f.label}: ${v.correct}/${v.total}${p !== null ? ` (${p}%)` : ''}`);
    } else if (f.kind === 'rating' && typeof v === 'number') {
      parts.push(`${f.label}: ${scale(f.scaleId ?? 'general').labels[v - 1] ?? v}`);
    } else if (f.kind === 'number' && typeof v === 'number') {
      parts.push(`${f.label}: ${v}${f.unit ? ` ${f.unit}` : ''}`);
    } else if (typeof v === 'string') {
      parts.push(`${f.label}: ${v}`);
    }
  }
  return parts.join(' | ');
}

export function assessmentsCsv(assessments: Assessment[], students: Map<string, Student>, templates: AssessmentTemplate[], scale: ScaleLookup): string {
  const sorted = [...assessments].sort((a, b) => a.date.localeCompare(b.date));
  return toCsv(
    ['Date', 'Student', 'Grade', 'Assessment', 'Category', 'Assessment type', 'Passage', 'Passage level', 'Reading time (s)', 'Words attempted', 'Errors', 'Words correct per minute', 'Accuracy (%)', 'Results', 'Notes', 'Sample record'],
    sorted.map((a) => {
      const s = students.get(a.studentId);
      const t = templates.find((x) => x.id === a.templateId);
      return [
        a.date,
        fullName(s),
        s?.grade,
        t?.name ?? 'Removed assessment type',
        a.category,
        a.assessmentType,
        a.fluency?.passage,
        a.fluency?.passageLevel,
        a.fluency?.seconds,
        a.fluency?.wordsAttempted,
        a.fluency?.errors,
        a.fluency?.wcpm,
        a.fluency?.accuracy,
        fieldValueText(a, t, scale),
        a.notes,
        a.isSample ? 'Yes' : '',
      ];
    }),
  );
}

/** One row per individual result, convenient for spreadsheets and pivot tables. */
export function assessmentResultsCsv(assessments: Assessment[], students: Map<string, Student>, templates: AssessmentTemplate[], scale: ScaleLookup): string {
  const rows: (string | number | null | undefined)[][] = [];
  for (const a of [...assessments].sort((x, y) => x.date.localeCompare(y.date))) {
    const s = students.get(a.studentId);
    const t = templates.find((x) => x.id === a.templateId);
    const base = [a.date, fullName(s), s?.grade, t?.name ?? 'Removed assessment type', a.assessmentType];
    if (a.fluency) {
      rows.push([...base, 'Words correct per minute', 'Measured', a.fluency.wcpm, '', '', '']);
      rows.push([...base, 'Accuracy (%)', 'Measured', a.fluency.accuracy, '', '', '']);
    }
    for (const f of t?.fields ?? []) {
      const v = a.values[f.id];
      if (v === null || v === undefined || v === '') continue;
      if (f.kind === 'score' && isScore(v) && v.correct !== null && v.total !== null) {
        rows.push([...base, f.label, 'Measured', scorePercent(v), v.correct, v.total, '']);
      } else if (f.kind === 'rating' && typeof v === 'number') {
        rows.push([...base, f.label, 'Teacher rating', v, '', '', scale(f.scaleId ?? 'general').labels[v - 1] ?? '']);
      } else if (f.kind === 'number' && typeof v === 'number') {
        rows.push([...base, f.label, 'Measured', v, '', '', f.unit ?? '']);
      } else if (typeof v === 'string') {
        rows.push([...base, f.label, 'Observation', '', '', '', v]);
      }
    }
  }
  return toCsv(['Date', 'Student', 'Grade', 'Assessment', 'Assessment type', 'Result', 'Kind', 'Value', 'Correct', 'Total', 'Label / text'], rows);
}

export function sessionsCsv(sessions: SessionLog[], students: Map<string, Student>, groups: ReadingGroup[], plans: InterventionPlan[]): string {
  const g = new Map(groups.map((x) => [x.id, x.name]));
  const p = new Map(plans.map((x) => [x.id, x.title]));
  return toCsv(
    ['Date', 'Start time', 'Student', 'Grade', 'Attendance', 'Duration (min)', 'Skill practiced', 'Activity', 'Intervention strategy', 'Performance', 'Notes', 'Next steps', 'Group', 'Plan', 'Sample record'],
    [...sessions]
      .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? ''))
      .map((s) => {
        const st = students.get(s.studentId);
        return [
          s.date,
          s.startTime,
          fullName(st),
          st?.grade,
          s.attendance === 'absent' ? 'Absent' : 'Present',
          s.durationMinutes,
          s.skill,
          s.activity,
          s.strategy,
          s.performance,
          s.notes,
          s.nextSteps,
          s.groupId ? g.get(s.groupId) ?? '' : '',
          s.planId ? p.get(s.planId) ?? '' : '',
          s.isSample ? 'Yes' : '',
        ];
      }),
  );
}

export function skillsCsv(records: SkillRecord[], students: Map<string, Student>, skills: Skill[], categories: SkillCategory[]): string {
  const sk = new Map(skills.map((s) => [s.id, s]));
  const cat = new Map(categories.map((c) => [c.id, c.name]));
  return toCsv(
    ['Date', 'Student', 'Grade', 'Category', 'Skill', 'Status', 'Note'],
    [...records]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => {
        const s = sk.get(r.skillId);
        const st = students.get(r.studentId);
        return [r.date, fullName(st), st?.grade, s ? cat.get(s.categoryId) : '', s?.name ?? 'Removed skill', SKILL_STATUS_META[r.status]?.label ?? r.status, r.note];
      }),
  );
}

export function plansCsv(plans: InterventionPlan[], students: Map<string, Student>): string {
  const rows: (string | number | null | undefined)[][] = [];
  for (const p of plans) {
    const st = students.get(p.studentId);
    const goals = p.goals.length ? p.goals : [null];
    for (const g of goals) {
      const latest = g ? [...g.progress].filter((x) => typeof x.value === 'number').sort((a, b) => b.date.localeCompare(a.date))[0] : undefined;
      rows.push([
        fullName(st),
        p.title,
        PLAN_STATUS_LABELS[p.status],
        p.startDate,
        p.reviewDate,
        p.targetSkill,
        p.strategy,
        p.frequency,
        p.duration,
        p.monitoringMethod,
        g?.description,
        g?.measure,
        g?.baseline,
        g?.target,
        latest?.value,
        latest?.date,
      ]);
    }
  }
  return toCsv(
    ['Student', 'Plan', 'Status', 'Start date', 'Review date', 'Target skill', 'Strategy', 'Frequency', 'Duration', 'Progress monitoring', 'Goal', 'Measure', 'Baseline', 'Target', 'Latest value', 'Latest value date'],
    rows,
  );
}
