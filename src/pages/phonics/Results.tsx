import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertCircle, BookOpenText, Layers, ListChecks, Sigma, ChevronDown, ChevronRight, ClipboardList, GitCompareArrows, Pencil, Printer, Target, Trash2 } from 'lucide-react';
import { Badge, Button, EmptyState, Field, Modal, Notice, PageHeader, Select, Spinner, StatCard, cx } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { navigate, withQuery } from '../../app/router';
import { useSettings, useUi } from '../../app/context';
import { useSkillCatalog, useStudents } from '../../app/data';
import { db } from '../../lib/db';
import { fullName } from '../../lib/insights';
import { SKILL_STATUSES, SKILL_STATUS_META } from '../../lib/defaults';
import { deleteAssessment, recordSkillStatus, savePlan } from '../../lib/repo';
import { newId } from '../../lib/db';
import { PHONICS_SKILL_SETS } from '../../lib/importer/skillSets';
import { ERROR_LABEL, MARK_LABEL, MODE_LABEL } from '../../lib/phonics/labels';
import { bandFor, errorPatterns, itemPoints, missedPatterns, overall, pointsPerItem, scoreSession } from '../../lib/phonics/scoring';
import { suggestFocus } from '../../lib/phonics/recommend';
import { editResult } from '../../lib/phonics/store';
import type { Assessment, InterventionPlan, SkillStatus } from '../../lib/types';
import type { SkillSetResult } from '../../lib/phonics/types';
import { usePassages } from '../fluency/data';
import { BandBadge, CRUMB, PercentBar, PhonicsSubnav, useLevels, useStudentResults } from './parts';

