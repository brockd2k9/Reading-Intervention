import { useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { FileText, MessageSquareText, Printer, User, Users, ClipboardList } from 'lucide-react';
import { Button, Checkbox, EmptyState, Field, Input, Notice, PageHeader, Select, Spinner, cx, useFieldId } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { useSettings } from '../../app/context';
import { navigate, withQuery } from '../../app/router';
import { db } from '../../lib/db';
import { byName, fullName } from '../../lib/insights';
import type { AppSettings, Assessment, Student } from '../../lib/types';
import { DIFFICULTY_LABEL, GRADE_LABEL } from '../../lib/fluency/labels';
import { formalReadings, latestChange, practiceByPassage, filterFormal, filterPractice, type FormalReading } from '../../lib/fluency/history';
import { ERROR_LABELS, emptyByType, fmtSeconds } from '../../lib/fluency/scoring';
import { tokenize } from '../../lib/fluency/wordcount';
import { ERROR_TYPES, type PracticeAttempt } from '../../lib/fluency/types';
import { Empty, ReportHeader, RSection, SmallTable, type ReportOptions } from '../reports/reportDocs';
import { FormalCharts, PracticeChart, wcpmGoalLines, type FluencyData } from './FluencyProgress';
import { FluencySubnav, MarkLegend, PassageWords } from './parts';

type FType = 'student' | 'session' | 'class';
const TYPES: { value: FType; label: string; icon: typeof User; description: string }[] = [
  { value: 'student', label: 'Student fluency report', icon: User, description: 'Formal fluency results over time, error patterns, charts, comprehension and practice.' },
  { value: 'session', label: 'Single assessment', icon: ClipboardList, description: 'One fluency assessment with the marked passage.' },
  { value: 'class', label: 'Class fluency summary', icon: Users, description: 'Latest formal fluency result for each active student.' },
];

interface FOpts extends ReportOptions {
  includePractice: boolean;
  includeErrors: boolean;
  includeComprehension: boolean;
}

const v = (n: number | null | undefined, s = '') => (n === null || n === undefined ? '–' : `${n}${s}`);
const sgn = (n: number | null, s = '') => (n === null ? '–' : `${n > 0 ? '+' : ''}${n}${s}`);

function FluencyFooter({ settings }: { settings: AppSettings }) {
  return (
    <footer className="mt-6 break-inside-avoid border-t border-[#E4E8E5] pt-3 text-[10.5px] leading-relaxed text-[#7B858D]">
      {settings.report.footerNote && <p className="mb-1 whitespace-pre-line text-[#526477]">{settings.report.footerNote}</p>}
      <p>
        WCPM = (words attempted − errors counted) ÷ minutes read; accuracy = words correct ÷ words attempted. Passages from the Passage Library are original practice and progress-monitoring passages. They are not standardized, norm-referenced or equated with each other, so results on different passages are not directly comparable, and practice readings are reported separately from formal assessments. This report is not a diagnosis or a reading-level placement.
      </p>
    </footer>
  );
}

function StudentFluencyReport({ data, assessments, opts, settings }: { data: FluencyData; assessments: Assessment[]; opts: FOpts; settings: AppSettings }) {
  const { fmt } = useSettings();
  const f = { from: opts.from, to: opts.to };
  const formal = filterFormal(data.formal, f);
  const practice = filterPractice(data.practice, f);
  const ch = latestChange(formal);
  const refs = wcpmGoalLines(data);
  const details = assessments.filter((a) => formal.some((r) => r.id === a.id && r.detailed)).map((a) => a.fluency!.details!);
  const byType = emptyByType();
  let sc = 0;
  for (const d of details) {
    for (const t of ERROR_TYPES) byType[t] += d.score.byType[t];
    sc += d.score.selfCorrections;
  }
  const withComp = formal.filter((r) => r.comprehension);
  const groups = practiceByPassage(practice);
  return (
    <>
      <ReportHeader
        title="Student fluency report"
        subject={fullName(data.student)}
        meta={[
          { label: 'Grade', value: data.student.grade ? `Grade ${data.student.grade}` : '' },
          { label: 'Formal assessments', value: String(formal.length) },
          { label: 'Practice readings', value: opts.includePractice ? String(practice.length) : 'Not included' },
        ]}
        opts={opts}
        settings={settings}
      />
      <RSection title="Summary">
        {ch.latest ? (
          <div className="avoid-break">
            <div className="grid grid-cols-4 gap-3 text-[12.5px]">
              {[
                ['Latest WCPM', v(ch.latest.wcpm), fmt(ch.latest.date)],
                ['Previous WCPM', v(ch.previous?.wcpm), ch.previous ? fmt(ch.previous.date) : 'none'],
                ['Change', sgn(ch.wcpmChange), 'latest minus previous'],
                ['Latest accuracy', v(ch.latest.accuracy, '%'), ch.accuracyChange !== null ? `${sgn(ch.accuracyChange, ' points')}` : ''],
              ].map(([l, val, h]) => (
                <div key={l} className="rounded border border-[#E4E8E5] px-3 py-2">
                  <p className="text-[11px] text-[#7B858D]">{l}</p>
                  <p className="text-[20px] font-semibold text-[#24364B] tabular-nums">{val}</p>
                  <p className="text-[11px] text-[#7B858D]">{h}</p>
                </div>
              ))}
            </div>
            {ch.comparability && <p className="mt-2 text-[12px] text-[#526477]">{ch.comparability.note}</p>}
            {refs.length > 0 && <p className="mt-1 text-[12px] text-[#526477]">Goals and benchmarks: {refs.map((r) => `${r.label} (${r.y} WCPM)`).join('; ')}.</p>}
          </div>
        ) : (
          <Empty>No formal fluency assessments in this period.</Empty>
        )}
      </RSection>
      {opts.includeCharts && formal.length > 1 && (
        <RSection title="Progress charts">
          <div className="avoid-break">
            <FormalCharts data={{ ...data, formal }} filter={{ show: 'formal' }} width={320} animate={false} />
          </div>
        </RSection>
      )}
      <RSection title="Formal fluency assessments">
        {formal.length ? (
          <SmallTable
            head={['Date', 'Type', 'Passage', 'WCPM', 'Accuracy', 'Errors', 'SC', 'Time']}
            align={['left', 'left', 'left', 'right', 'right', 'right', 'right', 'right']}
            rows={formal.map((r) => [
              fmt(r.date),
              r.purpose,
              <>
                {r.passageTitle || '—'}
                {r.passageGrade && <span className="block text-[11px] text-[#7B858D]">{`${GRADE_LABEL[r.passageGrade]}${r.passageDifficulty ? `, ${DIFFICULTY_LABEL[r.passageDifficulty].toLowerCase()}` : ''}`}</span>}
              </>,
              v(r.wcpm),
              v(r.accuracy, '%'),
              v(r.errors),
              v(r.selfCorrections),
              r.seconds ? fmtSeconds(r.seconds) : '–',
            ])}
          />
        ) : (
          <Empty>No formal fluency assessments in this period.</Empty>
        )}
      </RSection>
      {opts.includeErrors && details.length > 0 && (
        <RSection title="Error patterns">
          <p className="mb-2 text-[12px] text-[#526477]">Totals across the {details.length} assessment{details.length === 1 ? '' : 's'} with word-level marking.</p>
          <SmallTable
            head={['Error type', 'Total', 'Counted as an error']}
            align={['left', 'right', 'left']}
            rows={[
              ...ERROR_TYPES.filter((t) => byType[t] > 0).map((t) => [ERROR_LABELS[t], String(byType[t]), details.some((d) => d.rules.counted[t]) ? 'Yes' : 'No']),
              ['Self-corrections', String(sc), details.some((d) => d.rules.countSelfCorrections) ? 'Yes' : 'No'],
            ]}
          />
        </RSection>
      )}
      {opts.includeComprehension && withComp.length > 0 && (
        <RSection title="Comprehension">
          <p className="mb-2 text-[12px] text-[#526477]">Recorded separately from WCPM and accuracy.</p>
          <SmallTable head={['Date', 'Passage', 'Result']} rows={withComp.map((r) => [fmt(r.date), r.passageTitle, `${r.comprehension!.correct} correct of ${r.comprehension!.scored} scored (${r.comprehension!.total} questions)`])} />
        </RSection>
      )}
      {opts.includeNotes && formal.some((r) => r.notes) && (
        <RSection title="Teacher comments">
          <ul className="space-y-1.5 text-[12.5px]">
            {formal
              .filter((r) => r.notes)
              .map((r) => (
                <li key={r.id} className="avoid-break">
                  <strong>{fmt(r.date)}</strong> ({r.passageTitle}): <span className="whitespace-pre-line">{r.notes}</span>
                </li>
              ))}
          </ul>
        </RSection>
      )}
      {opts.includePractice && (
        <RSection title="Repeated reading practice (not included in formal results)">
          {groups.length ? (
            <>
              {opts.includeCharts && (
                <div className="avoid-break mb-3">
                  <PracticeChart practice={practice} width={650} animate={false} />
                </div>
              )}
              <SmallTable
                head={['Passage', 'Readings', 'Dates', 'First WCPM', 'Latest WCPM', 'Change', 'Latest accuracy']}
                align={['left', 'right', 'left', 'right', 'right', 'right', 'right']}
                rows={groups.map((g) => [g.passageTitle, String(g.attempts.length), `${fmt(g.first.date)}${g.attempts.length > 1 ? ` – ${fmt(g.last.date)}` : ''}`, v(g.first.score.wcpm), v(g.last.score.wcpm), sgn(g.wcpmChange), v(g.last.score.accuracy, '%')])}
              />
              <p className="mt-2 text-[11.5px] text-[#7B858D]">Gains on repeated readings of the same passage are expected with practice and are not a formal measure of progress.</p>
            </>
          ) : (
            <Empty>No practice readings in this period.</Empty>
          )}
        </RSection>
      )}
      <FluencyFooter settings={settings} />
    </>
  );
}

function SessionReport({ a, student, opts, settings }: { a: Assessment; student: Student; opts: FOpts; settings: AppSettings }) {
  const { fmt } = useSettings();
  const d = a.fluency!.details!;
  const tokens = useMemo(() => tokenize(d.passageText), [d.passageText]);
  const s = d.score;
  return (
    <>
      <ReportHeader
        title="Fluency assessment"
        subject={fullName(student)}
        meta={[
          { label: 'Date', value: fmt(a.date) },
          { label: 'Type', value: a.assessmentType },
          { label: 'Passage', value: `${d.passageTitle} (${GRADE_LABEL[d.passageGrade]})` },
        ]}
        opts={{ ...opts, from: a.date, to: a.date }}
        settings={settings}
      />
      <RSection title="Results">
        <SmallTable
          head={['WCPM', 'Accuracy', 'Words attempted', 'Errors counted', 'Self-corrections', 'Time read']}
          align={['right', 'right', 'right', 'right', 'right', 'right']}
          rows={[[v(s.wcpm), v(s.accuracy, '%'), `${s.wordsAttempted} of ${s.totalWords}`, String(s.countedErrors), String(s.selfCorrections), fmtSeconds(s.elapsedSeconds)]]}
        />
        {s.warnings.length > 0 && (
          <ul className="mt-2 list-disc pl-5 text-[11.5px] text-[#7A5A1B]">
            {s.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
        {d.incomplete && <p className="mt-2 text-[12px] text-[#7A5A1B]">Marked as incomplete.</p>}
      </RSection>
      {opts.includeErrors && (
        <RSection title="Errors by type">
          <SmallTable head={['Error type', 'Number', 'Counted']} align={['left', 'right', 'left']} rows={ERROR_TYPES.filter((t) => s.byType[t] > 0).map((t) => [ERROR_LABELS[t], String(s.byType[t]), d.rules.counted[t] ? 'Yes' : 'No'])} />
          <p className="mt-1 text-[11.5px] text-[#7B858D]">Scoring rules: {d.rules.name}.</p>
        </RSection>
      )}
      <RSection title="Marked passage">
        <div className="text-[#263238]">
          <PassageWords tokens={tokens} fontSize={14} marks={d.marks} rules={d.rules} lastWordIndex={d.lastWordIndex} />
        </div>
        <div className="mt-2 text-[11px]">
          <MarkLegend />
        </div>
      </RSection>
      {opts.includeComprehension && d.comprehension && (
        <RSection title="Comprehension">
          <p className="text-[12.5px]">
            {d.comprehension.correct} correct of {d.comprehension.scored} scored ({d.comprehension.responses.length} questions). Recorded separately from WCPM and accuracy.
          </p>
        </RSection>
      )}
      {opts.includeNotes && a.notes && (
        <RSection title="Teacher comments">
          <p className="text-[12.5px] whitespace-pre-line">{a.notes}</p>
        </RSection>
      )}
      <FluencyFooter settings={settings} />
    </>
  );
}

function ClassReport({ students, assessments, practice, opts, settings }: { students: Student[]; assessments: Assessment[]; practice: PracticeAttempt[]; opts: FOpts; settings: AppSettings }) {
  const { fmt } = useSettings();
  const rows = students.map((s) => {
    const list = filterFormal(formalReadings(assessments, s.id), { from: opts.from, to: opts.to });
    const ch = latestChange(list);
    const pr = filterPractice(
      practice.filter((p) => p.studentId === s.id),
      { from: opts.from, to: opts.to },
    );
    return { s, ch, n: list.length, practice: pr.length };
  });
  const latest = (r: FormalReading | null) => (r ? `${fmt(r.date)} · ${r.passageTitle || '—'}` : '–');
  return (
    <>
      <ReportHeader title="Class fluency summary" subject="Latest formal fluency results" meta={[{ label: 'Students', value: String(students.length) }]} opts={opts} settings={settings} />
      <RSection title="Students">
        {rows.length ? (
          <SmallTable
            head={['Student', 'Grade', 'Latest reading', 'WCPM', 'Accuracy', 'Change', 'Assessments', ...(opts.includePractice ? ['Practice'] : [])]}
            align={['left', 'left', 'left', 'right', 'right', 'right', 'right', 'right']}
            rows={rows.map((r) => [
              fullName(r.s),
              r.s.grade ?? '',
              latest(r.ch.latest),
              v(r.ch.latest?.wcpm),
              v(r.ch.latest?.accuracy, '%'),
              <>
                {sgn(r.ch.wcpmChange)}
                {r.ch.comparability && (r.ch.comparability.kind === 'different' || r.ch.comparability.kind === 'unknown') ? ' *' : ''}
              </>,
              String(r.n),
              ...(opts.includePractice ? [String(r.practice)] : []),
            ])}
          />
        ) : (
          <Empty>No active students.</Empty>
        )}
        <p className="mt-2 text-[11.5px] text-[#7B858D]">Change is the latest WCPM minus the previous one. * The two passages differ in level or one level is not recorded, so the change does not by itself show improvement or decline.</p>
      </RSection>
      <FluencyFooter settings={settings} />
    </>
  );
}

export function FluencyReportsPage({ query }: { query: URLSearchParams }) {
  const { settings } = useSettings();
  const type = (TYPES.some((t) => t.value === query.get('type')) ? query.get('type') : query.get('assessment') ? 'session' : 'student') as FType;
  const studentId = query.get('student') ?? '';
  const assessmentId = query.get('assessment') ?? '';
  const [opts, setOpts] = useState<FOpts>({
    from: query.get('from') ?? undefined,
    to: query.get('to') ?? undefined,
    includeCharts: true,
    includeNotes: true,
    includeTeacher: !!settings.teacherName,
    includeOrganization: !!settings.organization,
    includePractice: true,
    includeErrors: true,
    includeComprehension: true,
  });
  const all = useLiveQuery(async () => {
    const [students, assessments, practice, benchmarks, plans] = await Promise.all([db.students.toArray(), db.assessments.where('category').equals('fluency').toArray(), db.fluencyPractice.toArray(), db.benchmarks.toArray(), db.plans.toArray()]);
    return { students, assessments, practice, benchmarks, plans };
  }, []);
  const ids = { s: useFieldId('frs'), a: useFieldId('fra'), f: useFieldId('frf'), t: useFieldId('frt') };
  const set = (patch: Record<string, string | undefined>) => navigate(withQuery('/fluency/reports', { type, student: studentId || undefined, assessment: assessmentId || undefined, ...patch }), { replace: true });
  if (!all) return <Spinner />;

  const students = all.students.filter((s) => s.status === 'active' || s.id === studentId).sort(byName);
  const student = all.students.find((s) => s.id === studentId);
  const sessionsFor = all.assessments.filter((a) => a.studentId === studentId && a.fluency?.details).sort((a, b) => b.date.localeCompare(a.date));
  const chosen = sessionsFor.find((a) => a.id === assessmentId);

  let doc: ReactNode = null;
  let missing = '';
  if (type === 'class') doc = <ClassReport students={all.students.filter((s) => s.status === 'active').sort(byName)} assessments={all.assessments} practice={all.practice} opts={opts} settings={settings} />;
  else if (!student) missing = 'Choose a student.';
  else if (type === 'session') {
    if (!chosen) missing = sessionsFor.length ? 'Choose an assessment.' : 'This student has no fluency assessments with word-level marking yet.';
    else doc = <SessionReport a={chosen} student={student} opts={opts} settings={settings} />;
  } else {
    const data: FluencyData = {
      student,
      formal: formalReadings(all.assessments, student.id),
      practice: all.practice.filter((p) => p.studentId === student.id),
      benchmarks: all.benchmarks,
      plans: all.plans.filter((p) => p.studentId === student.id),
    };
    doc = <StudentFluencyReport data={data} assessments={all.assessments.filter((a) => a.studentId === student.id)} opts={opts} settings={settings} />;
  }

  const opt = (k: keyof FOpts, label: string, disabled = false) => <Checkbox checked={!!opts[k] && !disabled} onChange={(on) => setOpts((o) => ({ ...o, [k]: on }))} label={label} disabled={disabled} />;
  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Fluency Reports"
          description="Printable fluency reports. Use your browser's print dialog to print or save as PDF."
          actions={
            <Button variant="primary" icon={Printer} onClick={() => window.print()} disabled={!doc}>
              Print or save as PDF
            </Button>
          }
        />
        <FluencySubnav active="reports" />
        <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
          <div className="space-y-1.5" role="radiogroup" aria-label="Report type">
            {TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                role="radio"
                aria-checked={type === t.value}
                onClick={() => set({ type: t.value })}
                className={cx('flex w-full items-start gap-3 rounded-md border px-3 py-2.5 text-left', type === t.value ? 'border-primary bg-surface-2' : 'border-line hover:bg-surface-2')}
              >
                <t.icon size={17} className="mt-0.5 shrink-0 text-muted" aria-hidden />
                <span>
                  <span className="block text-[13.5px] font-medium text-heading">{t.label}</span>
                  <span className="block text-[12px] text-muted">{t.description}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="card p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              {type !== 'class' && (
                <Field label="Student" htmlFor={ids.s}>
                  <StudentSelect id={ids.s} students={students} value={studentId} onChange={(v) => set({ student: v || undefined, assessment: undefined })} />
                </Field>
              )}
              {type === 'session' ? (
                <Field label="Assessment" htmlFor={ids.a}>
                  <Select id={ids.a} value={assessmentId} onChange={(e) => set({ assessment: e.target.value || undefined })} disabled={!sessionsFor.length}>
                    <option value="">Choose an assessment</option>
                    {sessionsFor.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.date} · {a.fluency!.details!.passageTitle} · {v(a.fluency!.wcpm)} WCPM
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="From" htmlFor={ids.f}>
                    <Input id={ids.f} type="date" value={opts.from ?? ''} onChange={(e) => setOpts((o) => ({ ...o, from: e.target.value || undefined }))} />
                  </Field>
                  <Field label="To" htmlFor={ids.t}>
                    <Input id={ids.t} type="date" value={opts.to ?? ''} onChange={(e) => setOpts((o) => ({ ...o, to: e.target.value || undefined }))} />
                  </Field>
                </div>
              )}
            </div>
            <fieldset className="mt-4 grid gap-2 sm:grid-cols-2">
              <legend className="label mb-1">Include</legend>
              {type === 'student' && opt('includeCharts', 'Charts')}
              {type !== 'class' && opt('includeErrors', 'Error breakdown')}
              {type !== 'class' && opt('includeComprehension', 'Comprehension')}
              {type !== 'class' && opt('includeNotes', 'Teacher comments')}
              {type !== 'session' && opt('includePractice', 'Practice readings (shown separately)')}
              {opt('includeTeacher', 'Teacher name', !settings.teacherName)}
              {opt('includeOrganization', 'School or organization', !settings.organization)}
            </fieldset>
            <div className="mt-4">
              <Notice tone="blue" icon={MessageSquareText}>
                In the print dialog choose <strong>Save as PDF</strong> to create a PDF. Set paper size to Letter and turn off "Headers and footers".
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
          <article className="report-page mx-auto w-[8.5in] max-w-none bg-white px-[0.6in] py-[0.6in] text-[#263238] shadow-[0_2px_16px_rgba(15,23,32,0.10)] ring-1 ring-[#E4E8E5]" aria-label="Report preview" data-testid="report">
            <div className="report-light">{doc}</div>
          </article>
        </div>
      )}
    </>
  );
}
