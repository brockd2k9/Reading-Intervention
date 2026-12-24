import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ClipboardList, Play, Printer } from 'lucide-react';
import { Badge, Button, EmptyState, Field, Input, Notice, PageHeader, Select, Spinner } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { SimpleBarChart, TrendChart } from '../../components/charts';
import { navigate, withQuery } from '../../app/router';
import { useSettings } from '../../app/context';
import { useStudentMap, useStudents } from '../../app/data';
import { db } from '../../lib/db';
import { fullName } from '../../lib/insights';
import { PHONICS_SKILL_SETS } from '../../lib/importer/skillSets';
import { MODE_LABEL } from '../../lib/phonics/labels';
import { bandFor, overall } from '../../lib/phonics/scoring';
import { compareResults, latestBySet, movement, previousBySet, setHistory, summaries, type ResultSummary } from '../../lib/phonics/history';
import { BandBadge, CRUMB, PercentBar, PhonicsSubnav, taskScoreText, useLevels, useStudentResults } from './parts';
import { Drafts } from './NewAssessment';

export function PhonicsProgressPage({ query }: { query: URLSearchParams }) {
  const students = useStudents() ?? [];
  const [studentId, setStudentId] = useState(query.get('student') ?? '');
  return (
    <>
      <PageHeader title="Student Phonics Progress" crumbs={[CRUMB, { label: 'Student Phonics Progress' }]} description="Quick Phonics results over time, skill set by skill set." />
      <PhonicsSubnav active="progress" />
      <div className="mb-4 max-w-sm">
        <Field label="Student" htmlFor="qpp-student">
          <StudentSelect id="qpp-student" students={students} value={studentId} onChange={(v) => (setStudentId(v), navigate(withQuery('/phonics/progress', { student: v }), { replace: true }))} />
        </Field>
      </div>
      {studentId ? (
        <StudentPhonicsDashboard key={studentId} studentId={studentId} compareId={query.get('compare') ?? undefined} />
      ) : (
        <EmptyState icon={ClipboardList} title="Choose a student">
          Their Quick Phonics results, charts and history appear here.
        </EmptyState>
      )}
    </>
  );
}

/** Phonics Assessment tab on the student profile. */
export function StudentPhonicsTab({ studentId }: { studentId: string }) {
  return <StudentPhonicsDashboard studentId={studentId} inProfile />;
}

