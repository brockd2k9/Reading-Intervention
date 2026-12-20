import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  CalendarCheck2,
  ClipboardList,
  FileText,
  Gauge,
  ListChecks,
  MessageSquareText,
  Printer,
  Target,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { db } from '../../lib/db';
import { useSettings } from '../../app/context';
import { useSkillCatalog, useTemplates } from '../../app/data';
import { navigate, withQuery } from '../../app/router';
import { Button, Checkbox, EmptyState, Field, Input, Notice, PageHeader, Select, Spinner, cx, useFieldId } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { fullName, byName } from '../../lib/insights';
import { PLAN_STATUS_LABELS } from '../../lib/defaults';
import { todayISO } from '../../lib/dates';
import {
  AssessmentHistoryReport,
  ComprehensionReport,
  FluencyReport,
  GroupReport,
  PhonicsReport,
  PlanReport,
  SessionReport,
  StudentReport,
  studentData,
  type AllData,
  type ReportOptions,
} from './reportDocs';

type ReportType = 'student' | 'phonics' | 'fluency' | 'comprehension' | 'sessions' | 'plan' | 'group' | 'assessments';

const TYPES: { value: ReportType; label: string; icon: LucideIcon; description: string; subject: 'student' | 'student-optional' | 'plan' | 'group' }[] = [
  { value: 'student', label: 'Individual student reading report', icon: FileText, description: 'Profile, plans and goals, fluency, phonics, comprehension, sessions, observations and next steps.', subject: 'student' },
  { value: 'phonics', label: 'Phonics progress report', icon: ListChecks, description: 'Phonics results over time and skill status development.', subject: 'student' },
  { value: 'fluency', label: 'Fluency progress report', icon: Gauge, description: 'Words correct per minute, accuracy and expression ratings.', subject: 'student' },
  { value: 'comprehension', label: 'Comprehension report', icon: BookOpen, description: 'Comprehension ratings and question results by date.', subject: 'student' },
  { value: 'sessions', label: 'Intervention session summary', icon: CalendarCheck2, description: 'Sessions, minutes and skills practiced for one student or all students.', subject: 'student-optional' },
  { value: 'plan', label: 'Intervention plan report', icon: Target, description: 'A printable intervention plan with goals and progress records.', subject: 'plan' },
  { value: 'group', label: 'Reading group report', icon: UsersRound, description: 'Group roster with attendance, or the weekly schedule for all groups.', subject: 'group' },
  { value: 'assessments', label: 'Assessment history report', icon: ClipboardList, description: 'Every assessment for a student with detailed results.', subject: 'student' },
];

