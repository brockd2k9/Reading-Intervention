import { useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ClipboardList, FileText, MessageSquareText, Printer, User, Users } from 'lucide-react';
import { Button, Checkbox, EmptyState, Field, Input, Notice, PageHeader, Select, Spinner, cx, useFieldId } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { SimpleBarChart } from '../../components/charts';
import { useSettings } from '../../app/context';
import { navigate, withQuery } from '../../app/router';
import { db } from '../../lib/db';
import { byName, fullName } from '../../lib/insights';
import type { AppSettings, Assessment, Student } from '../../lib/types';
import { PHONICS_SKILL_SETS } from '../../lib/importer/skillSets';
import { BAND_META, ERROR_LABEL, MODE_LABEL } from '../../lib/phonics/labels';
import { bandFor, errorPatterns, missedPatterns, overall, scoreSession, type Levels } from '../../lib/phonics/scoring';
import { suggestFocus } from '../../lib/phonics/recommend';
import { latestBySet, movement, previousBySet, summaries, type ResultSummary } from '../../lib/phonics/history';
import { Empty, ReportHeader, RSection, SmallTable, type ReportOptions } from '../reports/reportDocs';
import { usePassages } from '../fluency/data';
import { CRUMB, PhonicsSubnav, taskScoreText, useLevels } from './parts';

type QType = 'result' | 'progress' | 'class';
const TYPES: { value: QType; label: string; icon: typeof User; description: string }[] = [
  { value: 'result', label: 'Assessment report', icon: ClipboardList, description: 'One Quick Phonics Assessment: every skill set and task, error patterns and suggested focus.' },
  { value: 'progress', label: 'Phonics progress report', icon: User, description: 'Latest and previous results for each skill set, changes and history. Suited to parent conferences.' },
  { value: 'class', label: 'Class phonics summary', icon: Users, description: 'Latest result on each skill set for every active student.' },
];

interface QOpts extends ReportOptions {
  includeErrors: boolean;
  includeFocus: boolean;
  includeItems: boolean;
}

const levelText = (band: ReturnType<typeof bandFor>) => (band === 'not-assessed' || band === 'unclassified' ? '' : BAND_META[band].short);

function PhonicsFooter({ settings, anyLevels }: { settings: AppSettings; anyLevels: boolean }) {
  return (
    <footer className="mt-6 break-inside-avoid border-t border-[#E4E8E5] pt-3 text-[10.5px] leading-relaxed text-[#7B858D]">
      {settings.report.footerNote && <p className="mb-1 whitespace-pre-line text-[#526477]">{settings.report.footerNote}</p>}
      <p>
        The Quick Phonics Assessment in Reading Intervention Manager uses original items written for this application. It is an informal, teacher-administered check of phonics skills. It is not standardized or norm-referenced, it is not
        validated against any published assessment, and results on different forms use different items.{' '}
        {anyLevels
          ? 'Level labels (strong, developing, needs further instruction) use percentage levels chosen by the teacher; they are not standardized benchmarks.'
          : 'No level labels are shown because no teacher levels have been set.'}{' '}
        This report is not a diagnosis.
      </p>
    </footer>
  );
}

function SetRows({ results, levelsFor }: { results: ReturnType<typeof scoreSession>; levelsFor: (n: number) => Levels }) {
  return (
    <SmallTable
      head={['Skill set', 'Task scores', 'Combined', 'Percent', 'Level']}
      align={['left', 'left', 'right', 'right', 'left']}
      rows={PHONICS_SKILL_SETS.map((s) => {
        const r = results.find((x) => x.skillSet === s.id);
        if (!r) return [`${s.id}. ${s.name}`, 'Not assessed', '', '', ''];
        return [
          <>
            {s.id}. {s.name}
            {r.stopped && <span className="text-[#7A5A1B]"> (stopped early)</span>}
          </>,
          <>
            {taskScoreText(r)}
            {r.consonants && r.vowels && <span className="block text-[11px] text-[#7B858D]">{`Consonants ${r.consonants.score}/${r.consonants.max}, vowels ${r.vowels.score}/${r.vowels.max}`}</span>}
          </>,
          `${r.score}/${r.max}`,
          `${r.percent}%`,
          levelText(bandFor(r.percent, levelsFor(s.id))),
        ];
      })}
    />
  );
}