/** "Assessment Results": choose a student and one of their results. */
export function ResultsIndexPage({ query }: { query: URLSearchParams }) {
  const students = useStudents() ?? [];
  const { fmt } = useSettings();
  const [studentId, setStudentId] = useState(query.get('student') ?? '');
  const { list, loading } = useStudentResults(studentId || undefined);
  return (
    <>
      <PageHeader title="Assessment Results" crumbs={[CRUMB, { label: 'Assessment Results' }]} description="Open a finished Quick Phonics Assessment to see every skill set, task, item and error pattern." />
      <PhonicsSubnav active="results" />
      <div className="mb-4 max-w-sm">
        <Field label="Student" htmlFor="qpr-student">
          <StudentSelect id="qpr-student" students={students} value={studentId} onChange={setStudentId} />
        </Field>
      </div>
      {!studentId ? (
        <EmptyState icon={ClipboardList} title="Choose a student">
          Their Quick Phonics results are listed here, newest first.
        </EmptyState>
      ) : loading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <EmptyState icon={ClipboardList} title="No Quick Phonics results yet" action={<Button onClick={() => navigate(withQuery('/phonics', { student: studentId }))}>Start an assessment</Button>} />
      ) : (
        <ul className="card divide-y divide-line">
          {[...list].reverse().map((a) => {
            const res = scoreSession(a.quickPhonics!);
            const o = overall(res);
            return (
              <li key={a.id}>
                <a href={`#/phonics/results/${a.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-surface-2" data-testid="qpa-result-link">
                  <span className="font-medium text-heading">
                    {fmt(a.date)} · {a.quickPhonics!.configName ?? MODE_LABEL[a.quickPhonics!.mode]}
                  </span>
                  <span className="text-[13px] text-soft">
                    {a.quickPhonics!.form.name} · {res.length} skill set{res.length === 1 ? '' : 's'} · {o.score}/{o.max} points
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export function ResultPage({ id, query }: { id: string; query?: URLSearchParams }) {
  const a = useLiveQuery(() => db.assessments.get(id), [id]);
  const student = useLiveQuery(() => (a ? db.students.get(a.studentId) : undefined), [a?.studentId]);
  if (a === undefined) return <Spinner />;
  if (!a?.quickPhonics)
    return (
      <>
        <PageHeader title="Result not found" crumbs={[CRUMB, { label: 'Not found' }]} />
        <Notice tone="amber">This Quick Phonics result no longer exists.</Notice>
      </>
    );
  return <ResultView a={a} studentName={student ? fullName(student) : 'Deleted student'} studentGrade={student?.grade} justSaved={query?.get('saved') === '1'} />;
}

function ResultView({ a, studentName, studentGrade, justSaved }: { a: Assessment; studentName: string; studentGrade?: string; justSaved: boolean }) {
  const { settings, fmt } = useSettings();
  const { confirm, toast } = useUi();
  const levels = useLevels();
  const passages = usePassages() ?? [];
  const q = a.quickPhonics!;
  const results = useMemo(() => scoreSession(q), [q]);
  const o = overall(results);
  const errors = useMemo(() => errorPatterns(q), [q]);
  const missed = useMemo(() => missedPatterns(q), [q]);
  const focus = useMemo(() => suggestFocus({ results, levels: levels.levelsFor, errors, missed, studentGrade, passages }), [results, levels, errors, missed, studentGrade, passages]);
  const [offer, setOffer] = useState(justSaved && settings.phonics.skillTrackerOffer);
  const [planOpen, setPlanOpen] = useState(false);

  return (
    <>
      <PageHeader
        title={`Quick Phonics results: ${studentName}`}
        crumbs={[CRUMB, { label: 'Assessment Results', href: withQuery('#/phonics/results', { student: a.studentId }) }, { label: fmt(a.date) }]}
        description={`${fmt(a.date)} · ${q.configName ?? MODE_LABEL[q.mode]} · ${q.form.name}, version ${q.form.version}`}
        actions={
          <>
            <Button icon={Printer} onClick={() => navigate(withQuery('/phonics/reports', { type: 'result', assessment: a.id }))}>
              Print report
            </Button>
            <Button icon={GitCompareArrows} onClick={() => navigate(withQuery('/phonics/progress', { student: a.studentId, compare: a.id }))}>
              Compare
            </Button>
            <Button icon={Target} onClick={() => setPlanOpen(true)}>
              Add to plan progress
            </Button>
            <Button
              icon={Pencil}
              onClick={async () => {
                const d = await editResult(a.id);
                navigate(`/phonics/session/${d.id}`);
              }}
            >
              Edit scores
            </Button>
            <Button
              variant="ghost"
              icon={Trash2}
              aria-label="Delete this result"
              onClick={async () => {
                if (await confirm({ title: 'Delete this result?', message: 'This Quick Phonics result will be removed from the student history. Other results are not affected.', confirmLabel: 'Delete', tone: 'danger' })) {
                  await deleteAssessment(a.id);
                  toast('Result deleted');
                  navigate(withQuery('/phonics/results', { student: a.studentId }));
                }
              }}
            />
          </>
        }
      />
      <PhonicsSubnav active="results" />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4" data-testid="qpa-overall">
        <StatCard icon={Layers} label="Skill sets assessed" value={`${results.length}`} hint={results.length === 13 ? 'Full assessment' : results.map((r) => r.skillSet).join(', ')} />
        <StatCard icon={Sigma} label="Points" value={`${o.score}/${o.max}`} hint={o.percent !== null ? `${o.percent}% of the items given` : undefined} />
        <StatCard icon={ListChecks} label="Items scored" value={`${o.itemsScored}`} hint={(() => {
            const c = results.flatMap((r) => r.tasks).reduce((n, t) => ({ sc: n.sc + t.counts['self-corrected'], na: n.na + t.counts['not-attempted'] }), { sc: 0, na: 0 });
            return `${c.sc} self-corrected · ${c.na} not attempted`;
          })()} />
        <StatCard icon={AlertCircle} label="Errors recorded" value={`${errors.reduce((n, e) => n + e.count, 0)}`} hint={errors[0] ? `Most often: ${ERROR_LABEL[errors[0].category].toLowerCase()}` : 'None'} />
      </div>
      {!levels.anySet && (
        <div className="mb-4">
          <Notice tone="blue" title="No levels are set">
            Results show scores and percentages only. To label skill sets as strong, developing or needing instruction, set your own levels in{' '}
            <a className="underline" href="#/settings?tab=phonics">
              Settings &gt; Quick Phonics
            </a>
            . These are your levels, not standardized benchmarks.
          </Notice>
        </div>
      )}

      <SetTable results={results} setNotes={q.setNotes} levelsFor={levels.levelsFor} />

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="card p-4" aria-label="Error patterns" data-testid="qpa-errors">
          <h2 className="mb-2 text-[15px] font-semibold text-heading">Error patterns</h2>
          {errors.length === 0 ? (
            <p className="text-[13px] text-muted">No errors were recorded.</p>
          ) : (
            <ul className="space-y-2 text-[13px]">
              {errors.map((e) => (
                <li key={e.category}>
                  <span className="font-medium text-heading">{ERROR_LABEL[e.category]}</span> <Badge>{e.count}</Badge>
                  <p className="text-soft">{e.examples.map((x) => (x.response ? `${x.display} → ${x.response}` : x.display)).join(', ')}</p>
                </li>
              ))}
            </ul>
          )}
          {missed.length > 0 && (
            <>
              <h3 className="mt-4 mb-1 text-[13.5px] font-semibold text-heading">Patterns with missed items</h3>
              <ul className="text-[13px] text-soft">
                {[...new Set(missed.map((m) => m.skillSet))].map((sid) => (
                  <li key={sid}>
                    Skill Set {sid}:{' '}
                    {missed
                      .filter((m) => m.skillSet === sid)
                      .map((m) => `${m.pattern} (${m.missed} of ${m.total})`)
                      .join(', ')}
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-3 text-[12px] text-muted">Error patterns describe the items in this assessment. They are not a diagnosis.</p>
        </section>
        <section className="card p-4" aria-label="Suggested instructional focus" data-testid="qpa-focus">
          <h2 className="mb-1 text-[15px] font-semibold text-heading">Suggested instructional focus</h2>
          <p className="mb-3 text-[12.5px] text-muted">Possible next steps, each with the results that produced it. Nothing is assigned automatically; use your judgement.</p>
          {focus.length === 0 ? (
            <p className="text-[13px] text-muted">{levels.anySet ? 'Every skill set assessed is at or above your "strong" level.' : 'No items were missed.'}</p>
          ) : (
            <ol className="space-y-4">
              {focus.map((f) => (
                <li key={f.skillSet} className="rounded-md border border-line p-3">
                  <p className="flex flex-wrap items-center gap-2 font-medium text-heading">
                    Skill Set {f.skillSet}: {f.name} <BandBadge band={f.band} />
                  </p>
                  <p className="mt-1 text-[12px] font-semibold tracking-wide text-muted uppercase">Why</p>
                  <ul className="list-disc pl-5 text-[13px] text-soft">
                    {f.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[12px] font-semibold tracking-wide text-muted uppercase">Possible next steps</p>
                  <ul className="list-disc pl-5 text-[13px]">
                    {f.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                  {f.passages.length > 0 && (
                    <>
                      <p className="mt-2 text-[12px] font-semibold tracking-wide text-muted uppercase">Passages from the Fluency library</p>
                      <ul className="text-[13px]">
                        {f.passages.map((p) => (
                          <li key={p.id}>
                            <a className="text-blue-ink underline" href={`#/fluency/passages/${p.id}`}>
                              <BookOpenText size={13} className="mr-1 inline" aria-hidden />
                              {p.title}
                            </a>{' '}
                            <span className="text-muted">
                              (grade {p.grade}, {p.wordCount} words; matches the {f.focus.join(' / ')} focus)
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {q.notes && (
        <section className="mt-5 card p-4">
          <h2 className="mb-1 text-[15px] font-semibold text-heading">Teacher notes</h2>
          <p className="text-[13.5px] whitespace-pre-wrap">{q.notes}</p>
        </section>
      )}

      <ItemDetails a={a} />

      {offer && <SkillOffer a={a} results={results} onDone={() => setOffer(false)} />}
      {planOpen && <PlanProgress a={a} results={results} onClose={() => setPlanOpen(false)} />}
    </>
  );
}

export function SetTable({ results, setNotes, levelsFor, print }: { results: SkillSetResult[]; setNotes?: Record<string, string>; levelsFor: ReturnType<typeof useLevels>['levelsFor']; print?: boolean }) {
  return (
    <div className={cx(!print && 'card overflow-x-auto')}>
      <table className="w-full text-[13px]" data-testid="qpa-set-table">
        <thead>
          <tr className="border-b border-line text-left text-[12px] text-muted">
            <th className="px-3 py-2 font-medium">Skill set</th>
            <th className="px-3 py-2 font-medium">Task scores</th>
            <th className="px-3 py-2 font-medium">Combined</th>
            <th className="w-[200px] px-3 py-2 font-medium">Percent</th>
            <th className="px-3 py-2 font-medium">Level</th>
          </tr>
        </thead>
        <tbody>
          {PHONICS_SKILL_SETS.map((s) => {
            const r = results.find((x) => x.skillSet === s.id);
            const band = r ? bandFor(r.percent, levelsFor(s.id)) : 'not-assessed';
            return (
              <tr key={s.id} className="border-b border-line align-top" data-testid="qpa-set-row">
                <td className="px-3 py-2">
                  <span className="font-medium text-heading">
                    {s.id}. {s.name}
                  </span>
                  {r?.stopped && <span className="ml-1 text-[12px] text-amber-ink">(stopped early)</span>}
                  {setNotes?.[String(s.id)] && <p className="text-[12px] text-muted">{setNotes[String(s.id)]}</p>}
                </td>
                <td className="px-3 py-2 tabular-nums text-soft">
                  {r ? (
                    <>
                      {r.tasks.map((t) => (
                        <span key={t.taskId} className="mr-3 whitespace-nowrap">
                          Task {t.label}: {t.score}/{t.max}
                        </span>
                      ))}
                      {r.consonants && r.vowels && (
                        <span className="block text-[12px]">
                          Consonants {r.consonants.score}/{r.consonants.max} · vowels {r.vowels.score}/{r.vowels.max}
                        </span>
                      )}
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="px-3 py-2 font-medium tabular-nums">{r ? `${r.score}/${r.max}` : '—'}</td>
                <td className="px-3 py-2">{r ? <PercentBar percent={r.percent} band={band} label={`${s.name} ${r.percent}%`} /> : <span className="text-muted">Not assessed</span>}</td>
                <td className="px-3 py-2">
                  <BandBadge band={band} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ItemDetails({ a }: { a: Assessment }) {
  const q = a.quickPhonics!;
  const [open, setOpen] = useState<string | null>(null);
  const tasks = q.form.tasks.filter((t) => q.skillSets.includes(t.skillSet));
  return (
    <section className="mt-5 card p-4" aria-label="Item responses">
      <h2 className="mb-2 text-[15px] font-semibold text-heading">Item responses</h2>
      <ul className="divide-y divide-line">
        {tasks.map((t) => {
          const isOpen = open === t.id;
          return (
            <li key={t.id}>
              <button type="button" className="flex w-full items-center gap-2 py-2 text-left text-[13.5px]" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : t.id)}>
                {isOpen ? <ChevronDown size={15} aria-hidden /> : <ChevronRight size={15} aria-hidden />}
                <span className="font-medium text-heading">
                  Skill Set {t.skillSet}, Task {t.label}
                </span>
                <span className="text-muted">{t.title}</span>
              </button>
              {isOpen && (
                <table className="mb-3 w-full text-[13px]">
                  <thead>
                    <tr className="text-left text-[12px] text-muted">
                      <th className="py-1 font-medium">Item</th>
                      <th className="py-1 font-medium">Expected</th>
                      <th className="py-1 font-medium">Score</th>
                      <th className="py-1 font-medium">Student response</th>
                      <th className="py-1 font-medium">Error category</th>
                      <th className="py-1 font-medium">Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.items.map((it) => {
                      const r = q.responses[it.id];
                      const mark = r?.mark ?? ((q.stoppedSets ?? []).includes(t.skillSet) ? 'not-attempted' : null);
                      return (
                        <tr key={it.id} className="border-t border-line">
                          <td className="py-1 font-semibold qpa-item">{it.display}</td>
                          <td className="py-1 text-soft">{it.expected}</td>
                          <td className="py-1">
                            {mark ? MARK_LABEL[mark] : 'Not scored'} ({itemPoints(t, r)}/{pointsPerItem(t)})
                          </td>
                          <td className="py-1">{r?.response ?? ''}</td>
                          <td className="py-1">{r?.errorCategory && (r.mark === 'incorrect' || r.mark === 'partial') ? ERROR_LABEL[r.errorCategory] : ''}</td>
                          <td className="py-1">{r?.note ?? ''}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Optional, teacher-chosen Skill Tracker updates. Statuses are never changed automatically. */
function SkillOffer({ a, results, onDone }: { a: Assessment; results: SkillSetResult[]; onDone: () => void }) {
  const { toast } = useUi();
  const { byCategory } = useSkillCatalog();
  const latest = useLiveQuery(async () => {
    const recs = await db.skillRecords.where('studentId').equals(a.studentId).toArray();
    const m = new Map<string, SkillStatus>();
    for (const r of recs.sort((x, y) => x.date.localeCompare(y.date) || x.createdAt.localeCompare(y.createdAt))) m.set(r.skillId, r.status);
    return m;
  }, [a.studentId]);
  const [choice, setChoice] = useState<Record<string, SkillStatus | ''>>({});
  const save = async () => {
    let n = 0;
    for (const [skillId, status] of Object.entries(choice)) {
      if (!status) continue;
      await recordSkillStatus({ studentId: a.studentId, skillId, status, date: a.date, note: 'Set by the teacher after a Quick Phonics Assessment.' });
      n++;
    }
    if (n) toast(`${n} skill status${n === 1 ? '' : 'es'} updated`);
    onDone();
  };
  const seen = new Set<string>();
  return (
    <Modal
      open
      onClose={onDone}
      size="lg"
      title="Update the Skill Tracker? (optional)"
      description="Statuses are never changed automatically. Choose a new status only where you judge the result supports it."
      footer={
        <>
          <Button onClick={onDone}>Skip</Button>
          <Button variant="primary" onClick={() => void save()} disabled={!Object.values(choice).some(Boolean)}>
            Save chosen statuses
          </Button>
        </>
      }
    >
      <div className="space-y-4" data-testid="qpa-skill-offer">
        {results.map((r) => {
          const set = PHONICS_SKILL_SETS.find((s) => s.id === r.skillSet)!;
          const skills = set.trackerCategories.flatMap((c) => byCategory(c)).filter((k) => !seen.has(k.id) && seen.add(k.id));
          return (
            <div key={r.skillSet}>
              <p className="text-[13px] font-semibold text-heading">
                Skill Set {r.skillSet}: {r.name} · {r.score}/{r.max} ({r.percent}%)
              </p>
              <ul className="mt-1 divide-y divide-line rounded-md border border-line">
                {skills.map((k) => (
                  <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[13px]">
                    <span>
                      {k.name} <span className="text-[12px] text-muted">· now {SKILL_STATUS_META[latest?.get(k.id) ?? 'not-introduced'].label}</span>
                    </span>
                    <Select aria-label={`New status for ${k.name}`} className="h-8 w-44" value={choice[k.id] ?? ''} onChange={(e) => setChoice({ ...choice, [k.id]: e.target.value as SkillStatus | '' })}>
                      <option value="">Don't change</option>
                      {SKILL_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {SKILL_STATUS_META[st].label}
                        </option>
                      ))}
                    </Select>
                  </li>
                ))}
                {skills.length === 0 && <li className="px-3 py-1.5 text-[12.5px] text-muted">No other Skill Tracker skills are linked to this skill set.</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

/** Adds a skill set result to a goal's progress in one of the student's intervention plans. */
function PlanProgress({ a, results, onClose }: { a: Assessment; results: SkillSetResult[]; onClose: () => void }) {
  const { toast } = useUi();
  const plans = useLiveQuery(() => db.plans.where('studentId').equals(a.studentId).toArray(), [a.studentId]) ?? [];
  const active = plans.filter((p) => p.status !== 'completed' && p.status !== 'discontinued');
  const [planId, setPlanId] = useState('');
  const [goalId, setGoalId] = useState('');
  const [setId, setSetId] = useState(results[0]?.skillSet ?? 1);
  const [as, setAs] = useState<'percent' | 'score'>('percent');
  const plan = active.find((p) => p.id === planId);
  const r = results.find((x) => x.skillSet === setId);
  const value = r ? (as === 'percent' ? r.percent : r.score) : null;
  const save = async () => {
    if (!plan || !goalId || !r) return;
    const goals = plan.goals.map((g) =>
      g.id === goalId ? { ...g, progress: [...g.progress, { id: newId(), date: a.date, value, note: `Quick Phonics Assessment, Skill Set ${r.skillSet} (${r.name}): ${r.score}/${r.max}, ${r.percent}%.` }] } : g,
    );
    await savePlan({ ...(plan as InterventionPlan), goals });
    toast('Added to the goal progress');
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Add this result to a plan goal"
      description="Records one skill set's result as a progress entry on a goal you choose. The plan is not otherwise changed."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!plan || !goalId || value === null} onClick={() => void save()}>
            Add progress entry
          </Button>
        </>
      }
    >
      {active.length === 0 ? (
        <p className="text-[13px] text-muted">This student has no active intervention plans.</p>
      ) : (
        <div className="space-y-3">
          <Field label="Plan" htmlFor="qpp-plan">
            <Select id="qpp-plan" value={planId} onChange={(e) => (setPlanId(e.target.value), setGoalId(''))}>
              <option value="">Choose a plan</option>
              {active.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>
          </Field>
          {plan && (
            <Field label="Goal" htmlFor="qpp-goal">
              <Select id="qpp-goal" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
                <option value="">Choose a goal</option>
                {plan.goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.description}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Skill set" htmlFor="qpp-set">
            <Select id="qpp-set" value={setId} onChange={(e) => setSetId(Number(e.target.value))}>
              {results.map((x) => (
                <option key={x.skillSet} value={x.skillSet}>
                  Skill Set {x.skillSet}: {x.name} ({x.score}/{x.max}, {x.percent}%)
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Record as" htmlFor="qpp-as">
            <Select id="qpp-as" value={as} onChange={(e) => setAs(e.target.value as 'percent' | 'score')}>
              <option value="percent">Percent correct ({r?.percent ?? '—'})</option>
              <option value="score">Points ({r?.score ?? '—'})</option>
            </Select>
          </Field>
        </div>
      )}
    </Modal>
  );
}
