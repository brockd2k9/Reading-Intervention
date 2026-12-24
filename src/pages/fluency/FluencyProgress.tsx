import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Gauge, LineChart, Printer, Repeat2, Target, Timer } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, Input, Notice, PageHeader, Select, Spinner, StatCard, useFieldId } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { SimpleBarChart, TrendChart, ChartEmpty, type RefLine } from '../../components/charts';
import { useSettings } from '../../app/context';
import { useStudents } from '../../app/data';
import { navigate, withQuery } from '../../app/router';
import { db } from '../../lib/db';
import { fullName } from '../../lib/insights';
import type { Benchmark, InterventionPlan, Student } from '../../lib/types';
import { DIFFICULTY_LABEL, GRADE_LABEL } from '../../lib/fluency/labels';
import { comparability, filterFormal, filterPractice, formalReadings, latestChange, practiceByPassage, type FormalReading, type HistoryFilter } from '../../lib/fluency/history';
import { fmtSeconds } from '../../lib/fluency/scoring';
import { PASSAGE_GRADES, type PassageGrade, type PracticeAttempt } from '../../lib/fluency/types';
import { FluencySubnav } from './parts';

export interface FluencyData {
  student: Student;
  formal: FormalReading[];
  practice: PracticeAttempt[];
  benchmarks: Benchmark[];
  plans: InterventionPlan[];
}

export function useFluencyData(studentId: string | undefined): FluencyData | null | undefined {
  return useLiveQuery(async () => {
    if (!studentId) return null;
    const student = await db.students.get(studentId);
    if (!student) return null;
    const [assessments, practice, benchmarks, plans] = await Promise.all([
      db.assessments.where('studentId').equals(studentId).toArray(),
      db.fluencyPractice.where('studentId').equals(studentId).toArray(),
      db.benchmarks.toArray(),
      db.plans.where('studentId').equals(studentId).toArray(),
    ]);
    return { student, formal: formalReadings(assessments, studentId), practice, benchmarks, plans };
  }, [studentId]);
}

/** WCPM reference lines: benchmarks entered in Settings and WCPM targets in intervention plan goals. */
export function wcpmGoalLines(d: FluencyData): RefLine[] {
  const bench = d.benchmarks
    .filter((b) => b.templateId === 'tpl-fluency' && b.fieldId === 'wcpm' && (!b.grade || b.grade === d.student.grade))
    .map((b) => ({ y: b.value, label: b.label || 'Benchmark' }));
  const goals = d.plans
    .filter((p) => p.status === 'active' || p.status === 'planned')
    .flatMap((p) => p.goals)
    .filter((g) => g.target !== null && /wcpm|words correct/i.test(`${g.measure ?? ''} ${g.description}`))
    .map((g) => ({ y: g.target!, label: `Goal ${g.target}`, color: '#3F6386' }));
  return [...bench, ...goals];
}

export type Show = 'both' | 'formal' | 'practice';
export interface ProgressFilter extends HistoryFilter {
  show: Show;
}

const dot = (n: number | null | undefined, suffix = '') => (n === null || n === undefined ? '–' : `${n}${suffix}`);
const signed = (n: number | null, suffix = '') => (n === null ? '–' : `${n > 0 ? '+' : ''}${n}${suffix}`);