function ResultReport({ a, student, opts, settings }: { a: Assessment; student: Student; opts: QOpts; settings: AppSettings }) {
  const { fmt } = useSettings();
  const levels = useLevels();
  const passages = usePassages() ?? [];
  const q = a.quickPhonics!;
  const results = useMemo(() => scoreSession(q), [q]);
  const o = overall(results);
  const errors = errorPatterns(q);
  const missed = missedPatterns(q);
  const focus = suggestFocus({ results, levels: levels.levelsFor, errors, missed, studentGrade: student.grade, passages });
  return (
    <>
      <ReportHeader
        title="Quick Phonics Assessment"
        subject={fullName(student)}
        meta={[
          { label: 'Date', value: fmt(a.date) },
          { label: 'Assessment', value: q.configName ?? MODE_LABEL[q.mode] },
          { label: 'Form', value: `${q.form.name}, version ${q.form.version}` },
        ]}
        opts={{ ...opts, from: a.date, to: a.date }}
        settings={settings}
      />
      <RSection title="Summary">
        <p className="text-[12.5px]">
          {results.length} skill set{results.length === 1 ? '' : 's'} assessed · {o.score} of {o.max} points ({o.percent}%) · {o.itemsScored} items scored.
        </p>
      </RSection>
      {opts.includeCharts && (
        <RSection title="Skill sets">
          <div className="avoid-break">
            <SimpleBarChart
              data={results.map((r) => ({ name: `SS${r.skillSet}`, percent: r.percent }))}
              xKey="name"
              series={[{ key: 'percent', label: 'Percent correct', color: '#3F6386' }]}
              width={640}
              height={200}
              animate={false}
            />
          </div>
        </RSection>
      )}
      <RSection title="Results by skill set and task">
        <SetRows results={results} levelsFor={levels.levelsFor} />
        {opts.includeNotes && results.some((r) => q.setNotes[String(r.skillSet)]) && (
          <ul className="mt-2 text-[12px] text-[#526477]">
            {results
              .filter((r) => q.setNotes[String(r.skillSet)])
              .map((r) => (
                <li key={r.skillSet}>
                  Skill Set {r.skillSet}: {q.setNotes[String(r.skillSet)]}
                </li>
              ))}
          </ul>
        )}
      </RSection>
      {opts.includeErrors && (
        <RSection title="Error patterns">
          {errors.length ? (
            <SmallTable
              head={['Error category', 'Number', 'Examples (item → response)']}
              align={['left', 'right', 'left']}
              rows={errors.map((e) => [ERROR_LABEL[e.category], String(e.count), e.examples.map((x) => (x.response ? `${x.display} → ${x.response}` : x.display)).join(', ')])}
            />
          ) : (
            <Empty>No errors were recorded.</Empty>
          )}
          {missed.length > 0 && (
            <p className="mt-2 text-[12px] text-[#526477]">
              Patterns with missed items:{' '}
              {missed
                .slice(0, 16)
                .map((m) => `${m.pattern} (${m.missed} of ${m.total})`)
                .join(', ')}
              .
            </p>
          )}
        </RSection>
      )}
      {opts.includeFocus && (
        <RSection title="Suggested instructional focus">
          {focus.length ? (
            <ol className="space-y-3 text-[12.5px]">
              {focus.map((f) => (
                <li key={f.skillSet} className="avoid-break">
                  <p className="font-semibold text-[#24364B]">
                    Skill Set {f.skillSet}: {f.name}
                  </p>
                  <p className="text-[#526477]">Why: {f.reasons.join(' ')}</p>
                  <p>Possible next steps: {f.steps.join(' ')}</p>
                  {f.passages.length > 0 && <p className="text-[#526477]">Fluency library passages: {f.passages.map((p) => p.title).join(', ')}.</p>}
                </li>
              ))}
            </ol>
          ) : (
            <Empty>No focus suggestions for this result.</Empty>
          )}
          <p className="mt-2 text-[11.5px] text-[#7B858D]">Suggestions are generated from this result and are for the teacher to consider. Instructional decisions remain with the teacher.</p>
        </RSection>
      )}
      {opts.includeItems && (
        <RSection title="Item responses" breakBefore>
          {q.form.tasks
            .filter((t) => q.skillSets.includes(t.skillSet))
            .map((t) => (
              <div key={t.id} className="avoid-break mb-3">
                <p className="mb-1 text-[12px] font-semibold text-[#24364B]">
                  Skill Set {t.skillSet}, Task {t.label}: {t.title}
                </p>
                <p className="text-[11.5px] leading-6">
                  {t.items.map((it) => {
                    const r = q.responses[it.id];
                    const ok = r?.mark === 'correct' || r?.mark === 'self-corrected';
                    return (
                      <span key={it.id} className={cx('mr-2 inline-block', !ok && 'font-semibold text-[#8E2F22]')}>
                        {it.display}
                        {r?.mark === 'self-corrected' ? ' (SC)' : r?.mark === 'partial' ? ' (part)' : r?.mark === 'not-attempted' || !r?.mark ? ' (NA)' : r?.mark === 'incorrect' ? ' ✗' : ''}
                        {r?.response && !ok ? ` "${r.response}"` : ''}
                      </span>
                    );
                  })}
                </p>
              </div>
            ))}
          <p className="text-[11px] text-[#7B858D]">Bold items were not read correctly. ✗ incorrect · SC self-corrected · part = part credit · NA not attempted.</p>
        </RSection>
      )}
      {opts.includeNotes && q.notes && (
        <RSection title="Teacher notes">
          <p className="text-[12.5px] whitespace-pre-line">{q.notes}</p>
        </RSection>
      )}
      <PhonicsFooter settings={settings} anyLevels={levels.anySet} />
    </>
  );
}

