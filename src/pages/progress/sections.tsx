// Progress monitoring building blocks. Each section receives plain data so it
// can be used both on screen (live) and in printable reports (fixed size).

import { useMemo, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../lib/db';
import type {
  Assessment,
  AssessmentTemplate,
  Benchmark,
  InterventionPlan,
  RatingScale,
  SessionLog,
  Skill,
  SkillCategory,
  SkillRecord,
  Student,
} from '../../lib/types';
import { scorePercent, isScore, goalPercent, goalDirection, round } from '../../lib/calc';
import { oldestFirst, newestFirst, latestGoalValue, latestSkillStatus } from '../../lib/insights';
import { TrendChart, ChartEmpty, CHART_COLORS } from '../../components/charts';
import { NatureTag, SKILL_COLOR, SkillStatusBadge } from '../../components/domain';
import { Badge, ProgressBar, cx } from '../../components/ui';
import { SKILL_STATUSES, SKILL_STATUS_META, GOAL_STATUS_LABELS } from '../../lib/defaults';
import { useSettings } from '../../app/context';
import { BUILT_IN_TEMPLATES } from '../../lib/defaults';

export interface StudentData {
  student: Student;
  assessments: Assessment[];
  plans: InterventionPlan[];
  sessions: SessionLog[];
  skillRecords: SkillRecord[];
  benchmarks: Benchmark[];
  templates: AssessmentTemplate[];
}

/** Load everything belonging to one student (live). */
export function useStudentData(studentId: string | undefined): StudentData | null | undefined {
  return useLiveQuery(async () => {
    if (!studentId) return null;
    const student = await db.students.get(studentId);
    if (!student) return null;
    const [assessments, plans, sessions, skillRecords, benchmarks, custom] = await Promise.all([
      db.assessments.where('studentId').equals(studentId).toArray(),
      db.plans.where('studentId').equals(studentId).toArray(),
      db.sessions.where('studentId').equals(studentId).toArray(),
      db.skillRecords.where('studentId').equals(studentId).toArray(),
      db.benchmarks.toArray(),
      db.templates.toArray(),
    ]);
    return { student, assessments, plans, sessions, skillRecords, benchmarks, templates: [...BUILT_IN_TEMPLATES, ...custom] };
  }, [studentId]);
}

export function filterRange<T extends { date: string }>(rows: T[], from?: string, to?: string): T[] {
  return rows.filter((r) => (!from || r.date >= from) && (!to || r.date <= to));
}

function benchmarkLines(benchmarks: Benchmark[], templateId: string, fieldId: string, grade: string) {
  return benchmarks
    .filter((b) => b.templateId === templateId && b.fieldId === fieldId && (!b.grade || b.grade === grade))
    .map((b) => ({ y: b.value, label: b.label || 'Benchmark' }));
}

function fmtChange(n: number | null, unit = '') {
  if (n === null) return '—';
  const v = round(n, 1);
  return `${v > 0 ? '+' : ''}${v}${unit}`;
}

export function SectionTitle({ children, nature, right }: { children: ReactNode; nature?: 'measured' | 'rated' | 'observation'; right?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <h3 className="text-[14.5px] font-semibold text-heading">{children}</h3>
      {nature && <NatureTag nature={nature} />}
      {right && <div className="ml-auto">{right}</div>}
    </div>
  );
}

// ---------- Fluency ----------

export function FluencySection({ data, from, to, print, charts = true }: { data: StudentData; from?: string; to?: string; print?: boolean; charts?: boolean }) {
  const { fmt } = useSettings();
  const rows = oldestFirst(filterRange(data.assessments, from, to).filter((a) => a.category === 'fluency' && a.fluency));
  const chartData = rows.map((a) => ({ date: a.date, wcpm: a.fluency!.wcpm, accuracy: a.fluency!.accuracy }));
  const refs = benchmarkLines(data.benchmarks, 'tpl-fluency', 'wcpm', data.student.grade);
  const first = rows[0]?.fluency;
  const last = rows[rows.length - 1]?.fluency;
  if (!rows.length) {
    return (
      <div>
        <SectionTitle nature="measured">Reading fluency</SectionTitle>
        <ChartEmpty height={110}>No fluency assessments recorded{from || to ? ' in this date range' : ''}.</ChartEmpty>
      </div>
    );
  }
  return (
    <div className="avoid-break">
      <SectionTitle nature="measured">Reading fluency</SectionTitle>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label="Baseline WCPM" value={first?.wcpm ?? '—'} sub={fmt(rows[0].date)} />
        <Metric label="Most recent WCPM" value={last?.wcpm ?? '—'} sub={fmt(rows[rows.length - 1].date)} />
        <Metric label="Change" value={rows.length > 1 && first?.wcpm != null && last?.wcpm != null ? fmtChange(last.wcpm - first.wcpm) : '—'} sub={`${rows.length} assessment${rows.length === 1 ? '' : 's'}`} />
        <Metric label="Most recent accuracy" value={last?.accuracy != null ? `${last.accuracy}%` : '—'} sub={rows.length > 1 && first?.accuracy != null && last?.accuracy != null ? `${fmtChange(last.accuracy - first.accuracy, ' pts')} since baseline` : undefined} />
      </div>
      {!charts ? null : rows.length >= 2 ? (
        <TrendChart
          data={chartData}
          series={[{ key: 'wcpm', label: 'Words correct per minute', color: CHART_COLORS[0] }]}
          refLines={refs}
          height={print ? 190 : 240}
          width={print ? 680 : undefined}
          animate={!print}
          yLabel="WCPM"
          yDomain={[0, 'auto']}
        />
      ) : (
        <ChartEmpty height={90}>At least two fluency assessments are needed to show a trend.</ChartEmpty>
      )}
      <p className="mt-2 text-[12px] text-muted">
        Words correct per minute is one indicator of reading development. It should be considered alongside accuracy, expression, comprehension and classroom observation.
        {refs.length > 0 && ' Dashed lines are benchmarks you entered in Settings.'}
      </p>
      <table className="table-base mt-3">
        <thead>
          <tr>
            <th>Date</th>
            <th>Passage</th>
            <th className="text-right">WCPM</th>
            <th className="text-right">Accuracy</th>
            <th className="text-right">Words / errors</th>
          </tr>
        </thead>
        <tbody>
          {[...rows].reverse().map((a) => (
            <tr key={a.id}>
              <td className="whitespace-nowrap">{fmt(a.date)}</td>
              <td>
                {a.fluency!.passage || '—'}
                {a.fluency!.passageLevel && <span className="text-muted"> · {a.fluency!.passageLevel}</span>}
              </td>
              <td className="text-right tabular-nums">{a.fluency!.wcpm ?? '—'}</td>
              <td className="text-right tabular-nums">{a.fluency!.accuracy != null ? `${a.fluency!.accuracy}%` : '—'}</td>
              <td className="text-right text-soft tabular-nums">
                {a.fluency!.wordsAttempted ?? '—'} / {a.fluency!.errors ?? '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Metric({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-md border border-line bg-surface-2 px-3 py-2.5">
      <p className="text-[11.5px] font-medium tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-0.5 text-lg font-semibold text-heading tabular-nums">{value}</p>
      {sub && <p className="text-[11.5px] text-muted">{sub}</p>}
    </div>
  );
}

// ---------- Score fields (phonics, general, custom) ----------

export function ScoreSection({
  data,
  categories,
  title,
  from,
  to,
  print,
  charts = true,
}: {
  data: StudentData;
  categories: string[];
  title: string;
  from?: string;
  to?: string;
  print?: boolean;
  charts?: boolean;
}) {
  const { fmt } = useSettings();
  const rows = oldestFirst(filterRange(data.assessments, from, to).filter((a) => categories.includes(a.category)));
  // Collect score fields that have at least one value.
  const fields = useMemo(() => {
    const out: { key: string; templateId: string; fieldId: string; label: string; points: { date: string; pct: number; text: string }[] }[] = [];
    for (const a of rows) {
      const t = data.templates.find((x) => x.id === a.templateId);
      if (!t) continue;
      for (const f of t.fields) {
        if (f.kind !== 'score') continue;
        const v = a.values[f.id];
        const pct = scorePercent(v);
        if (pct === null || !isScore(v)) continue;
        const key = `${t.id}:${f.id}`;
        let e = out.find((x) => x.key === key);
        if (!e) {
          e = { key, templateId: t.id, fieldId: f.id, label: t.builtIn ? f.label : `${t.name}: ${f.label}`, points: [] };
          out.push(e);
        }
        e.points.push({ date: a.date, pct, text: `${v.correct}/${v.total}` });
      }
    }
    return out;
  }, [rows, data.templates]);

  if (!fields.length) {
    return (
      <div>
        <SectionTitle nature="measured">{title}</SectionTitle>
        <ChartEmpty height={110}>No scored results recorded{from || to ? ' in this date range' : ''}.</ChartEmpty>
      </div>
    );
  }
  const chartFields = fields.filter((f) => f.points.length >= 2).slice(0, 6);
  const dates = [...new Set(chartFields.flatMap((f) => f.points.map((p) => p.date)))].sort();
  const chartData = dates.map((date) => {
    const row: Record<string, unknown> = { date };
    for (const f of chartFields) {
      const p = f.points.filter((x) => x.date === date).pop();
      row[f.key] = p ? p.pct : null;
    }
    return row;
  });
  return (
    <div className="avoid-break">
      <SectionTitle nature="measured">{title}</SectionTitle>
      <div className="overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th>Skill assessed</th>
              <th>Baseline</th>
              <th>Most recent</th>
              <th className="text-right">Change</th>
            </tr>
          </thead>
          <tbody>
            {fields.map((f) => {
              const a = f.points[0];
              const b = f.points[f.points.length - 1];
              return (
                <tr key={f.key}>
                  <td className="font-medium text-heading">{f.label}</td>
                  <td className="whitespace-nowrap tabular-nums">
                    {a.text} <span className="text-muted">({a.pct}%)</span>
                    <span className="block text-[11.5px] text-muted">{fmt(a.date)}</span>
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    {f.points.length > 1 ? (
                      <>
                        {b.text} <span className="text-muted">({b.pct}%)</span>
                        <span className="block text-[11.5px] text-muted">{fmt(b.date)}</span>
                      </>
                    ) : (
                      <span className="text-muted">Only one result</span>
                    )}
                  </td>
                  <td className="text-right tabular-nums">{f.points.length > 1 ? fmtChange(b.pct - a.pct, ' pts') : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {charts && chartFields.length > 0 && (
        <div className="mt-4">
          <p className="mb-1 text-[12px] text-muted">Percent correct over time (skills with two or more results)</p>
          <TrendChart
            data={chartData}
            series={chartFields.map((f, i) => ({ key: f.key, label: f.label, color: CHART_COLORS[i % CHART_COLORS.length] }))}
            yDomain={[0, 100]}
            unit="%"
            height={print ? 200 : 250}
            width={print ? 680 : undefined}
            animate={!print}
          />
        </div>
      )}
    </div>
  );
}

// ---------- Ratings (comprehension, prosody, general) ----------

export function RatingSection({
  data,
  categories,
  title,
  from,
  to,
  includeObservations = true,
}: {
  data: StudentData;
  categories: string[];
  title: string;
  from?: string;
  to?: string;
  includeObservations?: boolean;
}) {
  const { fmt, scale } = useSettings();
  const rows = newestFirst(filterRange(data.assessments, from, to).filter((a) => categories.includes(a.category))).slice(0, 6).reverse();
  const fields = useMemo(() => {
    const out: { key: string; label: string; scale: RatingScale; fieldId: string }[] = [];
    for (const a of rows) {
      const t = data.templates.find((x) => x.id === a.templateId);
      for (const f of t?.fields ?? []) {
        if (f.kind !== 'rating' || typeof a.values[f.id] !== 'number') continue;
        const key = `${t!.id}:${f.id}`;
        if (!out.some((o) => o.key === key)) out.push({ key, label: f.label, scale: scale(f.scaleId ?? 'general'), fieldId: f.id });
      }
    }
    return out;
  }, [rows, data.templates, scale]);

  const observations = rows.flatMap((a) => {
    const t = data.templates.find((x) => x.id === a.templateId);
    const texts: string[] = [];
    for (const f of t?.fields ?? []) {
      const v = a.values[f.id];
      if ((f.kind === 'text' || f.kind === 'longtext') && typeof v === 'string' && v.trim()) texts.push(`${f.label}: ${v.trim()}`);
    }
    if (a.notes?.trim()) texts.push(a.notes.trim());
    return texts.map((text) => ({ date: a.date, text, id: a.id }));
  });

  if (!fields.length && !observations.length) {
    return (
      <div>
        <SectionTitle nature="rated">{title}</SectionTitle>
        <ChartEmpty height={110}>No ratings recorded{from || to ? ' in this date range' : ''}.</ChartEmpty>
      </div>
    );
  }
  const rated = rows.filter((a) => fields.some((f) => typeof a.values[f.fieldId] === 'number'));
  return (
    <div className="avoid-break space-y-4">
      {fields.length > 0 && (
        <div>
          <SectionTitle nature="rated">{title}</SectionTitle>
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Area</th>
                  {rated.map((a) => (
                    <th key={a.id} className="whitespace-nowrap">
                      {fmt(a.date)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fields.map((f) => (
                  <tr key={f.key}>
                    <td className="font-medium text-heading">{f.label}</td>
                    {rated.map((a) => {
                      const v = a.values[f.fieldId];
                      const label = typeof v === 'number' ? f.scale.labels[v - 1] ?? String(v) : null;
                      return (
                        <td key={a.id} className="whitespace-nowrap">
                          {label ? (
                            <span className="inline-flex items-center gap-2">
                              <RatingDots value={v as number} max={f.scale.labels.length} />
                              <span className="text-[13px]">{label}</span>
                            </span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[12px] text-muted">Ratings reflect the educator's judgement using the scale labels set in Settings. They are not standardized scores.</p>
        </div>
      )}
      {includeObservations && observations.length > 0 && (
        <div>
          <SectionTitle nature="observation">Notes and observations</SectionTitle>
          <ul className="space-y-2">
            {observations.map((o, i) => (
              <li key={o.id + i} className="flex gap-3 text-[13.5px]">
                <span className="w-24 shrink-0 text-muted">{fmt(o.date)}</span>
                <span className="whitespace-pre-line text-ink">{o.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function RatingDots({ value, max }: { value: number; max: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-hidden>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={cx('h-2 w-2 rounded-full', i < value ? 'bg-blue' : 'bg-surface-3 ring-1 ring-line-strong ring-inset')} />
      ))}
    </span>
  );
}

// ---------- Goals ----------

export function GoalsSection({ data, print, planIds, charts = true }: { data: StudentData; print?: boolean; planIds?: string[]; charts?: boolean }) {
  const { fmt } = useSettings();
  const plans = data.plans
    .filter((p) => (planIds ? planIds.includes(p.id) : p.status !== 'discontinued'))
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  const goals = plans.flatMap((p) => p.goals.map((g) => ({ plan: p, goal: g })));
  if (!goals.length) {
    return (
      <div>
        <SectionTitle nature="measured">Goal progress</SectionTitle>
        <ChartEmpty height={100}>No intervention goals recorded yet.</ChartEmpty>
      </div>
    );
  }
  return (
    <div>
      <SectionTitle nature="measured">Goal progress</SectionTitle>
      <div className="space-y-4">
        {goals.map(({ plan, goal }) => {
          const latest = latestGoalValue(goal);
          const pct = goalPercent(goal.baseline, goal.target, latest);
          const dir = goalDirection(goal.baseline, goal.target, latest);
          const pts = [...goal.progress].filter((p) => typeof p.value === 'number').sort((a, b) => a.date.localeCompare(b.date));
          const chartData = [
            ...(goal.baseline !== null ? [{ date: plan.startDate, value: goal.baseline }] : []),
            ...pts.map((p) => ({ date: p.date, value: p.value })),
          ];
          return (
            <div key={goal.id} className="avoid-break rounded-md border border-line p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-heading">{goal.description}</p>
                  <p className="text-[12.5px] text-muted">
                    {plan.title}
                    {goal.measure ? ` · ${goal.measure}` : ''}
                    {goal.targetDate ? ` · Target date ${fmt(goal.targetDate)}` : ''}
                  </p>
                </div>
                <Badge tone={goal.status === 'met' ? 'sage' : goal.status === 'not-met' ? 'red' : goal.status === 'revised' ? 'amber' : 'blue'}>{GOAL_STATUS_LABELS[goal.status]}</Badge>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-3 text-[13px]">
                <div>
                  <p className="text-muted">Baseline</p>
                  <p className="font-semibold text-heading tabular-nums">{goal.baseline ?? '—'}</p>
                </div>
                <div>
                  <p className="text-muted">Most recent</p>
                  <p className="font-semibold text-heading tabular-nums">{latest ?? '—'}</p>
                </div>
                <div>
                  <p className="text-muted">Target</p>
                  <p className="font-semibold text-heading tabular-nums">{goal.target ?? '—'}</p>
                </div>
              </div>
              {pct !== null && (
                <div className="mt-3">
                  <ProgressBar value={pct} label={`Progress toward target: ${pct}%`} />
                  <p className="mt-1 text-[12px] text-muted">
                    {pct}% of the distance from baseline to target, based on recorded values.
                    {dir === 'away' && ' The most recent value is further from the target than the baseline.'}
                  </p>
                </div>
              )}
              {latest === null && <p className="mt-2 text-[12.5px] text-muted">No progress values recorded yet.</p>}
              {charts && chartData.length >= 2 && (
                <div className="mt-3">
                  <TrendChart
                    data={chartData}
                    series={[{ key: 'value', label: goal.measure || 'Recorded value', color: CHART_COLORS[1] }]}
                    refLines={goal.target !== null ? [{ y: goal.target, label: `Target ${goal.target}`, color: '#3F6386' }] : []}
                    height={print ? 150 : 180}
                    width={print ? 640 : undefined}
                    animate={!print}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Skill development ----------

/** Status for every skill as of a given date (latest record on or before that date). */
export function statusAsOf(records: SkillRecord[], date: string | undefined): Map<string, SkillRecord> {
  return latestSkillStatus(date ? records.filter((r) => r.date <= date) : records);
}

export function SkillsSection({
  data,
  categories,
  skills,
  from,
  to,
  detailed,
}: {
  data: StudentData;
  categories: SkillCategory[];
  skills: Skill[];
  from?: string;
  to?: string;
  detailed?: boolean;
}) {
  const { fmt } = useSettings();
  const now = statusAsOf(data.skillRecords, to);
  const then = from ? statusAsOf(data.skillRecords, from) : new Map<string, SkillRecord>();
  const sid = data.student.id;
  const tracked = skills.filter((s) => now.has(`${sid}|${s.id}`));
  if (!tracked.length) {
    return (
      <div>
        <SectionTitle>Skill development</SectionTitle>
        <ChartEmpty height={100}>No skill statuses have been recorded for this student yet.</ChartEmpty>
      </div>
    );
  }
  const masteredNow = tracked.filter((s) => now.get(`${sid}|${s.id}`)?.status === 'mastered').length;
  const masteredThen = from ? tracked.filter((s) => then.get(`${sid}|${s.id}`)?.status === 'mastered').length : null;
  const cats = categories.filter((c) => tracked.some((s) => s.categoryId === c.id));
  return (
    <div className="avoid-break">
      <SectionTitle right={<span className="text-[12px] text-muted">Status set by educator</span>}>Skill development</SectionTitle>
      <p className="mb-3 text-[13px] text-soft">
        {masteredNow} of {tracked.length} tracked skills marked mastered
        {masteredThen !== null && ` (${masteredThen} at the start of the period)`}.
      </p>
      <div className="space-y-2.5">
        {cats.map((c) => {
          const list = tracked.filter((s) => s.categoryId === c.id);
          const counts = SKILL_STATUSES.map((st) => ({ st, n: list.filter((s) => now.get(`${sid}|${s.id}`)?.status === st).length }));
          return (
            <div key={c.id} className="avoid-break">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-medium text-heading">{c.name}</span>
                <span className="text-muted tabular-nums">
                  {counts.find((x) => x.st === 'mastered')!.n}/{list.length} mastered
                </span>
              </div>
              <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-surface-3">
                {counts.map(({ st, n }) => (n ? <span key={st} style={{ width: `${(n / list.length) * 100}%`, background: SKILL_COLOR[st] }} title={`${SKILL_STATUS_META[st].label}: ${n}`} /> : null))}
              </div>
              {detailed && (
                <ul className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                  {list.map((s) => {
                    const r = now.get(`${sid}|${s.id}`)!;
                    const prev = then.get(`${sid}|${s.id}`);
                    return (
                      <li key={s.id} className="flex items-center justify-between gap-2 text-[13px]">
                        <span className="truncate">{s.name}</span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          {prev && prev.status !== r.status && <span className="text-[11px] text-muted">from {SKILL_STATUS_META[prev.status].label} ·</span>}
                          <SkillStatusBadge status={r.status} />
                          <span className="w-20 text-right text-[11px] text-muted">{fmt(r.date)}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        {SKILL_STATUSES.map((st) => (
          <span key={st} className="inline-flex items-center gap-1.5 text-[11.5px] text-muted">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: SKILL_COLOR[st] }} />
            {SKILL_STATUS_META[st].label}
          </span>
        ))}
      </div>
    </div>
  );
}
