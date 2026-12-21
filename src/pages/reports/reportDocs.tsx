// Printable report documents. All content is derived from stored records.

import type { ReactNode } from 'react';
import type { AppSettings, Assessment, AssessmentTemplate, InterventionPlan, ReadingGroup, SessionLog, Skill, SkillCategory, Student } from '../../lib/types';
import { useSettings } from '../../app/context';
import { gradeLabel } from '../../components/domain';
import { INTERVENTION_STATUS_LABELS, PLAN_STATUS_LABELS, GOAL_STATUS_LABELS, WEEKDAYS } from '../../lib/defaults';
import { fullName, newestFirst, latestGoalValue, summarizeSessions, byName } from '../../lib/insights';
import { goalPercent } from '../../lib/calc';
import { FluencySection, GoalsSection, RatingSection, ScoreSection, SkillsSection, filterRange, type StudentData } from '../progress/sections';
import { assessmentHeadline, assessmentSummaryItems } from '../assessments/summary';
import { formatSlotTime, slotEnd } from '../groups/GroupForm';
import { formatTime } from '../sessions/SessionList';
import { SimpleBarChart } from '../../components/charts';
import { shortDate, todayISO } from '../../lib/dates';

export interface ReportOptions {
  from?: string;
  to?: string;
  includeCharts: boolean;
  includeNotes: boolean;
  includeTeacher: boolean;
  includeOrganization: boolean;
}

export interface AllData {
  students: Student[];
  assessments: Assessment[];
  plans: InterventionPlan[];
  sessions: SessionLog[];
  groups: ReadingGroup[];
  templates: AssessmentTemplate[];
  skillRecords: StudentData['skillRecords'];
  benchmarks: StudentData['benchmarks'];
  categories: SkillCategory[];
  skills: Skill[];
}

export function studentData(all: AllData, studentId: string): StudentData | null {
  const student = all.students.find((s) => s.id === studentId);
  if (!student) return null;
  return {
    student,
    assessments: all.assessments.filter((a) => a.studentId === studentId),
    plans: all.plans.filter((p) => p.studentId === studentId),
    sessions: all.sessions.filter((s) => s.studentId === studentId),
    skillRecords: all.skillRecords.filter((r) => r.studentId === studentId),
    benchmarks: all.benchmarks,
    templates: all.templates,
  };
}

// ---------- Layout primitives ----------