function ProgressReport({ student, sums, opts, settings }: { student: Student; sums: ResultSummary[]; opts: QOpts; settings: AppSettings }) {
  const { fmt } = useSettings();
  const levels = useLevels();
  const inRange = sums.filter((s) => (!opts.from || s.date >= opts.from) && (!opts.to || s.date <= opts.to));
  const latest = latestBySet(inRange);
  const prev = previousBySet(inRange);
  const mv = movement(inRange);
  return (
    <>
      <ReportHeader
        title="Phonics progress report"
        subject={fullName(student)}
        meta={[
          { label: 'Grade', value: student.grade ? `Grade ${student.grade}` : '' },
          { label: 'Quick Phonics assessments', value: String(inRange.length) },
          { label: 'Most recent', value: inRange.length ? fmt(inRange[inRange.length - 1].date) : '' },
        ]}
        opts={opts}
        settings={settings}
      />
      {inRange.length === 0 ? (
        <Empty>No Quick Phonics assessments in this period.</Empty>
      ) : (
        <>
          {opts.includeCharts && (
            <RSection title="Latest and previous results">
              <div className="avoid-break">
                <SimpleBarChart
                  data={PHONICS_SKILL_SETS.map((s) => ({ name: `SS${s.id}`, previous: prev.get(s.id)?.r.percent ?? null, latest: latest.get(s.id)?.r.percent ?? null }))}
                  xKey="name"
                  series={[
                    { key: 'previous', label: 'Previous (%)', color: '#A9B8C6' },
                    { key: 'latest', label: 'Latest (%)', color: '#3F6386' },
                  ]}
                  width={640}
                  height={210}
                  animate={false}
                />
              </div>
            </RSection>
          )}
          <RSection title="Skill sets">
            <SmallTable
              head={['Skill set', 'Latest', 'Task scores', 'Previous', 'Change', 'Level']}
              align={['left', 'left', 'left', 'left', 'right', 'left']}
              rows={PHONICS_SKILL_SETS.map((s) => {
                const l = latest.get(s.id);
                const p = prev.get(s.id);
                const ch = l && p && l.r.percent !== null && p.r.percent !== null ? Math.round((l.r.percent - p.r.percent) * 10) / 10 : null;
                return [
                  `${s.id}. ${s.name}`,
                  l ? `${l.r.score}/${l.r.max} (${l.r.percent}%), ${fmt(l.s.date)}` : 'Not assessed',
                  l ? taskScoreText(l.r) : '',
                  p ? `${p.r.score}/${p.r.max} (${p.r.percent}%)` : '',
                  ch === null ? '' : `${ch > 0 ? '+' : ''}${ch}`,
                  l ? levelText(bandFor(l.r.percent, levels.levelsFor(s.id))) : '',
                ];
              })}
            />
            <p className="mt-1 text-[11px] text-[#7B858D]">Change is in percentage points, latest minus previous result on the same skill set.</p>
          </RSection>
          <RSection title="Strengths and next steps">
            <div className="grid grid-cols-2 gap-4 text-[12.5px]">
              <div className="avoid-break">
                <p className="font-semibold text-[#24364B]">Improvements</p>
                {mv.up.length ? (
                  <ul className="list-disc pl-5">
                    {mv.up.map((c) => (
                      <li key={c.skillSet}>
                        {c.name}: {c.before!.percent}% → {c.after!.percent}%
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[#7B858D]">None recorded yet.</p>
                )}
              </div>
              <div className="avoid-break">
                <p className="font-semibold text-[#24364B]">{levels.anySet ? 'Needs further instruction or developing' : 'Lowest latest results'}</p>
                <ul className="list-disc pl-5">
                  {[...latest.values()]
                    .filter(({ r }) => (levels.anySet ? ['needs', 'developing'].includes(bandFor(r.percent, levels.levelsFor(r.skillSet))) : r.score < r.max))
                    .sort((a, b) => (a.r.percent ?? 0) - (b.r.percent ?? 0))
                    .slice(0, levels.anySet ? 13 : 3)
                    .map(({ r }) => (
                      <li key={r.skillSet}>
                        {r.name}: {r.percent}%
                      </li>
                    ))}
                </ul>
              </div>
            </div>
          </RSection>
          <RSection title="Assessment history">
            <SmallTable
              head={['Date', 'Assessment', 'Form', 'Skill sets', 'Points']}
              align={['left', 'left', 'left', 'left', 'right']}
              rows={[...inRange].reverse().map((s) => {
                const o = overall(s.results);
                return [fmt(s.date), s.configName ?? MODE_LABEL[s.mode], s.formName, s.results.map((r) => r.skillSet).join(', '), `${o.score}/${o.max}`];
              })}
            />
          </RSection>
          {opts.includeNotes && inRange.some((s) => s.notes) && (
            <RSection title="Teacher notes">
              <ul className="space-y-1 text-[12.5px]">
                {inRange
                  .filter((s) => s.notes)
                  .map((s) => (
                    <li key={s.id}>
                      <strong>{fmt(s.date)}</strong>: <span className="whitespace-pre-line">{s.notes}</span>
                    </li>
                  ))}
              </ul>
            </RSection>
          )}
        </>
      )}
      <PhonicsFooter settings={settings} anyLevels={levels.anySet} />
    </>
  );
}

function ClassReport({ students, assessments, opts, settings }: { students: Student[]; assessments: Assessment[]; opts: QOpts; settings: AppSettings }) {
  const levels = useLevels();
  const rows = students.map((s) => {
    const sums = summaries(assessments.filter((a) => a.studentId === s.id && (!opts.from || a.date >= opts.from) && (!opts.to || a.date <= opts.to)));
    return { s, latest: latestBySet(sums), n: sums.length };
  });
  const cell = (r: (typeof rows)[number], id: number) => {
    const l = r.latest.get(id);
    if (!l) return '';
    const b = levelText(bandFor(l.r.percent, levels.levelsFor(id)));
    return `${l.r.percent}%${b ? ` ${b.charAt(0)}` : ''}`;
  };
  return (
    <>
      <ReportHeader title="Class phonics summary" subject="Latest Quick Phonics result for each skill set" meta={[{ label: 'Students', value: String(students.length) }]} opts={opts} settings={settings} />
      <RSection title="Students">
        {rows.length ? (
          <SmallTable head={['Student', 'Assessments', ...PHONICS_SKILL_SETS.map((s) => `SS${s.id}`)]} rows={rows.map((r) => [fullName(r.s), String(r.n), ...PHONICS_SKILL_SETS.map((s) => cell(r, s.id))])} />
        ) : (
          <Empty>No active students.</Empty>
        )}
        <p className="mt-2 text-[11.5px] text-[#7B858D]">
          Percent correct on the student's latest result for each skill set. {levels.anySet ? 'Letters show your levels: S strong, D developing, N needs further instruction.' : ''} Skill sets: {PHONICS_SKILL_SETS.map((s) => `${s.id} ${s.name}`).join('; ')}.
        </p>
      </RSection>
      <PhonicsFooter settings={settings} anyLevels={levels.anySet} />
    </>
  );
}

export function PhonicsReportsPage({ query }: { query: URLSearchParams }) {
  const { settings } = useSettings();
  const type = (TYPES.some((t) => t.value === query.get('type')) ? query.get('type') : 'result') as QType;
  const assessmentId = query.get('assessment') ?? '';
  const all = useLiveQuery(async () => {
    const [students, assessments] = await Promise.all([db.students.toArray(), db.assessments.where('templateId').equals('tpl-quick-phonics').toArray()]);
    return { students, assessments: assessments.filter((a) => a.quickPhonics) };
  }, []);
  const fromAssessment = all?.assessments.find((a) => a.id === assessmentId)?.studentId;
  const studentId = query.get('student') ?? fromAssessment ?? '';
  const [opts, setOpts] = useState<QOpts>({
    from: undefined,
    to: undefined,
    includeCharts: true,
    includeNotes: true,
    includeTeacher: !!settings.teacherName,
    includeOrganization: !!settings.organization,
    includeErrors: true,
    includeFocus: true,
    includeItems: false,
  });
  const ids = { s: useFieldId('qrs'), a: useFieldId('qra'), f: useFieldId('qrf'), t: useFieldId('qrt') };
  const set = (patch: Record<string, string | undefined>) => navigate(withQuery('/phonics/reports', { type, student: studentId || undefined, assessment: assessmentId || undefined, ...patch }), { replace: true });
  if (!all) return <Spinner />;

  const students = all.students.filter((s) => s.status === 'active' || s.id === studentId).sort(byName);
  const student = all.students.find((s) => s.id === studentId);
  const resultsFor = all.assessments.filter((a) => a.studentId === studentId).sort((a, b) => b.date.localeCompare(a.date));
  const chosen = resultsFor.find((a) => a.id === assessmentId);

  let doc: ReactNode = null;
  let missing = '';
  if (type === 'class') doc = <ClassReport students={all.students.filter((s) => s.status === 'active').sort(byName)} assessments={all.assessments} opts={opts} settings={settings} />;
  else if (!student) missing = 'Choose a student.';
  else if (type === 'result') {
    if (!chosen) missing = resultsFor.length ? 'Choose an assessment.' : 'This student has no Quick Phonics results yet.';
    else doc = <ResultReport a={chosen} student={student} opts={opts} settings={settings} />;
  } else {
    const sums = summaries(resultsFor);
    doc = <ProgressReport student={student} sums={sums} opts={opts} settings={settings} />;
  }

  const opt = (k: keyof QOpts, label: string, disabled = false) => <Checkbox checked={!!opts[k] && !disabled} onChange={(on) => setOpts((o) => ({ ...o, [k]: on }))} label={label} disabled={disabled} />;
  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Quick Phonics reports"
          crumbs={[CRUMB, { label: 'Reports' }]}
          description="Printable reports for planning and parent conferences. Use your browser's print dialog to print or save as PDF."
          actions={
            <Button variant="primary" icon={Printer} onClick={() => window.print()} disabled={!doc}>
              Print or save as PDF
            </Button>
          }
        />
        <PhonicsSubnav active={null} />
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
              {type === 'result' ? (
                <Field label="Assessment" htmlFor={ids.a}>
                  <Select id={ids.a} value={assessmentId} onChange={(e) => set({ assessment: e.target.value || undefined })} disabled={!resultsFor.length}>
                    <option value="">Choose an assessment</option>
                    {resultsFor.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.date} · {a.quickPhonics!.configName ?? MODE_LABEL[a.quickPhonics!.mode]} · {a.quickPhonics!.form.name}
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
              {type !== 'class' && opt('includeCharts', 'Charts')}
              {type === 'result' && opt('includeErrors', 'Error patterns')}
              {type === 'result' && opt('includeFocus', 'Suggested instructional focus')}
              {type === 'result' && opt('includeItems', 'Item-by-item responses')}
              {type !== 'class' && opt('includeNotes', 'Teacher notes')}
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