export function FluencySummary({ data, filter }: { data: FluencyData; filter: ProgressFilter }) {
  const { fmt } = useSettings();
  const formal = filterFormal(data.formal, filter);
  const ch = latestChange(formal);
  if (!ch.latest) return <p className="text-sm text-muted">No formal fluency assessments{filter.from || filter.to || filter.passageId || filter.purpose || filter.grade ? ' match these filters' : ' yet'}.</p>;
  return (
    <div className="space-y-3" data-testid="fluency-summary">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Latest WCPM" value={dot(ch.latest.wcpm)} icon={Gauge} tone="blue" hint={`${fmt(ch.latest.date)} · ${ch.latest.passageTitle || 'passage not recorded'}`} />
        <StatCard label="Previous WCPM" value={dot(ch.previous?.wcpm)} icon={Timer} hint={ch.previous ? `${fmt(ch.previous.date)} · ${ch.previous.passageTitle || 'passage not recorded'}` : 'No earlier reading'} />
        <StatCard label="Change in WCPM" value={signed(ch.wcpmChange)} icon={LineChart} tone={ch.comparability?.kind === 'different' || ch.comparability?.kind === 'unknown' ? 'amber' : 'sage'} hint={ch.previous ? 'Latest minus previous' : undefined} />
        <StatCard label="Latest accuracy" value={dot(ch.latest.accuracy, '%')} icon={Target} tone="sage" hint={ch.accuracyChange !== null ? `${signed(ch.accuracyChange, ' points')} from the previous reading` : undefined} />
      </div>
      {ch.comparability && (
        <Notice tone={ch.comparability.kind === 'same-passage' || ch.comparability.kind === 'similar' ? 'blue' : 'amber'} title="Comparing the latest two readings">
          {ch.comparability.note}
        </Notice>
      )}
    </div>
  );
}

export function FormalCharts({ data, filter, width, animate = true }: { data: FluencyData; filter: ProgressFilter; width?: number; animate?: boolean }) {
  const formal = filterFormal(data.formal, filter);
  const refs = wcpmGoalLines(data);
  const rows = formal.map((r) => ({ date: r.date, wcpm: r.wcpm, accuracy: r.accuracy }));
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div>
        <h3 className="mb-2 text-[14px] font-semibold text-heading">Words correct per minute (formal assessments)</h3>
        {rows.some((r) => r.wcpm !== null) ? <TrendChart data={rows} series={[{ key: 'wcpm', label: 'WCPM' }]} refLines={refs} width={width} animate={animate} /> : <ChartEmpty>No WCPM results.</ChartEmpty>}
        {refs.length > 0 && <p className="mt-1 text-[12px] text-muted">Dashed lines: benchmarks entered in Settings and WCPM goals from intervention plans.</p>}
      </div>
      <div>
        <h3 className="mb-2 text-[14px] font-semibold text-heading">Accuracy (formal assessments)</h3>
        {rows.some((r) => r.accuracy !== null) ? <TrendChart data={rows} series={[{ key: 'accuracy', label: 'Accuracy', color: '#78947E' }]} yDomain={[0, 100]} unit="%" width={width} animate={animate} /> : <ChartEmpty>No accuracy results.</ChartEmpty>}
      </div>
    </div>
  );
}

export function PracticeChart({ practice, width, animate = true }: { practice: PracticeAttempt[]; width?: number; animate?: boolean }) {
  const groups = practiceByPassage(practice);
  if (!groups.length) return <ChartEmpty height={160}>No practice readings.</ChartEmpty>;
  const rows = groups.map((g) => ({ passage: g.passageTitle.length > 28 ? `${g.passageTitle.slice(0, 26)}…` : g.passageTitle, first: g.first.score.wcpm ?? 0, latest: g.last.score.wcpm ?? 0 }));
  return (
    <SimpleBarChart
      data={rows}
      xKey="passage"
      height={Math.max(180, rows.length * 44)}
      layout="vertical"
      yWidth={170}
      width={width}
      animate={animate}
      series={[
        { key: 'first', label: 'First reading WCPM', color: '#B7C6D4' },
        { key: 'latest', label: 'Latest reading WCPM', color: '#3F6386' },
      ]}
    />
  );
}

