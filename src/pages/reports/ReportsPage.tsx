import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { formLabel } from '../../lib/importer/store';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  CalendarCheck2,
  ClipboardList,
  FileScan,
  FileText,
  GitCompareArrows,
  SpellCheck,
  TrendingUp,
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
import { AssessmentComparisonReport, ImportedAssessmentReport, ImportedProgressReport, PhonicsAssessmentReport, QuestionGradingReport, SpellingAssessmentReport, importedOf } from './importedReports';

type ReportType = 'student' | 'phonics' | 'fluency' | 'comprehension' | 'sessions' | 'plan' | 'group' | 'assessments' | 'imported' | 'questions' | 'phonics-assessment' | 'spelling' | 'comparison' | 'imported-progress' | 'qpa-result' | 'qpa-progress' | 'qpa-class' | 'qpa-forms';
type Subject = 'student' | 'student-optional' | 'plan' | 'group' | 'student-assessment' | 'student-template';

const TYPES: { value: ReportType; label: string; icon: LucideIcon; description: string; subject: Subject; group?: string; href?: string }[] = [
  { value: 'student', label: 'Individual student reading report', icon: FileText, description: 'Profile, plans and goals, fluency, phonics, comprehension, sessions, observations and next steps.', subject: 'student' },
  { value: 'phonics', label: 'Phonics progress report', icon: ListChecks, description: 'Phonics results over time and skill status development.', subject: 'student' },
  { value: 'fluency', label: 'Fluency progress report', icon: Gauge, description: 'Words correct per minute, accuracy and expression ratings.', subject: 'student' },
  { value: 'comprehension', label: 'Comprehension report', icon: BookOpen, description: 'Comprehension ratings and question results by date.', subject: 'student' },
  { value: 'sessions', label: 'Intervention session summary', icon: CalendarCheck2, description: 'Sessions, minutes and skills practiced for one student or all students.', subject: 'student-optional' },
  { value: 'plan', label: 'Intervention plan report', icon: Target, description: 'A printable intervention plan with goals and progress records.', subject: 'plan' },
  { value: 'group', label: 'Reading group report', icon: UsersRound, description: 'Group roster with attendance, or the weekly schedule for all groups.', subject: 'group' },
  { value: 'assessments', label: 'Assessment history report', icon: ClipboardList, description: 'Every assessment for a student with detailed results.', subject: 'student' },
  { value: 'qpa-result', label: 'Quick Phonics assessment report', icon: SpellCheck, description: 'One Quick Phonics Assessment with every skill set, task scores, error patterns and suggested focus.', subject: 'student', group: 'Quick Phonics Assessment', href: '/phonics/reports?type=result' },
  { value: 'qpa-progress', label: 'Quick Phonics progress report', icon: TrendingUp, description: 'Latest and previous results on the 13 skill sets. Suited to parent conferences.', subject: 'student', group: 'Quick Phonics Assessment', href: '/phonics/reports?type=progress' },
  { value: 'qpa-class', label: 'Class phonics summary', icon: UsersRound, description: 'Latest Quick Phonics result on each skill set for every active student.', subject: 'student', group: 'Quick Phonics Assessment', href: '/phonics/reports?type=class' },
  { value: 'qpa-forms', label: 'Quick Phonics forms for paper', icon: Printer, description: 'Student item sheets and a teacher record form to give the assessment on paper.', subject: 'student', group: 'Quick Phonics Assessment', href: '/phonics/print' },
  { value: 'imported', label: 'Imported assessment report', icon: FileScan, description: 'One imported result with section and task scores.', subject: 'student-assessment', group: 'Imported assessments' },
  { value: 'questions', label: 'Question-level grading report', icon: ListChecks, description: 'Every answer, the answer key, the points and how it was graded.', subject: 'student-assessment', group: 'Imported assessments' },
  { value: 'phonics-assessment', label: 'Imported phonics assessment report', icon: BookOpen, description: 'Phonics results imported with the Assessment Importer, across the 13 skill sets.', subject: 'student', group: 'Imported assessments' },
  { value: 'spelling', label: 'Spelling assessment report', icon: SpellCheck, description: 'Spelling results over time and words to practise.', subject: 'student', group: 'Imported assessments' },
  { value: 'comparison', label: 'Assessment comparison report', icon: GitCompareArrows, description: 'Attempts of the same assessment side by side, with forms.', subject: 'student-template', group: 'Imported assessments' },
  { value: 'imported-progress', label: 'Student progress report', icon: TrendingUp, description: 'First and latest imported results for each assessment.', subject: 'student', group: 'Imported assessments' },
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
  const assessmentId = query.get('assessment') ?? '';
  const itemplateId = query.get('itemplate') ?? '';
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
    navigate(withQuery('/reports', { type, student: studentId, plan: planId, group: groupId, assessment: assessmentId || undefined, itemplate: itemplateId || undefined, from, to, ...patch }), { replace: true });

  const ids = { pick: useFieldId('rp'), type: useFieldId('rt'), subject: useFieldId('rs'), from: useFieldId('rf'), to: useFieldId('rto') };

  const activeStudents = useMemo(() => (all?.students ?? []).filter((s) => s.status === 'active' || s.id === studentId).sort(byName), [all, studentId]);

  // Default the subject when switching report types.
  useEffect(() => {
    if (!all) return;
    if (def.subject.startsWith('student') && def.subject !== 'student-optional' && !studentId && activeStudents.length) setQ({ student: activeStudents[0].id });
    if (def.subject === 'plan' && !planId && all.plans.length) {
      const rank = (status: string) => (status === 'active' ? 0 : status === 'planned' ? 1 : 2);
      const p = [...all.plans].sort((a, b) => rank(a.status) - rank(b.status) || b.startDate.localeCompare(a.startDate))[0];
      setQ({ plan: p.id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, all === null]);

  const plan = all?.plans.find((p) => p.id === planId);
  const sd = all && studentId ? studentData(all, studentId) : null;
  const importedList = sd ? importedOf(sd) : [];
  const importedTemplates = [...new Map(importedList.map((a) => [a.imported.importTemplateId, a.imported.templateName])).entries()];
  const chosenImported = importedList.find((a) => a.id === assessmentId) ?? importedList[importedList.length - 1];
  // Default comparison: the most recently used assessment that has at least two results.
  const comparable = [...importedList].reverse().find((a) => importedList.filter((b) => b.imported.importTemplateId === a.imported.importTemplateId).length >= 2);
  const chosenTemplate = importedTemplates.some(([id]) => id === itemplateId) ? itemplateId : ((comparable ?? chosenImported)?.imported.importTemplateId ?? '');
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
    else if (type === 'phonics-assessment') doc = <PhonicsAssessmentReport data={sd} opts={reportOpts} settings={settings} />;
    else if (type === 'spelling') doc = <SpellingAssessmentReport data={sd} opts={reportOpts} settings={settings} />;
    else if (type === 'imported-progress') doc = <ImportedProgressReport data={sd} opts={reportOpts} settings={settings} />;
  } else if (def.subject === 'student-assessment' || def.subject === 'student-template') {
    if (!activeStudents.length) missing = 'Add a student first.';
    else if (!sd) missing = 'Choose a student.';
    else if (!importedList.length) missing = 'This student has no imported assessments yet. Use the Assessment Importer to grade one.';
    else if (type === 'imported' && chosenImported) doc = <ImportedAssessmentReport data={sd} a={chosenImported} opts={reportOpts} settings={settings} />;
    else if (type === 'questions' && chosenImported) doc = <QuestionGradingReport data={sd} a={chosenImported} opts={reportOpts} settings={settings} />;
    else if (type === 'comparison') doc = <AssessmentComparisonReport data={sd} templateId={chosenTemplate} opts={reportOpts} settings={settings} />;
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
              {TYPES.map((t, k) => (
                <li key={t.value}>
                  {t.group && t.group !== TYPES[k - 1]?.group && (
                    <p className="border-b border-line bg-surface-2 px-4 py-2 text-[11px] font-semibold tracking-wide text-muted uppercase">{t.group}</p>
                  )}
                  <button
                    type="button"
                    aria-current={type === t.value ? 'true' : undefined}
                    onClick={() => t.href ? navigate(studentId && !t.href.endsWith('class') ? `${t.href}&student=${studentId}` : t.href) : navigate(withQuery('/reports', { type: t.value, student: t.subject.startsWith('student') ? studentId : undefined, assessment: assessmentId || undefined, from, to }), { replace: true })}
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
              {(def.subject === 'student-assessment' || def.subject === 'student-template') && (
                <Field label="Student" htmlFor={ids.subject}>
                  <StudentSelect id={ids.subject} students={activeStudents} value={studentId} onChange={(id) => setQ({ student: id, assessment: undefined, itemplate: undefined })} />
                </Field>
              )}
              {def.subject === 'student-assessment' && importedList.length > 0 && (
                <Field label="Imported assessment" htmlFor={ids.pick} className="sm:col-span-3">
                  <Select id={ids.pick} value={chosenImported?.id ?? ''} onChange={(e) => setQ({ assessment: e.target.value })}>
                    {[...importedList].reverse().map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.date} · {a.imported.templateName}
                        {a.imported.form ? ` (${formLabel(a.imported.form)})` : ''} · {a.imported.totals.score}/{a.imported.totals.max}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              {def.subject === 'student-template' && importedTemplates.length > 0 && (
                <Field label="Assessment to compare" htmlFor={ids.pick} className="sm:col-span-3">
                  <Select id={ids.pick} value={chosenTemplate} onChange={(e) => setQ({ itemplate: e.target.value })}>
                    {importedTemplates.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name} ({importedList.filter((a) => a.imported.importTemplateId === id).length} results)
                      </option>
                    ))}
                  </Select>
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