export function ReportsPage({ query }: { query: URLSearchParams }) {
  const { settings } = useSettings();
  const templates = useTemplates();
  const { categories, skills } = useSkillCatalog();
  const raw = useLiveQuery(async () => {
    const [students, assessments, plans, sessions, groups, skillRecords, benchmarks] = await Promise.all([
      db.students.toArray(),
      db.assessments.toArray(),
      db.plans.toArray(),
      db.sessions.toArray(),
      db.groups.toArray(),
      db.skillRecords.toArray(),
      db.benchmarks.toArray(),
    ]);
    return { students, assessments, plans, sessions, groups, skillRecords, benchmarks };
  }, []);
  const all: AllData | null = useMemo(() => (raw ? { ...raw, templates, categories, skills } : null), [raw, templates, categories, skills]);

  const type = (TYPES.some((t) => t.value === query.get('type')) ? query.get('type') : 'student') as ReportType;
  const studentId = query.get('student') ?? '';
  const planId = query.get('plan') ?? '';
  const groupId = query.get('group') ?? '';
  const from = query.get('from') ?? '';
  const to = query.get('to') ?? '';
  const def = TYPES.find((t) => t.value === type)!;

  const [opts, setOpts] = useState<Omit<ReportOptions, 'from' | 'to'>>({
    includeCharts: settings.report.includeCharts,
    includeNotes: settings.report.includeNotes,
    includeTeacher: settings.report.includeTeacher,
    includeOrganization: settings.report.includeOrganization,
  });

  const setQ = (patch: Record<string, string | undefined>) =>
    navigate(withQuery('/reports', { type, student: studentId, plan: planId, group: groupId, from, to, ...patch }), { replace: true });

  const ids = { type: useFieldId('rt'), subject: useFieldId('rs'), from: useFieldId('rf'), to: useFieldId('rto') };

  const activeStudents = useMemo(() => (all?.students ?? []).filter((s) => s.status === 'active' || s.id === studentId).sort(byName), [all, studentId]);

  // Default the subject when switching report types.
  useEffect(() => {
    if (!all) return;
    if (def.subject === 'student' && !studentId && activeStudents.length) setQ({ student: activeStudents[0].id });
    if (def.subject === 'plan' && !planId && all.plans.length) {
      const rank = (status: string) => (status === 'active' ? 0 : status === 'planned' ? 1 : 2);
      const p = [...all.plans].sort((a, b) => rank(a.status) - rank(b.status) || b.startDate.localeCompare(a.startDate))[0];
      setQ({ plan: p.id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, all === null]);

  const plan = all?.plans.find((p) => p.id === planId);
  const sd = all && studentId ? studentData(all, studentId) : null;
  const reportOpts: ReportOptions = { ...opts, from: from || undefined, to: to || undefined };

  const docTitle = useMemo(() => {
    const who = def.subject === 'plan' ? plan?.title : def.subject === 'group' ? all?.groups.find((g) => g.id === groupId)?.name ?? 'All groups' : sd ? fullName(sd.student) : 'All students';
    return `${def.label} - ${who ?? ''} - ${todayISO()}`.replace(/[\\/:*?"<>|]/g, '');
  }, [def, plan, all, groupId, sd]);

  useEffect(() => {
    const original = document.title;
    const before = () => (document.title = docTitle);
    const after = () => (document.title = original);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
      document.title = original;
    };
  }, [docTitle]);

  if (!all) return <Spinner />;

  let doc: ReactNode = null;
  let missing: ReactNode = null;
  if (def.subject === 'student') {
    if (!activeStudents.length) missing = 'Add a student and record some information to create this report.';
    else if (!sd) missing = 'Choose a student.';
    else if (type === 'student') doc = <StudentReport data={sd} all={all} opts={reportOpts} settings={settings} />;
    else if (type === 'phonics') doc = <PhonicsReport data={sd} all={all} opts={reportOpts} settings={settings} />;
    else if (type === 'fluency') doc = <FluencyReport data={sd} opts={reportOpts} settings={settings} />;
    else if (type === 'comprehension') doc = <ComprehensionReport data={sd} opts={reportOpts} settings={settings} />;
    else if (type === 'assessments') doc = <AssessmentHistoryReport data={sd} opts={reportOpts} settings={settings} />;
  } else if (def.subject === 'student-optional') {
    doc = <SessionReport all={all} studentId={studentId || undefined} opts={reportOpts} settings={settings} />;
  } else if (def.subject === 'plan') {
    if (!all.plans.length) missing = 'Create an intervention plan to print it.';
    else if (!plan) missing = 'Choose a plan.';
    else doc = <PlanReport plan={plan} all={all} opts={reportOpts} settings={settings} />;
  } else if (def.subject === 'group') {
    if (!all.groups.length) missing = 'Create a reading group to print rosters and schedules.';
    else doc = <GroupReport all={all} groupId={groupId || undefined} opts={reportOpts} settings={settings} />;
  }

  const studentsMap = new Map(all.students.map((s) => [s.id, s]));

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Reports"
          description="Choose a report, preview it below, then print it or save it as a PDF from the print dialog."
          actions={
            <Button variant="primary" icon={Printer} onClick={() => window.print()} disabled={!doc}>
              Print or save as PDF
            </Button>
          }
        />
        <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
          <nav aria-label="Report types" className="card overflow-hidden">
            <ul>
              {TYPES.map((t) => (
                <li key={t.value}>
                  <button
                    type="button"
                    aria-current={type === t.value ? 'true' : undefined}
                    onClick={() => navigate(withQuery('/reports', { type: t.value, student: t.subject.startsWith('student') ? studentId : undefined, from, to }), { replace: true })}
                    className={cx(
                      'flex w-full items-start gap-3 border-b border-line px-4 py-3 text-left transition-colors last:border-b-0',
                      type === t.value ? 'bg-blue-soft' : 'hover:bg-surface-2',
                    )}
                  >
                    <t.icon size={16} className={cx('mt-0.5 shrink-0', type === t.value ? 'text-blue-ink' : 'text-muted')} aria-hidden />
                    <span>
                      <span className={cx('block text-[13.5px] font-medium', type === t.value ? 'text-blue-ink' : 'text-heading')}>{t.label}</span>
                      <span className="block text-[12px] text-muted">{t.description}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div className="card self-start p-5">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
              {def.subject === 'student' && (
                <Field label="Student" htmlFor={ids.subject}>
                  <StudentSelect id={ids.subject} students={activeStudents} value={studentId} onChange={(id) => setQ({ student: id })} />
                </Field>
              )}
              {def.subject === 'student-optional' && (
                <Field label="Student" htmlFor={ids.subject}>
                  <StudentSelect id={ids.subject} students={activeStudents} value={studentId} onChange={(id) => setQ({ student: id || undefined })} blankLabel="All students" />
                </Field>
              )}
              {def.subject === 'plan' && (
                <Field label="Plan" htmlFor={ids.subject}>
                  <Select id={ids.subject} value={planId} onChange={(e) => setQ({ plan: e.target.value })}>
                    <option value="">Choose a plan</option>
                    {[...all.plans]
                      .sort((a, b) => fullName(studentsMap.get(a.studentId)).localeCompare(fullName(studentsMap.get(b.studentId))))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {fullName(studentsMap.get(p.studentId))}: {p.title} ({PLAN_STATUS_LABELS[p.status]})
                        </option>
                      ))}
                  </Select>
                </Field>
              )}
              {def.subject === 'group' && (
                <Field label="Group" htmlFor={ids.subject}>
                  <Select id={ids.subject} value={groupId} onChange={(e) => setQ({ group: e.target.value || undefined })}>
                    <option value="">All active groups (schedule)</option>
                    {[...all.groups]
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                          {g.active ? '' : ' (inactive)'}
                        </option>
                      ))}
                  </Select>
                </Field>
              )}
              <Field label="From" htmlFor={ids.from} hint="Leave blank for all dates">
                <Input id={ids.from} type="date" value={from} max={to || undefined} onChange={(e) => setQ({ from: e.target.value || undefined })} />
              </Field>
              <Field label="To" htmlFor={ids.to}>
                <Input id={ids.to} type="date" value={to} min={from || undefined} onChange={(e) => setQ({ to: e.target.value || undefined })} />
              </Field>
            </div>
            <fieldset className="mt-4 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-4">
              <legend className="sr-only">Report options</legend>
              <Checkbox checked={opts.includeCharts} onChange={(v) => setOpts((o) => ({ ...o, includeCharts: v }))} label="Progress graphs" />
              <Checkbox checked={opts.includeNotes} onChange={(v) => setOpts((o) => ({ ...o, includeNotes: v }))} label="Notes and observations" />
              <Checkbox checked={opts.includeTeacher && !!settings.teacherName} onChange={(v) => setOpts((o) => ({ ...o, includeTeacher: v }))} label="Teacher name" disabled={!settings.teacherName} />
              <Checkbox checked={opts.includeOrganization && !!settings.organization} onChange={(v) => setOpts((o) => ({ ...o, includeOrganization: v }))} label="School or organization" disabled={!settings.organization} />
            </fieldset>
            <div className="mt-4">
              <Notice tone="blue" icon={MessageSquareText}>
                In the print dialog choose <strong>Save as PDF</strong> to create a PDF. For the cleanest result, set paper size to Letter and turn off "Headers and footers" under More settings.
              </Notice>
            </div>
          </div>
        </div>
        <p className="mt-6 mb-3 text-[12px] font-semibold tracking-wide text-muted uppercase">Print preview</p>
      </div>

      {missing ? (
        <div className="card no-print">
          <EmptyState icon={FileText} title="Nothing to preview yet">
            {missing}
          </EmptyState>
        </div>
      ) : (
        <div className="overflow-x-auto pb-6 print:overflow-visible print:pb-0">
          <article
            className="report-page mx-auto w-[8.5in] max-w-none bg-white px-[0.6in] py-[0.6in] text-[#263238] shadow-[0_2px_16px_rgba(15,23,32,0.10)] ring-1 ring-[#E4E8E5]"
            aria-label="Report preview"
            data-testid="report"
          >
            <div className="report-light">{doc}</div>
          </article>
        </div>
      )}
    </>
  );
}