function FormalTable({ list }: { list: FormalReading[] }) {
  const { fmt } = useSettings();
  return (
    <div className="overflow-x-auto">
      <table className="table-base text-[13px]" data-testid="formal-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Type</th>
            <th>Passage</th>
            <th className="text-right">WCPM</th>
            <th className="text-right">Accuracy</th>
            <th className="text-right">Errors</th>
            <th className="text-right">SC</th>
            <th className="text-right">Time</th>
            <th>Comprehension</th>
            <th>Comments</th>
          </tr>
        </thead>
        <tbody>
          {[...list].reverse().map((r) => (
            <tr key={r.id}>
              <td className="whitespace-nowrap">
                <a className="font-medium text-heading hover:underline" href={r.detailed ? `#/fluency/results/${r.id}` : `#/assessments/${r.id}`}>
                  {fmt(r.date)}
                </a>
              </td>
              <td>{r.purpose}</td>
              <td>
                {r.passageTitle || '—'}
                {r.passageGrade && (
                  <span className="block text-[11.5px] text-muted">
                    {GRADE_LABEL[r.passageGrade]}
                    {r.passageDifficulty ? ` · ${DIFFICULTY_LABEL[r.passageDifficulty]}` : ''}
                  </span>
                )}
                {!r.detailed && <span className="block text-[11.5px] text-muted">Entered on the assessment form</span>}
              </td>
              <td className="text-right tabular-nums">{dot(r.wcpm)}</td>
              <td className="text-right tabular-nums">{dot(r.accuracy, '%')}</td>
              <td className="text-right tabular-nums">{dot(r.errors)}</td>
              <td className="text-right tabular-nums">{dot(r.selfCorrections)}</td>
              <td className="text-right tabular-nums">{r.seconds ? fmtSeconds(r.seconds) : '–'}</td>
              <td>{r.comprehension ? `${r.comprehension.correct} of ${r.comprehension.scored} scored` : '–'}</td>
              <td className="max-w-[260px] text-muted">{r.notes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Compare({ list }: { list: FormalReading[] }) {
  const { fmt } = useSettings();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const ids = { a: useFieldId('ca'), b: useFieldId('cb') };
  const ra = list.find((r) => r.id === a);
  const rb = list.find((r) => r.id === b);
  const c = ra && rb && ra.id !== rb.id ? comparability(ra, rb) : null;
  const opt = (r: FormalReading) => (
    <option key={r.id} value={r.id}>
      {fmt(r.date)} · {r.passageTitle || 'passage not recorded'} · {dot(r.wcpm)} WCPM
    </option>
  );
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First reading" htmlFor={ids.a}>
          <Select id={ids.a} value={a} onChange={(e) => setA(e.target.value)}>
            <option value="">Choose</option>
            {list.map(opt)}
          </Select>
        </Field>
        <Field label="Second reading" htmlFor={ids.b}>
          <Select id={ids.b} value={b} onChange={(e) => setB(e.target.value)}>
            <option value="">Choose</option>
            {list.map(opt)}
          </Select>
        </Field>
      </div>
      {ra && rb && c && (
        <div data-testid="comparison">
          <table className="table-base text-[13px]">
            <thead>
              <tr>
                <th />
                <th>{fmt(ra.date)}</th>
                <th>{fmt(rb.date)}</th>
                <th>Difference</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Passage</td>
                <td>{ra.passageTitle}</td>
                <td>{rb.passageTitle}</td>
                <td />
              </tr>
              <tr>
                <td>WCPM</td>
                <td>{dot(ra.wcpm)}</td>
                <td>{dot(rb.wcpm)}</td>
                <td>{ra.wcpm !== null && rb.wcpm !== null ? signed(Math.round((rb.wcpm - ra.wcpm) * 10) / 10) : '–'}</td>
              </tr>
              <tr>
                <td>Accuracy</td>
                <td>{dot(ra.accuracy, '%')}</td>
                <td>{dot(rb.accuracy, '%')}</td>
                <td>{ra.accuracy !== null && rb.accuracy !== null ? signed(Math.round((rb.accuracy - ra.accuracy) * 10) / 10, ' points') : '–'}</td>
              </tr>
            </tbody>
          </table>
          <div className="mt-3">
            <Notice tone={c.kind === 'same-passage' || c.kind === 'similar' ? 'blue' : 'amber'}>{c.note}</Notice>
          </div>
        </div>
      )}
    </div>
  );
}

/** The fluency view for one student: used on the Student Fluency Progress page and the student profile. */
export function StudentFluency({ data, filter, compact }: { data: FluencyData; filter: ProgressFilter; compact?: boolean }) {
  const formal = filterFormal(data.formal, filter);
  const practice = filterPractice(data.practice, filter);
  const showFormal = filter.show !== 'practice';
  const showPractice = filter.show !== 'formal';
  return (
    <div className="space-y-5">
      {showFormal && (
        <>
          <Card title="Formal fluency assessments" description="Progress monitoring, benchmark and diagnostic readings. Practice readings are not included here.">
            <FluencySummary data={data} filter={filter} />
          </Card>
          <Card>
            <FormalCharts data={data} filter={filter} />
          </Card>
          {formal.length > 0 && (
            <Card title={`Assessment history (${formal.length})`} bodyClassName="p-0">
              <FormalTable list={formal} />
            </Card>
          )}
          {!compact && formal.length > 1 && (
            <Card title="Compare two readings" description="Shows how comparable the passages are. A higher WCPM on a different or easier passage does not by itself show improvement.">
              <Compare list={formal} />
            </Card>
          )}
        </>
      )}
      {showPractice && (
        <Card
          title="Repeated reading practice"
          description="Practice readings, kept separate from formal results. Gains on a practised passage are expected with familiarity."
          actions={
            <Button size="sm" icon={Repeat2} onClick={() => navigate(withQuery('/fluency/practice', { student: data.student.id }))}>
              Practice sessions
            </Button>
          }
        >
          {practice.length ? (
            <>
              <PracticeChart practice={practice} />
              <p className="mt-2 text-[13px] text-soft">
                {practice.length} practice reading{practice.length === 1 ? '' : 's'} on {practiceByPassage(practice).length} passage{practiceByPassage(practice).length === 1 ? '' : 's'}.
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">No practice readings{filter.from || filter.to || filter.passageId ? ' match these filters' : ' yet'}.</p>
          )}
        </Card>
      )}
    </div>
  );
}

export function FluencyFilters({ data, filter, onChange }: { data: FluencyData; filter: ProgressFilter; onChange: (f: ProgressFilter) => void }) {
  const ids = { f: useFieldId('ff'), t: useFieldId('ft'), p: useFieldId('fp'), s: useFieldId('fs'), g: useFieldId('fg'), w: useFieldId('fw') };
  const purposes = [...new Set(data.formal.map((r) => r.purpose).filter(Boolean))].sort();
  const passages = new Map<string, string>();
  for (const r of data.formal) if (r.passageId) passages.set(r.passageId, r.passageTitle);
  for (const r of data.practice) passages.set(r.passageId, r.passageTitle);
  return (
    <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6 no-print" data-testid="fluency-filters">
      <Field label="From" htmlFor={ids.f}>
        <Input id={ids.f} type="date" value={filter.from ?? ''} onChange={(e) => onChange({ ...filter, from: e.target.value || undefined })} />
      </Field>
      <Field label="To" htmlFor={ids.t}>
        <Input id={ids.t} type="date" value={filter.to ?? ''} onChange={(e) => onChange({ ...filter, to: e.target.value || undefined })} />
      </Field>
      <Field label="Show" htmlFor={ids.w}>
        <Select id={ids.w} value={filter.show} onChange={(e) => onChange({ ...filter, show: e.target.value as Show })}>
          <option value="both">Formal and practice</option>
          <option value="formal">Formal assessments only</option>
          <option value="practice">Practice only</option>
        </Select>
      </Field>
      <Field label="Assessment type" htmlFor={ids.s}>
        <Select id={ids.s} value={filter.purpose ?? ''} onChange={(e) => onChange({ ...filter, purpose: e.target.value || undefined })}>
          <option value="">All types</option>
          {purposes.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </Select>
      </Field>
      <Field label="Passage" htmlFor={ids.p}>
        <Select id={ids.p} value={filter.passageId ?? ''} onChange={(e) => onChange({ ...filter, passageId: e.target.value || undefined })}>
          <option value="">All passages</option>
          {[...passages].sort((a, b) => a[1].localeCompare(b[1])).map(([id, t]) => (
            <option key={id} value={id}>
              {t}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Passage grade" htmlFor={ids.g}>
        <Select id={ids.g} value={filter.grade ?? ''} onChange={(e) => onChange({ ...filter, grade: (e.target.value || undefined) as PassageGrade | undefined })}>
          <option value="">All grades</option>
          {PASSAGE_GRADES.map((g) => (
            <option key={g} value={g}>
              {GRADE_LABEL[g]}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

export const EMPTY_PROGRESS_FILTER: ProgressFilter = { show: 'both' };

export function FluencyProgressPage({ query }: { query: URLSearchParams }) {
  const students = useStudents(true);
  const studentId = query.get('student') ?? '';
  const data = useFluencyData(studentId || undefined);
  const [filter, setFilter] = useState<ProgressFilter>(EMPTY_PROGRESS_FILTER);
  const ids = { s: useFieldId('fps') };
  const list = useMemo(() => (students ?? []).filter((s) => s.status === 'active' || s.id === studentId), [students, studentId]);
  if (!students) return <Spinner />;
  return (
    <>
      <PageHeader
        title="Student Fluency Progress"
        description="Formal fluency results over time, with practice shown separately. Comparisons note when passages differ in difficulty."
        actions={
          studentId ? (
            <Button icon={Printer} onClick={() => navigate(withQuery('/fluency/reports', { student: studentId, from: filter.from, to: filter.to }))}>
              Print a fluency report
            </Button>
          ) : undefined
        }
      />
      <FluencySubnav active="progress" />
      <div className="mb-4 max-w-sm">
        <Field label="Student" htmlFor={ids.s}>
          <StudentSelect id={ids.s} students={list} value={studentId} onChange={(v) => navigate(withQuery('/fluency/progress', { student: v || undefined }), { replace: true })} />
        </Field>
      </div>
      {!studentId ? (
        <div className="card">
          <EmptyState icon={LineChart} title="Choose a student">
            See their fluency assessments, practice and progress toward goals.
          </EmptyState>
        </div>
      ) : data === undefined ? (
        <Spinner />
      ) : data === null ? (
        <div className="card">
          <EmptyState icon={LineChart} title="Student not found" />
        </div>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <h2 className="text-[18px] font-semibold text-heading">{fullName(data.student)}</h2>
            {data.student.grade && <Badge>Grade {data.student.grade}</Badge>}
            <div className="ml-auto flex gap-2">
              <Button size="sm" variant="primary" icon={Timer} onClick={() => navigate(withQuery('/fluency/assess', { student: data.student.id }))}>
                New fluency assessment
              </Button>
            </div>
          </div>
          <div className="mb-5">
            <FluencyFilters data={data} filter={filter} onChange={setFilter} />
          </div>
          <StudentFluency data={data} filter={filter} />
        </>
      )}
    </>
  );
}

/** The Fluency tab in the student profile. */
export function StudentFluencyTab({ studentId }: { studentId: string }) {
  const data = useFluencyData(studentId);
  const [filter, setFilter] = useState<ProgressFilter>(EMPTY_PROGRESS_FILTER);
  if (data === undefined) return <Spinner />;
  if (data === null) return null;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-end gap-2">
        <Button icon={Timer} variant="primary" onClick={() => navigate(withQuery('/fluency/assess', { student: studentId }))}>
          New fluency assessment
        </Button>
        <Button icon={Repeat2} onClick={() => navigate(withQuery('/fluency/practice', { student: studentId }))}>
          Practice sessions
        </Button>
        <Button icon={Printer} onClick={() => navigate(withQuery('/fluency/reports', { student: studentId }))}>
          Fluency report
        </Button>
      </div>
      <FluencyFilters data={data} filter={filter} onChange={setFilter} />
      <StudentFluency data={data} filter={filter} compact />
    </div>
  );
}