function StudentPhonicsDashboard({ studentId, compareId, inProfile }: { studentId: string; compareId?: string; inProfile?: boolean }) {
  const { fmt } = useSettings();
  const levels = useLevels();
  const { sums, loading } = useStudentResults(studentId);
  const imported = useLiveQuery(async () => (await db.assessments.where('studentId').equals(studentId).toArray()).filter((a) => a.imported?.sections.some((s) => s.skillSet)), [studentId]) ?? [];
  const [setId, setSetId] = useState(3);
  if (loading) return <Spinner />;

  const actions = (
    <div className="flex flex-wrap gap-2">
      <Button variant="primary" icon={Play} onClick={() => navigate(withQuery('/phonics', { student: studentId }))} data-testid="qpa-start-from-profile">
        Start Quick Phonics Assessment
      </Button>
      {sums.length > 0 && (
        <Button icon={Printer} onClick={() => navigate(withQuery('/phonics/reports', { type: 'progress', student: studentId }))}>
          Print progress report
        </Button>
      )}
    </div>
  );
  if (!sums.length)
    return (
      <div className="space-y-4" data-testid="qpa-dashboard">
        {inProfile && actions}
        <EmptyState icon={ClipboardList} title="No Quick Phonics results yet" action={inProfile ? undefined : actions}>
          Finished assessments appear here. Unfinished ones are listed below.
        </EmptyState>
        <Drafts studentId={studentId} compact />
      </div>
    );

  const latest = latestBySet(sums);
  const prev = previousBySet(sums);
  const mv = movement(sums);
  const last = sums[sums.length - 1];
  const before = sums.length > 1 ? sums[sums.length - 2] : null;
  const needs = [...latest.values()].filter(({ r }) => {
    const b = bandFor(r.percent, levels.levelsFor(r.skillSet));
    return b === 'needs' || b === 'developing';
  });
  const chart = PHONICS_SKILL_SETS.map((s) => ({ name: String(s.id), latest: latest.get(s.id)?.r.percent ?? null, previous: prev.get(s.id)?.r.percent ?? null }));

  return (
    <div className="space-y-5" data-testid="qpa-dashboard">
      {actions}
      <div className="grid gap-3 md:grid-cols-2">
        <Summary title="Most recent assessment" s={last} fmt={fmt} />
        {before ? <Summary title="Previous assessment" s={before} fmt={fmt} /> : <div className="card p-4 text-[13px] text-muted">No previous assessment yet.</div>}
      </div>

      <section className="card p-4" aria-label="Performance across the 13 skill sets">
        <h2 className="mb-1 text-[15px] font-semibold text-heading">Performance across the 13 skill sets</h2>
        <p className="mb-2 text-[12.5px] text-muted">Percent correct on the latest result for each skill set, beside the result before it. Different forms use different items.</p>
        <SimpleBarChart
          data={chart}
          xKey="name"
          xFormatter={(v) => `SS${v}`}
          series={[
            { key: 'previous', label: 'Previous (%)', color: '#A9B8C6' },
            { key: 'latest', label: 'Latest (%)', color: '#3F6386' },
          ]}
          height={240}
        />
      </section>

      <section className="card overflow-x-auto" aria-label="Skill by skill">
        <table className="w-full text-[13px]" data-testid="qpa-skill-table">
          <thead>
            <tr className="border-b border-line text-left text-[12px] text-muted">
              <th className="px-3 py-2 font-medium">Skill set</th>
              <th className="px-3 py-2 font-medium">Latest</th>
              <th className="px-3 py-2 font-medium">Task scores</th>
              <th className="px-3 py-2 font-medium">Previous</th>
              <th className="px-3 py-2 font-medium">Change</th>
              <th className="w-[160px] px-3 py-2 font-medium">Percent</th>
              <th className="px-3 py-2 font-medium">Level</th>
            </tr>
          </thead>
          <tbody>
            {PHONICS_SKILL_SETS.map((s) => {
              const l = latest.get(s.id);
              const p = prev.get(s.id);
              const band = l ? bandFor(l.r.percent, levels.levelsFor(s.id)) : 'not-assessed';
              const change = l && p && l.r.percent !== null && p.r.percent !== null ? Math.round((l.r.percent - p.r.percent) * 10) / 10 : null;
              return (
                <tr key={s.id} className="border-b border-line">
                  <td className="px-3 py-2">
                    <button type="button" className="text-left font-medium text-heading hover:underline" onClick={() => setSetId(s.id)}>
                      {s.id}. {s.name}
                    </button>
                  </td>
                  <td className="px-3 py-2 tabular-nums">{l ? `${l.r.score}/${l.r.max} · ${fmt(l.s.date)}` : '—'}</td>
                  <td className="px-3 py-2 text-soft tabular-nums">
                    {l ? taskScoreText(l.r) : ''}
                    {l?.r.consonants && l.r.vowels ? ` · C ${l.r.consonants.score}/${l.r.consonants.max}, V ${l.r.vowels.score}/${l.r.vowels.max}` : ''}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-soft">{p ? `${p.r.score}/${p.r.max}` : '—'}</td>
                  <td className="px-3 py-2 tabular-nums">{change === null ? '—' : `${change > 0 ? '+' : ''}${change} pts`}</td>
                  <td className="px-3 py-2">{l ? <PercentBar percent={l.r.percent} band={band} label={`${s.name}: ${l.r.percent}%`} /> : <span className="text-muted">Not assessed</span>}</td>
                  <td className="px-3 py-2">
                    <BandBadge band={band} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="card p-4" aria-label="Areas of improvement" data-testid="qpa-improved">
          <h2 className="mb-2 text-[15px] font-semibold text-heading">Areas of improvement</h2>
          {mv.up.length ? (
            <ul className="text-[13px]">
              {mv.up.map((c) => (
                <li key={c.skillSet}>
                  {c.skillSet}. {c.name}: {c.before!.percent}% → {c.after!.percent}% (+{c.change} points)
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-muted">No skill set has a higher result than the one before it yet.</p>
          )}
        </section>
        <section className="card p-4" aria-label="Areas needing additional instruction" data-testid="qpa-needs">
          <h2 className="mb-2 text-[15px] font-semibold text-heading">Areas needing additional instruction</h2>
          {!levels.anySet ? (
            <p className="text-[13px] text-muted">
              Set your own levels in <a className="underline" href="#/settings?tab=phonics">Settings &gt; Quick Phonics</a> to list skill sets here. Lowest latest results:{' '}
              {[...latest.values()]
                .filter((x) => x.r.score < x.r.max)
                .sort((a, b) => (a.r.percent ?? 0) - (b.r.percent ?? 0))
                .slice(0, 3)
                .map((x) => `${x.r.skillSet}. ${x.r.name} (${x.r.percent}%)`)
                .join(', ') || 'none'}
              .
            </p>
          ) : needs.length ? (
            <ul className="text-[13px]">
              {needs.map(({ r }) => (
                <li key={r.skillSet} className="flex items-center gap-2">
                  {r.skillSet}. {r.name}: {r.percent}% <BandBadge band={bandFor(r.percent, levels.levelsFor(r.skillSet))} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-muted">Every assessed skill set is at or above your "strong" level.</p>
          )}
          {mv.down.length > 0 && <p className="mt-2 text-[12.5px] text-amber-ink">Lower than before: {mv.down.map((c) => `${c.skillSet}. ${c.name} (${c.change} points)`).join(', ')}.</p>}
        </section>
      </div>

      <SetHistory sums={sums} setId={setId} onSet={setSetId} imported={imported} />
      <Compare sums={sums} initialB={compareId} />

      <section className="card p-4" aria-label="Assessment history">
        <h2 className="mb-2 text-[15px] font-semibold text-heading">Assessment history</h2>
        <ul className="divide-y divide-line" data-testid="qpa-history">
          {[...sums].reverse().map((s) => {
            const o = overall(s.results);
            return (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]">
                <a className="font-medium text-heading hover:underline" href={`#/phonics/results/${s.id}`}>
                  {fmt(s.date)} · {s.formName}
                </a>
                <span className="text-soft">
                  Skill sets {s.results.map((r) => r.skillSet).join(', ')} · {o.score}/{o.max} points
                </span>
              </li>
            );
          })}
        </ul>
        <div className="mt-3">
          <Drafts studentId={studentId} compact />
        </div>
      </section>
    </div>
  );
}

function Summary({ title, s, fmt }: { title: string; s: ResultSummary; fmt: (d: string) => string }) {
  const o = overall(s.results);
  return (
    <a href={`#/phonics/results/${s.id}`} className="card block p-4 hover:bg-surface-2">
      <p className="text-[12px] font-semibold tracking-wide text-muted uppercase">{title}</p>
      <p className="mt-1 text-[16px] font-semibold text-heading">{fmt(s.date)}</p>
      <p className="text-[13px] text-soft">
        {s.formName} · {s.results.length} skill set{s.results.length === 1 ? '' : 's'} · {o.score}/{o.max} points ({o.percent}%)
      </p>
    </a>
  );
}

function SetHistory({ sums, setId, onSet, imported }: { sums: ResultSummary[]; setId: number; onSet: (n: number) => void; imported: import('../../lib/types').Assessment[] }) {
  const { fmt } = useSettings();
  const hist = setHistory(sums, setId);
  const imp = imported.flatMap((a) => a.imported!.sections.filter((s) => s.skillSet === setId && s.max > 0).map((s) => ({ date: a.date, name: a.imported!.templateName, score: s.score, max: s.max, percent: s.percent })));
  const data = [...hist.map((h) => ({ date: h.date, qpa: h.percent })), ...imp.map((h) => ({ date: h.date, imported: h.percent }))].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <section className="card p-4" aria-label="Skill set history" data-testid="qpa-set-history">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-heading">Skill set history</h2>
        <Select aria-label="Skill set" className="w-auto" value={setId} onChange={(e) => onSet(Number(e.target.value))}>
          {PHONICS_SKILL_SETS.map((s) => (
            <option key={s.id} value={s.id}>
              Skill Set {s.id}: {s.name}
            </option>
          ))}
        </Select>
      </div>
      {hist.length + imp.length === 0 ? (
        <p className="text-[13px] text-muted">This skill set has not been assessed.</p>
      ) : (
        <>
          {data.length > 1 && (
            <TrendChart
              data={data}
              yDomain={[0, 100]}
              unit="%"
              series={[{ key: 'qpa', label: 'Quick Phonics (%)' }, ...(imp.length ? [{ key: 'imported', label: 'Imported assessment (%)', dashed: true }] : [])]}
              height={200}
            />
          )}
          <table className="mt-3 w-full text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[12px] text-muted">
                <th className="py-1.5 font-medium">Date</th>
                <th className="py-1.5 font-medium">Source</th>
                <th className="py-1.5 font-medium">Task scores</th>
                <th className="py-1.5 font-medium">Combined</th>
                <th className="py-1.5 font-medium">Percent</th>
              </tr>
            </thead>
            <tbody>
              {hist.map((h) => (
                <tr key={h.id} className="border-b border-line">
                  <td className="py-1.5">{fmt(h.date)}</td>
                  <td className="py-1.5">Quick Phonics · {h.formName}</td>
                  <td className="py-1.5 tabular-nums text-soft">
                    {h.tasks.map((t) => `${t.label} ${t.score}/${t.max}`).join(' · ')}
                    {h.consonants && h.vowels ? ` · C ${h.consonants.score}/${h.consonants.max}, V ${h.vowels.score}/${h.vowels.max}` : ''}
                  </td>
                  <td className="py-1.5 tabular-nums">
                    {h.score}/{h.max}
                  </td>
                  <td className="py-1.5 tabular-nums">{h.percent}%</td>
                </tr>
              ))}
              {imp.map((h, i) => (
                <tr key={`imp-${i}`} className="border-b border-line">
                  <td className="py-1.5">{fmt(h.date)}</td>
                  <td className="py-1.5">
                    <Badge>Imported</Badge> {h.name}
                  </td>
                  <td className="py-1.5 text-muted">Different items</td>
                  <td className="py-1.5 tabular-nums">
                    {h.score}/{h.max}
                  </td>
                  <td className="py-1.5 tabular-nums">{h.percent ?? '—'}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          {imp.length > 0 && <p className="mt-2 text-[12px] text-muted">Imported assessments (Assessment Importer) use different items and are shown for reference; they are not used in the latest-versus-previous comparison.</p>}
        </>
      )}
    </section>
  );
}

function Compare({ sums, initialB }: { sums: ResultSummary[]; initialB?: string }) {
  const { fmt } = useSettings();
  const bDefault = initialB && sums.some((s) => s.id === initialB) ? initialB : sums[sums.length - 1].id;
  const bIdx = sums.findIndex((s) => s.id === bDefault);
  const [aId, setA] = useState(sums[Math.max(0, bIdx - 1)].id);
  const [bId, setB] = useState(bDefault);
  const a = sums.find((s) => s.id === aId)!;
  const b = sums.find((s) => s.id === bId)!;
  const cmp = useMemo(() => compareResults(a, b), [a, b]);
  if (sums.length < 2) return null;
  const label = (s: ResultSummary) => `${fmt(s.date)} · ${s.formName}`;
  return (
    <section className="card p-4" aria-label="Compare assessments" data-testid="qpa-compare">
      <h2 className="mb-3 text-[15px] font-semibold text-heading">Compare assessments</h2>
      <div className="mb-3 grid gap-3 sm:grid-cols-2">
        <Field label="Earlier" htmlFor="qpc-a">
          <Select id="qpc-a" value={aId} onChange={(e) => setA(e.target.value)}>
            {sums.map((s) => (
              <option key={s.id} value={s.id}>
                {label(s)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Later" htmlFor="qpc-b">
          <Select id="qpc-b" value={bId} onChange={(e) => setB(e.target.value)}>
            {sums.map((s) => (
              <option key={s.id} value={s.id}>
                {label(s)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {!cmp.sameForm && (
        <div className="mb-3">
          <Notice tone="amber">These assessments used different forms ({a.formName} and {b.formName}). The items differ, so compare the results with care.</Notice>
        </div>
      )}
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-line text-left text-[12px] text-muted">
            <th className="py-1.5 font-medium">Skill set</th>
            <th className="py-1.5 font-medium">{fmt(a.date)}</th>
            <th className="py-1.5 font-medium">{fmt(b.date)}</th>
            <th className="py-1.5 font-medium">Change</th>
          </tr>
        </thead>
        <tbody>
          {cmp.changes.map((c) => (
            <tr key={c.skillSet} className="border-b border-line">
              <td className="py-1.5">
                {c.skillSet}. {c.name}
              </td>
              <td className="py-1.5 tabular-nums">{c.before ? `${c.before.score}/${c.before.max} (${c.before.percent}%) · ${taskScoreText(c.before)}` : 'Not assessed'}</td>
              <td className="py-1.5 tabular-nums">{c.after ? `${c.after.score}/${c.after.max} (${c.after.percent}%) · ${taskScoreText(c.after)}` : 'Not assessed'}</td>
              <td className="py-1.5 tabular-nums">{c.change === null ? '—' : `${c.change > 0 ? '+' : ''}${c.change} pts`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** All results and unfinished assessments, for every student. */
export function PhonicsHistoryPage({ query }: { query: URLSearchParams }) {
  const { fmt } = useSettings();
  const students = useStudents(true) ?? [];
  const studentMap = useStudentMap();
  const [studentId, setStudentId] = useState(query.get('student') ?? '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const all = useLiveQuery(async () => (await db.assessments.where('templateId').equals('tpl-quick-phonics').toArray()).filter((a) => a.quickPhonics), []);
  const list = (all ?? [])
    .filter((a) => (!studentId || a.studentId === studentId) && (!from || a.date >= from) && (!to || a.date <= to))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const sums = summaries(list);
  return (
    <>
      <PageHeader title="Assessment History" crumbs={[CRUMB, { label: 'Assessment History' }]} description="Every finished Quick Phonics Assessment, newest first. Earlier results are never overwritten." />
      <PhonicsSubnav active="history" />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="Student" htmlFor="qph-student" className="w-64">
          <StudentSelect id="qph-student" students={students} value={studentId} onChange={setStudentId} blankLabel="All students" />
        </Field>
        <Field label="From" htmlFor="qph-from">
          <Input id="qph-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="To" htmlFor="qph-to">
          <Input id="qph-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="card overflow-x-auto">
          {all === undefined ? (
            <Spinner />
          ) : list.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No results" action={<Button onClick={() => navigate('/phonics')}>Start an assessment</Button>}>
              Finished assessments appear here.
            </EmptyState>
          ) : (
            <table className="w-full text-[13px]" data-testid="qpa-history-table">
              <thead>
                <tr className="border-b border-line text-left text-[12px] text-muted">
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Student</th>
                  <th className="px-3 py-2 font-medium">Assessment</th>
                  <th className="px-3 py-2 font-medium">Form</th>
                  <th className="px-3 py-2 font-medium">Skill sets</th>
                  <th className="px-3 py-2 font-medium">Points</th>
                </tr>
              </thead>
              <tbody>
                {list.map((a) => {
                  const s = sums.find((x) => x.id === a.id)!;
                  const o = overall(s.results);
                  return (
                    <tr key={a.id} className="border-b border-line hover:bg-surface-2">
                      <td className="px-3 py-2">
                        <a className="font-medium text-heading hover:underline" href={`#/phonics/results/${a.id}`}>
                          {fmt(a.date)}
                        </a>
                      </td>
                      <td className="px-3 py-2">{fullName(studentMap.get(a.studentId)) || 'Deleted student'}</td>
                      <td className="px-3 py-2">{a.quickPhonics!.configName ?? MODE_LABEL[a.quickPhonics!.mode]}</td>
                      <td className="px-3 py-2">
                        {s.formName} <span className="text-muted">v{a.quickPhonics!.form.version}</span>
                      </td>
                      <td className="px-3 py-2">{s.results.map((r) => r.skillSet).join(', ')}</td>
                      <td className="px-3 py-2 tabular-nums">
                        {o.score}/{o.max}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
        <Drafts studentId={studentId || undefined} compact />
      </div>
    </>
  );
}