export function ReportHeader({ title, subject, meta, opts, settings }: { title: string; subject?: ReactNode; meta: { label: string; value: ReactNode }[]; opts: ReportOptions; settings: AppSettings }) {
  const { fmt } = useSettings();
  const period = opts.from || opts.to ? `${opts.from ? fmt(opts.from) : 'Earliest record'} to ${opts.to ? fmt(opts.to) : fmt(todayISO())}` : 'All records';
  const by = [opts.includeTeacher && settings.teacherName, opts.includeOrganization && settings.organization].filter(Boolean).join(' · ');
  return (
    <header className="mb-6 border-b-2 border-[#24364B] pb-4">
      <div className="flex items-start justify-between gap-6">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.08em] text-[#526477] uppercase">{title}</p>
          {subject && <h1 className="mt-1 text-[22px] leading-tight font-semibold text-[#24364B]">{subject}</h1>}
        </div>
        <div className="shrink-0 text-right text-[11.5px] leading-5 text-[#526477]">
          <p>Generated {fmt(todayISO())}</p>
          {by && <p>{by}</p>}
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-[12px] sm:grid-cols-4">
        <div>
          <dt className="text-[#7B858D]">Reporting period</dt>
          <dd className="font-medium text-[#263238]">{period}</dd>
        </div>
        {meta.map((m) => (
          <div key={m.label}>
            <dt className="text-[#7B858D]">{m.label}</dt>
            <dd className="font-medium text-[#263238]">{m.value || '—'}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
}

export function RSection({ title, children, breakBefore }: { title: string; children: ReactNode; breakBefore?: boolean }) {
  return (
    <section className={`mb-7 ${breakBefore ? 'break-before' : ''}`}>
      <h2 className="mb-3 border-b border-[#E4E8E5] pb-1.5 text-[14px] font-semibold tracking-tight text-[#24364B]">{title}</h2>
      {children}
    </section>
  );
}

export function ReportFooter({ settings }: { settings: AppSettings }) {
  return (
    <footer className="mt-6 break-inside-avoid border-t border-[#E4E8E5] pt-3 text-[10.5px] leading-relaxed text-[#7B858D]">
      {settings.report.footerNote && <p className="mb-1 whitespace-pre-line text-[#526477]">{settings.report.footerNote}</p>}
      <p>
        This report summarizes records entered by the educator. Measured results are counts and calculations from recorded assessments; ratings and observations reflect the educator's professional judgement. It is not a standardized assessment report or a diagnosis.
      </p>
    </footer>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded border border-dashed border-[#D3D9D5] px-4 py-5 text-center text-[12.5px] text-[#7B858D]">{children}</p>;
}

export function SmallTable({ head, rows, align }: { head: string[]; rows: ReactNode[][]; align?: ('left' | 'right')[] }) {
  return (
    <table className="table-base text-[12.5px] [&_td]:py-2 [&_th]:py-2">
      <thead>
        <tr>
          {head.map((h, i) => (
            <th key={h} className={align?.[i] === 'right' ? 'text-right' : ''}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="avoid-break">
            {r.map((c, j) => (
              <td key={j} className={align?.[j] === 'right' ? 'text-right tabular-nums' : ''}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function studentMeta(s: Student) {
  return [
    { label: 'Grade', value: gradeLabel(s.grade) },
    { label: 'Intervention status', value: INTERVENTION_STATUS_LABELS[s.interventionStatus] },
    { label: 'Reading level', value: s.readingLevel },
  ];
}

function StudentProfileBlock({ s }: { s: Student }) {
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-[12.5px]">
      <div>
        <p className="text-[#7B858D]">Primary reading concerns</p>
        <p className="text-[#263238]">{s.concerns.join(', ') || '—'}</p>
      </div>
      <div>
        <p className="text-[#7B858D]">Target skills</p>
        <p className="text-[#263238]">{s.targetSkills.join(', ') || '—'}</p>
      </div>
    </div>
  );
}

// ---------- Session summary block ----------

function SessionSummaryBlock({ sessions, showStudent, students, opts, groups }: { sessions: SessionLog[]; showStudent: boolean; students: Map<string, Student>; opts: ReportOptions; groups: ReadingGroup[] }) {
  const { fmt } = useSettings();
  const inRange = filterRange(sessions, opts.from, opts.to);
  const present = inRange.filter((s) => s.attendance !== 'absent');
  const absent = inRange.length - present.length;
  if (!inRange.length) return <Empty>No intervention sessions were logged in this period.</Empty>;
  const minutes = present.reduce((n, s) => n + (s.durationMinutes ?? 0), 0);
  const skillCounts = new Map<string, number>();
  for (const s of present) if (s.skill) skillCounts.set(s.skill, (skillCounts.get(s.skill) ?? 0) + 1);
  const topSkills = [...skillCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const weeks = summarizeSessions(present, 'week');
  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-4 gap-3 text-[12.5px]">
        <Stat label="Sessions attended" value={present.length} />
        <Stat label="Total minutes" value={minutes.toLocaleString()} />
        <Stat label="Average minutes" value={present.length ? Math.round(minutes / present.length) : '—'} />
        <Stat label="Recorded absences" value={absent} />
      </div>
      {opts.includeCharts && weeks.length > 1 && (
        <div className="avoid-break">
          <p className="mb-1 text-[11.5px] text-[#7B858D]">Sessions per week</p>
          <SimpleBarChart data={weeks as unknown as Record<string, unknown>[]} xKey="period" xFormatter={shortDate} series={[{ key: 'sessions', label: 'Sessions', color: '#78947E' }]} width={680} height={170} animate={false} />
        </div>
      )}
      {topSkills.length > 0 && (
        <div className="avoid-break">
          <p className="mb-1.5 text-[12.5px] font-medium text-[#24364B]">Skills practiced</p>
          <SmallTable head={['Skill', 'Sessions']} align={['left', 'right']} rows={topSkills.map(([k, n]) => [k, n])} />
        </div>
      )}
      <div>
        <h4 className="mb-1.5 text-[12.5px] font-medium text-[#24364B]">Session log</h4>
        <SmallTable
          head={[...(showStudent ? ['Student'] : []), 'Date', 'Min', 'Skill / activity', 'Performance', ...(opts.includeNotes ? ['Notes / next steps'] : [])]}
          rows={newestFirst(inRange).map((s) => [
            ...(showStudent ? [fullName(students.get(s.studentId))] : []),
            <span key="d" className="whitespace-nowrap">
              {fmt(s.date)}
              {s.startTime && <span className="block text-[11px] text-[#7B858D]">{formatTime(s.startTime)}</span>}
            </span>,
            s.attendance === 'absent' ? '—' : s.durationMinutes ?? '—',
            <span key="s">
              <span className="font-medium">{s.skill || '—'}</span>
              {s.activity && <span className="block text-[11.5px] text-[#526477]">{s.activity}</span>}
              {s.groupId && <span className="block text-[11px] text-[#7B858D]">Group: {groupName.get(s.groupId) ?? 'Removed group'}</span>}
            </span>,
            s.attendance === 'absent' ? 'Absent' : s.performance || '—',
            ...(opts.includeNotes
              ? [
                  <span key="n" className="text-[11.5px]">
                    {s.notes}
                    {s.nextSteps && <span className="block text-[#526477]">Next: {s.nextSteps}</span>}
                  </span>,
                ]
              : []),
          ])}
        />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded border border-[#E4E8E5] bg-[#F9FAF9] px-3 py-2">
      <p className="text-[10.5px] tracking-wide text-[#7B858D] uppercase">{label}</p>
      <p className="text-[17px] font-semibold text-[#24364B] tabular-nums">{value}</p>
    </div>
  );
}

function PlansBlock({ plans, opts }: { plans: InterventionPlan[]; opts: ReportOptions }) {
  const { fmt } = useSettings();
  if (!plans.length) return <Empty>No intervention plans recorded.</Empty>;
  return (
    <SmallTable
      head={['Plan', 'Status', 'Dates', 'Strategy and schedule', 'Goals']}
      rows={plans.map((p) => [
        <span key="t">
          <span className="font-medium">{p.title}</span>
          {p.targetSkill && <span className="block text-[11.5px] text-[#526477]">Target: {p.targetSkill}</span>}
        </span>,
        PLAN_STATUS_LABELS[p.status],
        <span key="d" className="text-[11.5px] whitespace-nowrap">
          {fmt(p.startDate)}
          {p.reviewDate && <span className="block text-[#526477]">Review {fmt(p.reviewDate)}</span>}
        </span>,
        <span key="s" className="text-[11.5px]">
          {p.strategy}
          {(p.frequency || p.duration) && <span className="block text-[#526477]">{[p.frequency, p.duration].filter(Boolean).join(' · ')}</span>}
        </span>,
        <span key="g" className="text-[11.5px]">
          {p.goals.length ? `${p.goals.filter((g) => g.status === 'met').length} of ${p.goals.length} met` : 'None'}
          {opts.includeNotes && p.notes && <span className="block text-[#526477]">{p.notes}</span>}
        </span>,
      ])}
    />
  );
}

function ObservationsBlock({ data, opts }: { data: StudentData; opts: ReportOptions }) {
  const { fmt } = useSettings();
  const notes = [
    ...filterRange(data.assessments, opts.from, opts.to)
      .filter((a) => a.notes?.trim())
      .map((a) => ({ date: a.date, source: 'Assessment', text: a.notes!.trim() })),
    ...filterRange(data.sessions, opts.from, opts.to)
      .filter((s) => s.notes?.trim())
      .map((s) => ({ date: s.date, source: 'Session', text: s.notes!.trim() })),
    ...filterRange(data.skillRecords, opts.from, opts.to)
      .filter((r) => r.note?.trim())
      .map((r) => ({ date: r.date, source: 'Skill', text: r.note!.trim() })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  if (!notes.length && !data.student.notes) return <Empty>No observations recorded in this period.</Empty>;
  return (
    <div className="space-y-2 text-[12.5px]">
      {data.student.notes && (
        <p className="rounded bg-[#F5F6F4] px-3 py-2 whitespace-pre-line">
          <span className="font-medium">Teacher notes: </span>
          {data.student.notes}
        </p>
      )}
      <ul className="space-y-1.5">
        {notes.slice(0, 25).map((n, i) => (
          <li key={i} className="avoid-break flex gap-3">
            <span className="w-24 shrink-0 text-[#7B858D]">{fmt(n.date)}</span>
            <span className="w-20 shrink-0 text-[#7B858D]">{n.source}</span>
            <span className="whitespace-pre-line">{n.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function NextStepsBlock({ data }: { data: StudentData }) {
  const { fmt } = useSettings();
  const steps = newestFirst(data.sessions)
    .filter((s) => s.nextSteps?.trim())
    .slice(0, 5)
    .map((s) => ({ date: s.date, text: s.nextSteps!.trim() }));
  const today = todayISO();
  const upcoming = [
    ...data.plans.filter((p) => (p.status === 'active' || p.status === 'planned') && p.reviewDate && p.reviewDate >= today).map((p) => ({ date: p.reviewDate!, text: `Plan review: ${p.title}` })),
    ...(data.student.nextAssessmentDate && data.student.nextAssessmentDate >= today ? [{ date: data.student.nextAssessmentDate, text: 'Scheduled assessment' }] : []),
  ].sort((a, b) => a.date.localeCompare(b.date));
  if (!steps.length && !upcoming.length) return <Empty>No next steps or upcoming dates recorded.</Empty>;
  return (
    <div className="grid grid-cols-2 gap-6 text-[12.5px]">
      <div>
        <p className="mb-1.5 font-medium text-[#24364B]">Recorded next steps</p>
        {steps.length ? (
          <ul className="list-disc space-y-1 pl-4">
            {steps.map((s, i) => (
              <li key={i}>
                {s.text} <span className="text-[#7B858D]">({fmt(s.date)})</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[#7B858D]">None recorded.</p>
        )}
      </div>
      <div>
        <p className="mb-1.5 font-medium text-[#24364B]">Upcoming dates</p>
        {upcoming.length ? (
          <ul className="space-y-1">
            {upcoming.map((u, i) => (
              <li key={i}>
                <span className="font-medium">{fmt(u.date)}</span> {u.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[#7B858D]">None scheduled.</p>
        )}
      </div>
    </div>
  );
}

function AssessmentHistory({ data, opts, categories }: { data: StudentData; opts: ReportOptions; categories?: string[] }) {
  const { fmt, scale } = useSettings();
  const list = newestFirst(filterRange(data.assessments, opts.from, opts.to)).filter((a) => !categories || categories.includes(a.category));
  if (!list.length) return <Empty>No assessments recorded in this period.</Empty>;
  return (
    <div className="space-y-3">
      {list.map((a) => {
        const t = data.templates.find((x) => x.id === a.templateId);
        const items = assessmentSummaryItems(a, t, scale).filter((i) => opts.includeNotes || i.nature !== 'observation');
        return (
          <div key={a.id} className="avoid-break rounded border border-[#E4E8E5] px-3 py-2.5 text-[12px]">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-semibold text-[#24364B]">
                {t?.name ?? 'Assessment'} <span className="font-normal text-[#526477]">· {a.assessmentType}</span>
              </p>
              <p className="text-[#526477]">{fmt(a.date)}</p>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-x-6 gap-y-0.5">
              {items.map((i) => (
                <p key={i.id} className="flex justify-between gap-3 border-b border-dotted border-[#E4E8E5] py-0.5">
                  <span className="text-[#526477]">
                    {i.label}
                    {i.nature === 'rated' && <span className="text-[#B7893A]"> (rating)</span>}
                  </span>
                  <span className="text-right font-medium tabular-nums">{i.value}</span>
                </p>
              ))}
            </div>
            {opts.includeNotes && a.notes && <p className="mt-1.5 text-[#526477]">Notes: {a.notes}</p>}
          </div>
        );
      })}
    </div>
  );
}

// ---------- Report documents ----------

export function StudentReport({ data, all, opts, settings }: { data: StudentData; all: AllData; opts: ReportOptions; settings: AppSettings }) {
  const s = data.student;
  const students = new Map(all.students.map((x) => [x.id, x]));
  const plans = data.plans.filter((p) => p.status !== 'discontinued');
  return (
    <>
      <ReportHeader title="Individual Student Reading Report" subject={fullName(s)} meta={studentMeta(s)} opts={opts} settings={settings} />
      <RSection title="Student profile">
        <StudentProfileBlock s={s} />
      </RSection>
      <RSection title="Intervention plans and goals">
        <PlansBlock plans={plans} opts={opts} />
        {plans.some((p) => p.goals.length) && (
          <div className="mt-4">
            <GoalsSection data={data} print planIds={plans.map((p) => p.id)} charts={opts.includeCharts} />
          </div>
        )}
      </RSection>
      <RSection title="Fluency">
        <FluencySection data={data} from={opts.from} to={opts.to} print charts={opts.includeCharts} />
      </RSection>
      <RSection title="Phonics">
        <ScoreSection data={data} categories={['phonics']} title="Phonics results" from={opts.from} to={opts.to} print charts={opts.includeCharts} />
        <div className="mt-5">
          <SkillsSection data={data} categories={all.categories} skills={all.skills} from={opts.from} to={opts.to} />
        </div>
      </RSection>
      <RSection title="Comprehension and general reading">
        <RatingSection data={data} categories={['comprehension']} title="Comprehension ratings" from={opts.from} to={opts.to} includeObservations={false} />
        <div className="mt-5">
          <ScoreSection data={data} categories={['general', 'spelling', 'comprehension', 'custom']} title="Other scored results (including spelling)" from={opts.from} to={opts.to} print charts={opts.includeCharts} />
        </div>
      </RSection>
      <RSection title="Intervention history">
        <SessionSummaryBlock sessions={data.sessions} showStudent={false} students={students} opts={{ ...opts, includeNotes: false }} groups={all.groups} />
      </RSection>
      {opts.includeNotes && (
        <RSection title="Teacher observations">
          <ObservationsBlock data={data} opts={opts} />
        </RSection>
      )}
      <RSection title="Next steps">
        <NextStepsBlock data={data} />
      </RSection>
      <ReportFooter settings={settings} />
    </>
  );
}

export function PhonicsReport({ data, all, opts, settings }: { data: StudentData; all: AllData; opts: ReportOptions; settings: AppSettings }) {
  return (
    <>
      <ReportHeader title="Phonics Progress Report" subject={fullName(data.student)} meta={studentMeta(data.student)} opts={opts} settings={settings} />
      <RSection title="Phonics assessment results">
        <ScoreSection data={data} categories={['phonics']} title="Baseline and most recent results" from={opts.from} to={opts.to} print charts={opts.includeCharts} />
      </RSection>
      <RSection title="Phonics skill development">
        <SkillsSection data={data} categories={all.categories} skills={all.skills} from={opts.from} to={opts.to} detailed />
      </RSection>
      <RSection title="Phonics assessment history">
        <AssessmentHistory data={data} opts={opts} categories={['phonics']} />
      </RSection>
      <ReportFooter settings={settings} />
    </>
  );
}

export function FluencyReport({ data, opts, settings }: { data: StudentData; opts: ReportOptions; settings: AppSettings }) {
  return (
    <>
      <ReportHeader title="Fluency Progress Report" subject={fullName(data.student)} meta={studentMeta(data.student)} opts={opts} settings={settings} />
      <RSection title="Oral reading fluency">
        <FluencySection data={data} from={opts.from} to={opts.to} print charts={opts.includeCharts} />
      </RSection>
      <RSection title="Expression and phrasing">
        <RatingSection data={data} categories={['fluency']} title="Fluency quality ratings" from={opts.from} to={opts.to} includeObservations={opts.includeNotes} />
      </RSection>
      <ReportFooter settings={settings} />
    </>
  );
}

export function ComprehensionReport({ data, opts, settings }: { data: StudentData; opts: ReportOptions; settings: AppSettings }) {
  return (
    <>
      <ReportHeader title="Comprehension Report" subject={fullName(data.student)} meta={studentMeta(data.student)} opts={opts} settings={settings} />
      <RSection title="Comprehension ratings">
        <RatingSection data={data} categories={['comprehension']} title="Ratings by date" from={opts.from} to={opts.to} includeObservations={opts.includeNotes} />
      </RSection>
      <RSection title="Comprehension questions">
        <ScoreSection data={data} categories={['comprehension']} title="Questions answered correctly" from={opts.from} to={opts.to} print charts={opts.includeCharts} />
      </RSection>
      <RSection title="Comprehension assessment history">
        <AssessmentHistory data={data} opts={opts} categories={['comprehension']} />
      </RSection>
      <ReportFooter settings={settings} />
    </>
  );
}

export function AssessmentHistoryReport({ data, opts, settings }: { data: StudentData; opts: ReportOptions; settings: AppSettings }) {
  const { scale, fmt } = useSettings();
  const list = newestFirst(filterRange(data.assessments, opts.from, opts.to));
  return (
    <>
      <ReportHeader title="Assessment History Report" subject={fullName(data.student)} meta={[...studentMeta(data.student).slice(0, 2), { label: 'Assessments', value: String(list.length) }]} opts={opts} settings={settings} />
      <RSection title="Summary">
        {list.length ? (
          <SmallTable
            head={['Date', 'Assessment', 'Type', 'Results']}
            rows={list.map((a) => {
              const t = data.templates.find((x) => x.id === a.templateId);
              return [<span key="d" className="whitespace-nowrap">{fmt(a.date)}</span>, t?.name ?? 'Assessment', a.assessmentType, assessmentHeadline(a, t, scale)];
            })}
          />
        ) : (
          <Empty>No assessments recorded in this period.</Empty>
        )}
      </RSection>
      {list.length > 0 && (
        <RSection title="Detailed results">
          <AssessmentHistory data={data} opts={opts} />
        </RSection>
      )}
      <ReportFooter settings={settings} />
    </>
  );
}

export function SessionReport({ all, studentId, opts, settings }: { all: AllData; studentId?: string; opts: ReportOptions; settings: AppSettings }) {
  const students = new Map(all.students.map((x) => [x.id, x]));
  const s = studentId ? students.get(studentId) : undefined;
  const sessions = s ? all.sessions.filter((x) => x.studentId === s.id) : all.sessions;
  const perStudent = !s
    ? [...new Set(filterRange(sessions, opts.from, opts.to).map((x) => x.studentId))]
        .map((id) => {
          const rows = filterRange(sessions, opts.from, opts.to).filter((x) => x.studentId === id && x.attendance !== 'absent');
          return { st: students.get(id), n: rows.length, min: rows.reduce((a, b) => a + (b.durationMinutes ?? 0), 0) };
        })
        .filter((r) => r.st)
        .sort((a, b) => byName(a.st!, b.st!))
    : [];
  return (
    <>
      <ReportHeader title="Intervention Session Summary" subject={s ? fullName(s) : 'All students'} meta={s ? studentMeta(s).slice(0, 2) : [{ label: 'Students', value: String(perStudent.length) }]} opts={opts} settings={settings} />
      {!s && perStudent.length > 0 && (
        <RSection title="Sessions by student">
          <SmallTable head={['Student', 'Grade', 'Sessions', 'Minutes']} align={['left', 'left', 'right', 'right']} rows={perStudent.map((r) => [fullName(r.st), gradeLabel(r.st!.grade), r.n, r.min])} />
        </RSection>
      )}
      <RSection title="Session summary">
        <SessionSummaryBlock sessions={sessions} showStudent={!s} students={students} opts={opts} groups={all.groups} />
      </RSection>
      <ReportFooter settings={settings} />
    </>
  );
}

export function PlanReport({ plan, all, opts, settings }: { plan: InterventionPlan; all: AllData; opts: ReportOptions; settings: AppSettings }) {
  const { fmt } = useSettings();
  const data = studentData(all, plan.studentId);
  const students = new Map(all.students.map((x) => [x.id, x]));
  const baseline = plan.baselineAssessmentId ? all.assessments.find((a) => a.id === plan.baselineAssessmentId) : undefined;
  const linked = all.sessions.filter((s) => s.planId === plan.id);
  if (!data) return <Empty>The student for this plan no longer exists.</Empty>;
  const field = (label: string, value: ReactNode) => (
    <div className="avoid-break">
      <p className="text-[11.5px] text-[#7B858D]">{label}</p>
      <p className="text-[12.5px] whitespace-pre-line text-[#263238]">{value || '—'}</p>
    </div>
  );
  return (
    <>
      <ReportHeader
        title="Intervention Plan"
        subject={plan.title}
        meta={[
          { label: 'Student', value: fullName(data.student) },
          { label: 'Grade', value: gradeLabel(data.student.grade) },
          { label: 'Status', value: PLAN_STATUS_LABELS[plan.status] },
        ]}
        opts={opts}
        settings={settings}
      />
      <RSection title="Plan details">
        <div className="grid grid-cols-2 gap-x-6 gap-y-3">
          {field('Start date', fmt(plan.startDate))}
          {field('Review date', plan.reviewDate ? fmt(plan.reviewDate) : '')}
          {field('Target skill', plan.targetSkill)}
          {field('Baseline', [baseline ? `${fmt(baseline.date)} assessment` : '', plan.baselineSummary].filter(Boolean).join(': '))}
          {field('Intervention strategy', plan.strategy)}
          {field('Progress monitoring method', plan.monitoringMethod)}
          {field('Frequency', plan.frequency)}
          {field('Duration', plan.duration)}
        </div>
        {opts.includeNotes && plan.notes && <div className="mt-3">{field('Teacher notes', plan.notes)}</div>}
      </RSection>
      <RSection title="Goals">
        {plan.goals.length ? (
          <>
            <SmallTable
              head={['Goal', 'Baseline', 'Target', 'Most recent', 'Status']}
              align={['left', 'right', 'right', 'right', 'left']}
              rows={plan.goals.map((g) => {
                const latest = latestGoalValue(g);
                const pct = goalPercent(g.baseline, g.target, latest);
                return [
                  <span key="g">
                    <span className="font-medium">{g.description}</span>
                    {g.measure && <span className="block text-[11.5px] text-[#526477]">{g.measure}</span>}
                    {g.targetDate && <span className="block text-[11px] text-[#7B858D]">Target date {fmt(g.targetDate)}</span>}
                  </span>,
                  g.baseline ?? '—',
                  g.target ?? '—',
                  latest === null ? '—' : `${latest}${pct !== null ? ` (${pct}%)` : ''}`,
                  GOAL_STATUS_LABELS[g.status],
                ];
              })}
            />
            <p className="mt-1.5 text-[11px] text-[#7B858D]">Percentages show the share of the distance from baseline to target covered by the most recent recorded value.</p>
            {opts.includeCharts && (
              <div className="mt-4">
                <GoalsSection data={data} print planIds={[plan.id]} />
              </div>
            )}
            <div className="mt-4 space-y-3">
              {plan.goals
                .filter((g) => g.progress.length)
                .map((g) => (
                  <div key={g.id} className="avoid-break">
                    <p className="mb-1 text-[12.5px] font-medium text-[#24364B]">Progress records: {g.description}</p>
                    <SmallTable head={['Date', 'Value', 'Note']} align={['left', 'right', 'left']} rows={[...g.progress].sort((a, b) => a.date.localeCompare(b.date)).map((p) => [fmt(p.date), p.value ?? '—', p.note ?? ''])} />
                  </div>
                ))}
            </div>
          </>
        ) : (
          <Empty>No goals have been added to this plan.</Empty>
        )}
      </RSection>
      <RSection title="Sessions linked to this plan">
        <SessionSummaryBlock sessions={linked} showStudent={false} students={students} opts={opts} groups={all.groups} />
      </RSection>
      <ReportFooter settings={settings} />
    </>
  );
}

export function GroupReport({ all, groupId, opts, settings }: { all: AllData; groupId?: string; opts: ReportOptions; settings: AppSettings }) {
  const { fmt } = useSettings();
  const students = new Map(all.students.map((x) => [x.id, x]));
  const groups = (groupId ? all.groups.filter((g) => g.id === groupId) : all.groups.filter((g) => g.active)).sort((a, b) => a.name.localeCompare(b.name));
  const weekdays: string[] = [...WEEKDAYS];
  const days = weekdays.filter((d) => d !== 'Sat' && d !== 'Sun').concat(weekdays.filter((d) => (d === 'Sat' || d === 'Sun') && groups.some((g) => g.schedule.some((s) => s.day === d))));
  const single = groups.length === 1 && groupId ? groups[0] : null;
  return (
    <>
      <ReportHeader
        title={single ? 'Reading Group Report' : 'Reading Group Schedule and Rosters'}
        subject={single ? single.name : `${groups.length} active group${groups.length === 1 ? '' : 's'}`}
        meta={single ? [{ label: 'Members', value: String(single.studentIds.length) }, { label: 'Frequency', value: single.frequency }, { label: 'Duration', value: single.durationMinutes ? `${single.durationMinutes} minutes` : '' }] : []}
        opts={opts}
        settings={settings}
      />
      {groups.length === 0 && <Empty>No groups to show.</Empty>}
      {groups.length > 0 && (
        <RSection title="Weekly schedule">
          <table className="table-base text-[12px] [&_td]:py-2 [&_th]:py-2">
            <thead>
              <tr>
                {days.map((d) => (
                  <th key={d}>{d}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                {days.map((d) => {
                  const slots = groups
                    .flatMap((g) => g.schedule.filter((s) => s.day === d).map((s) => ({ g, s })))
                    .sort((a, b) => a.s.start.localeCompare(b.s.start));
                  return (
                    <td key={d} className="align-top">
                      {slots.length ? (
                        <ul className="space-y-2">
                          {slots.map(({ g, s }) => (
                            <li key={s.id}>
                              <span className="font-medium">{formatSlotTime(s.start)}</span>
                              {g.durationMinutes ? <span className="text-[#7B858D]">–{formatSlotTime(slotEnd(s.start, g.durationMinutes))}</span> : null}
                              <span className="block">{g.name}</span>
                              {g.location && <span className="block text-[11px] text-[#7B858D]">{g.location}</span>}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-[#B0B8BE]">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </RSection>
      )}
      {groups.map((g, gi) => {
        const members = g.studentIds.map((id) => students.get(id)).filter((x): x is Student => !!x).sort(byName);
        const gs = filterRange(all.sessions.filter((s) => s.groupId === g.id), opts.from, opts.to);
        const sessionsHeld = new Set(gs.map((s) => s.groupSessionId ?? s.id)).size;
        return (
          <RSection key={g.id} title={`Roster: ${g.name}`} breakBefore={!single && gi > 0}>
            <div className="mb-3 grid grid-cols-3 gap-x-6 text-[12px]">
              <p>
                <span className="text-[#7B858D]">Target skills: </span>
                {g.targetSkills.join(', ') || '—'}
              </p>
              <p>
                <span className="text-[#7B858D]">Schedule: </span>
                {g.schedule.length ? g.schedule.map((s) => `${s.day} ${formatSlotTime(s.start)}`).join(', ') : 'Not set'}
              </p>
              <p>
                <span className="text-[#7B858D]">Sessions recorded in period: </span>
                {sessionsHeld}
              </p>
            </div>
            {members.length ? (
              <SmallTable
                head={['Student', 'Grade', 'Intervention status', 'Target skills', 'Attendance']}
                rows={members.map((m) => {
                  const mine = gs.filter((s) => s.studentId === m.id);
                  const present = mine.filter((s) => s.attendance !== 'absent').length;
                  return [fullName(m), gradeLabel(m.grade), INTERVENTION_STATUS_LABELS[m.interventionStatus], m.targetSkills.join(', ') || '—', mine.length ? `${present} of ${mine.length}` : '—'];
                })}
              />
            ) : (
              <Empty>No students in this group.</Empty>
            )}
            {opts.includeNotes && g.notes && <p className="mt-2 text-[12px] text-[#526477]">Notes: {g.notes}</p>}
            {single && gs.length > 0 && (
              <div className="mt-4">
                <p className="mb-1.5 text-[12.5px] font-medium text-[#24364B]">Recent group sessions</p>
                <SmallTable
                  head={['Date', 'Skill', 'Activity', 'Present']}
                  rows={[...new Map(newestFirst(gs).map((s) => [s.groupSessionId ?? s.id, s])).values()].slice(0, 15).map((s) => {
                    const same = gs.filter((x) => (x.groupSessionId ?? x.id) === (s.groupSessionId ?? s.id));
                    return [fmt(s.date), s.skill || '—', s.activity || '—', `${same.filter((x) => x.attendance !== 'absent').length} of ${same.length}`];
                  })}
                />
              </div>
            )}
          </RSection>
        );
      })}
      <ReportFooter settings={settings} />
    </>
  );
}
