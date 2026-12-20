import { useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarCheck2, CalendarPlus, CircleDot, Flag, LineChart as LineIcon, Pencil, Plus, Printer, Target, Trash2 } from 'lucide-react';
import { db, newId } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import { useStudentMap, useTemplates } from '../../app/data';
import { navigate } from '../../app/router';
import { Badge, Button, Card, EmptyState, Field, IconButton, Input, KeyValue, Modal, PageHeader, ProgressBar, SampleBadge, Select, Spinner, cx, useFieldId } from '../../components/ui';
import { NumberInput, PlanStatusBadge } from '../../components/domain';
import { TrendChart } from '../../components/charts';
import { deletePlan, savePlan } from '../../lib/repo';
import { fullName, latestGoalValue } from '../../lib/insights';
import { GOAL_STATUS_LABELS, PLAN_STATUS_LABELS } from '../../lib/defaults';
import { isValidISODate, todayISO } from '../../lib/dates';
import type { GoalProgress, InterventionPlan, PlanGoal, PlanStatus, SessionLog } from '../../lib/types';
import { goalDirectionText, goalProgressPercent, goalSummary } from './planUtils';
import { SessionFormModal } from '../sessions/SessionForm';
import { SessionList } from '../sessions/SessionList';

export function PlanDetail({ id }: { id: string }) {
  const { fmt } = useSettings();
  const { toast, confirm } = useUi();
  const plan = useLiveQuery(async () => (await db.plans.get(id)) ?? null, [id]);
  const studentSessions = useLiveQuery(async () => {
    const p = await db.plans.get(id);
    return p ? db.sessions.where('studentId').equals(p.studentId).toArray() : [];
  }, [id]);
  const studentMap = useStudentMap();
  const templates = useTemplates();
  const baseline = useLiveQuery(async () => {
    const p = await db.plans.get(id);
    return p?.baselineAssessmentId ? ((await db.assessments.get(p.baselineAssessmentId)) ?? null) : null;
  }, [id]);
  const [progressFor, setProgressFor] = useState<{ goalId: string; entry?: GoalProgress } | null>(null);
  const [sessionOpen, setSessionOpen] = useState(false);

  const linkedSessions = useMemo<SessionLog[]>(() => {
    if (!plan || !studentSessions) return [];
    const skill = plan.targetSkill.trim().toLowerCase();
    const end = plan.status === 'completed' || plan.status === 'discontinued' ? plan.reviewDate : undefined;
    return studentSessions.filter(
      (s) =>
        s.planId === plan.id ||
        (!s.planId && !!skill && s.date >= plan.startDate && (!end || s.date <= end) && (s.skill ?? '').toLowerCase().includes(skill)),
    );
  }, [plan, studentSessions]);

  if (plan === undefined) return <Spinner />;
  if (plan === null) {
    return (
      <div className="card">
        <EmptyState icon={Target} title="Plan not found" action={<Button onClick={() => navigate('/plans')}>Back to plans</Button>}>
          This plan may have been deleted.
        </EmptyState>
      </div>
    );
  }

  const student = studentMap.get(plan.studentId);
  const { total, met } = goalSummary(plan);
  const today = todayISO();
  const overdue = !!plan.reviewDate && plan.reviewDate < today && (plan.status === 'active' || plan.status === 'planned');

  const updateGoals = async (goals: PlanGoal[]) => {
    await savePlan({ ...plan, goals });
  };

  const changeStatus = async (status: PlanStatus) => {
    await savePlan({ ...plan, status });
    toast(`Plan marked as ${PLAN_STATUS_LABELS[status].toLowerCase()}`);
  };

  const onDelete = async () => {
    const ok = await confirm({
      title: 'Delete intervention plan?',
      tone: 'danger',
      confirmLabel: 'Delete plan',
      message: (
        <p>
          This permanently deletes <strong>{plan.title}</strong> and its {plan.goals.reduce((n, g) => n + g.progress.length, 0)} goal progress entries. Session logs are kept but will no longer be linked to this plan.
        </p>
      ),
    });
    if (!ok) return;
    await deletePlan(plan.id);
    toast('Plan deleted');
    navigate(`/students/${plan.studentId}?tab=plans`);
  };

  const deleteEntry = async (goal: PlanGoal, entry: GoalProgress) => {
    const ok = await confirm({ title: 'Delete progress entry?', tone: 'danger', confirmLabel: 'Delete', message: <p>Delete the progress entry from {fmt(entry.date)}?</p> });
    if (!ok) return;
    await updateGoals(plan.goals.map((g) => (g.id === goal.id ? { ...g, progress: g.progress.filter((p) => p.id !== entry.id) } : g)));
    toast('Progress entry deleted');
  };

  const templateName = (tid: string) => templates.find((t) => t.id === tid)?.name ?? 'Assessment';
  const activeGoal = progressFor ? plan.goals.find((g) => g.id === progressFor.goalId) : undefined;

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Intervention Plans', href: '#/plans' }, { label: fullName(student), href: `#/students/${plan.studentId}?tab=plans` }, { label: plan.title }]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {plan.title}
            <PlanStatusBadge status={plan.status} />
            {plan.isSample && <SampleBadge />}
          </span>
        }
        description={
          <>
            For{' '}
            <a href={`#/students/${plan.studentId}`} className="font-medium text-blue-ink hover:underline">
              {fullName(student)}
            </a>{' '}
            · {met} of {total} {total === 1 ? 'goal' : 'goals'} met
          </>
        }
        actions={
          <>
            <Select aria-label="Change plan status" value={plan.status} onChange={(e) => changeStatus(e.target.value as PlanStatus)} className="h-9 w-auto py-1.5">
              {Object.entries(PLAN_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <Button icon={Printer} onClick={() => navigate(`/reports?type=plan&plan=${plan.id}`)}>
              Print plan
            </Button>
            <Button icon={Pencil} onClick={() => navigate(`/plans/${plan.id}/edit`)}>
              Edit
            </Button>
            <IconButton icon={Trash2} label="Delete plan" onClick={onDelete} className="hover:text-danger" />
          </>
        }
      />

      {overdue && (
        <div className="mb-5 rounded-md border border-danger/30 bg-danger-soft px-4 py-3 text-[13px] text-danger-ink" role="status">
          The review date ({fmt(plan.reviewDate)}) has passed. Review the plan and update its status or review date.
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-5">
          <Card title="Plan details">
            <KeyValue
              items={[
                { label: 'Target skill', value: plan.targetSkill },
                { label: 'Status', value: PLAN_STATUS_LABELS[plan.status] },
                { label: 'Start date', value: fmt(plan.startDate) },
                { label: 'Review date', value: plan.reviewDate ? fmt(plan.reviewDate) : '' },
                { label: 'Frequency', value: plan.frequency },
                { label: 'Duration', value: plan.duration },
                { label: 'Intervention strategy', value: plan.strategy ? <span className="whitespace-pre-line">{plan.strategy}</span> : '' },
                { label: 'Progress monitoring method', value: plan.monitoringMethod },
                {
                  label: 'Baseline assessment',
                  value: baseline ? (
                    <a href={`#/assessments/${baseline.id}`} className="text-blue-ink hover:underline">
                      {fmt(baseline.date)} · {templateName(baseline.templateId)}
                      {baseline.fluency?.wcpm != null ? ` · ${baseline.fluency.wcpm} WCPM` : ''}
                    </a>
                  ) : (
                    ''
                  ),
                },
                { label: 'Baseline summary', value: plan.baselineSummary },
              ]}
            />
            {plan.notes && (
              <div className="mt-4 border-t border-line pt-4">
                <p className="text-[12px] font-medium tracking-wide text-muted uppercase">Teacher notes</p>
                <p className="mt-1 text-sm whitespace-pre-line text-ink">{plan.notes}</p>
              </div>
            )}
          </Card>

          <Card title="Goals and progress" description="Values shown are the progress entries you recorded.">
            {plan.goals.length === 0 ? (
              <EmptyState icon={Flag} title="No goals in this plan" compact action={<Button onClick={() => navigate(`/plans/${plan.id}/edit`)}>Add goals</Button>}>
                Add measurable goals to record and chart progress.
              </EmptyState>
            ) : (
              <div className="space-y-6">
                {plan.goals.map((g, i) => (
                  <GoalBlock
                    key={g.id}
                    goal={g}
                    index={i}
                    onRecord={() => setProgressFor({ goalId: g.id })}
                    onEditEntry={(entry) => setProgressFor({ goalId: g.id, entry })}
                    onDeleteEntry={(entry) => deleteEntry(g, entry)}
                  />
                ))}
              </div>
            )}
          </Card>

          <Card
            title="Linked sessions"
            description="Sessions linked to this plan, plus this student's sessions on the target skill during the plan."
            actions={
              <Button size="sm" icon={CalendarPlus} onClick={() => setSessionOpen(true)}>
                Log session
              </Button>
            }
          >
            <SessionList sessions={linkedSessions} showStudent={false} emptyText="Log a session and link it to this plan to see it here." />
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Intervention timeline">
            <Timeline plan={plan} sessions={linkedSessions} />
          </Card>
        </div>
      </div>

      {activeGoal && progressFor && (
        <ProgressModal
          goal={activeGoal}
          entry={progressFor.entry}
          onClose={() => setProgressFor(null)}
          onSave={async (entry, newStatus) => {
            const goals = plan.goals.map((g) => {
              if (g.id !== activeGoal.id) return g;
              const progress = progressFor.entry ? g.progress.map((p) => (p.id === entry.id ? entry : p)) : [...g.progress, entry];
              return { ...g, progress: progress.sort((a, b) => a.date.localeCompare(b.date)), status: newStatus ?? g.status };
            });
            await updateGoals(goals);
            toast(progressFor.entry ? 'Progress entry updated' : 'Progress recorded');
            setProgressFor(null);
          }}
        />
      )}
      <SessionFormModal open={sessionOpen} onClose={() => setSessionOpen(false)} defaults={{ studentId: plan.studentId, planId: plan.id }} />
    </>
  );
}

function GoalBlock({
  goal,
  index,
  onRecord,
  onEditEntry,
  onDeleteEntry,
}: {
  goal: PlanGoal;
  index: number;
  onRecord: () => void;
  onEditEntry: (e: GoalProgress) => void;
  onDeleteEntry: (e: GoalProgress) => void;
}) {
  const { fmt } = useSettings();
  const pct = goalProgressPercent(goal);
  const latest = latestGoalValue(goal);
  const numeric = goal.progress.filter((p) => typeof p.value === 'number');
  const chartData: Record<string, unknown>[] = [...numeric].sort((a, b) => a.date.localeCompare(b.date)).map((p) => ({ date: p.date, value: p.value }));
  const sorted = [...goal.progress].sort((a, b) => b.date.localeCompare(a.date));
  const statusTone = goal.status === 'met' ? 'sage' : goal.status === 'not-met' ? 'red' : goal.status === 'revised' ? 'amber' : 'blue';

  return (
    <section className="border-b border-line pb-6 last:border-b-0 last:pb-0" aria-label={`Goal ${index + 1}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-medium tracking-wide text-muted uppercase">Goal {index + 1}</p>
          <p className="mt-0.5 font-medium text-heading">{goal.description}</p>
          {goal.measure && <p className="text-[12.5px] text-muted">Measure: {goal.measure}</p>}
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={statusTone}>{GOAL_STATUS_LABELS[goal.status]}</Badge>
          <Button size="sm" icon={Plus} onClick={onRecord}>
            Record progress
          </Button>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        <Metric label="Baseline" value={goal.baseline} />
        <Metric label="Latest recorded" value={latest} />
        <Metric label="Target" value={goal.target} />
        <Metric label="Target date" value={goal.targetDate ? fmt(goal.targetDate) : null} />
      </div>

      {pct !== null && (
        <div className="mt-3">
          <ProgressBar value={pct} label={`Progress toward goal ${index + 1}`} />
          <p className="mt-1 text-[12.5px] text-muted">
            {pct}% of the distance from baseline to target. {goalDirectionText(goal)}
          </p>
        </div>
      )}
      {pct === null && <p className="mt-3 text-[12.5px] text-muted">{goalDirectionText(goal)}</p>}

      {numeric.length >= 2 && (
        <div className="mt-4">
          <TrendChart
            data={chartData}
            series={[{ key: 'value', label: goal.measure || 'Recorded value', color: '#3F6386' }]}
            refLines={[
              ...(goal.target !== null ? [{ y: goal.target, label: `Target ${goal.target}`, color: '#78947E' }] : []),
              ...(goal.baseline !== null ? [{ y: goal.baseline, label: `Baseline ${goal.baseline}`, color: '#9AA3AA' }] : []),
            ]}
            height={200}
          />
        </div>
      )}

      {sorted.length > 0 && (
        <div className="mt-4 overflow-x-auto rounded-md border border-line">
          <table className="table-base">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col" className="text-right">
                  Value
                </th>
                <th scope="col">Note</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p) => (
                <tr key={p.id}>
                  <td className="whitespace-nowrap">{fmt(p.date)}</td>
                  <td className="text-right tabular-nums">{p.value ?? <span className="text-muted">—</span>}</td>
                  <td className="text-[13px] text-soft">{p.note || <span className="text-muted">—</span>}</td>
                  <td className="text-right whitespace-nowrap">
                    <IconButton icon={Pencil} label={`Edit entry from ${fmt(p.date)}`} onClick={() => onEditEntry(p)} />
                    <IconButton icon={Trash2} label={`Delete entry from ${fmt(p.date)}`} onClick={() => onDeleteEntry(p)} className="hover:text-danger" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: number | string | null }) {
  return (
    <div className="rounded-md bg-surface-2 px-3 py-2">
      <p className="text-[11.5px] font-medium tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-0.5 text-[15px] font-semibold text-heading tabular-nums">{value ?? <span className="font-normal text-muted">—</span>}</p>
    </div>
  );
}

function ProgressModal({
  goal,
  entry,
  onClose,
  onSave,
}: {
  goal: PlanGoal;
  entry?: GoalProgress;
  onClose: () => void;
  onSave: (e: GoalProgress, status?: PlanGoal['status']) => Promise<void>;
}) {
  const [date, setDate] = useState(entry?.date ?? todayISO());
  const [value, setValue] = useState<number | null>(entry?.value ?? null);
  const [note, setNote] = useState(entry?.note ?? '');
  const [status, setStatus] = useState<PlanGoal['status']>(goal.status);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const ids = { date: useFieldId('pr-date'), value: useFieldId('pr-val'), note: useFieldId('pr-note'), status: useFieldId('pr-st') };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidISODate(date)) return setError('Enter a valid date.');
    if (value === null && !note.trim()) return setError('Enter a value or a note.');
    setSaving(true);
    try {
      await onSave({ id: entry?.id ?? newId(), date, value, note: note.trim() || undefined }, status !== goal.status ? status : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={entry ? 'Edit progress entry' : 'Record goal progress'}
      description={goal.description}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="progress-form" disabled={saving}>
            Save
          </Button>
        </>
      }
    >
      <form id="progress-form" onSubmit={submit} noValidate className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" required htmlFor={ids.date}>
            <Input id={ids.date} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Value" htmlFor={ids.value} hint={goal.measure || (goal.target !== null ? `Target ${goal.target}` : undefined)}>
            <NumberInput id={ids.value} value={value} onChange={setValue} min={-1e9} />
          </Field>
        </div>
        <Field label="Note" htmlFor={ids.note}>
          <Input id={ids.note} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional observation" />
        </Field>
        <Field label="Goal status" htmlFor={ids.status}>
          <Select id={ids.status} value={status} onChange={(e) => setStatus(e.target.value as PlanGoal['status'])}>
            {Object.entries(GOAL_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        {error && (
          <p className="text-[12.5px] text-danger" role="alert">
            {error}
          </p>
        )}
        <p className="text-[12px] text-muted">Record the value you measured. Leave the value blank to save an observation note only.</p>
      </form>
    </Modal>
  );
}

interface TimelineItem {
  date: string;
  kind: 'start' | 'progress' | 'session' | 'review' | 'target' | 'today';
  title: string;
  detail?: string;
}

function Timeline({ plan, sessions }: { plan: InterventionPlan; sessions: SessionLog[] }) {
  const { fmt } = useSettings();
  const today = todayISO();
  const items = useMemo(() => {
    const out: TimelineItem[] = [{ date: plan.startDate, kind: 'start', title: 'Plan started', detail: plan.targetSkill || undefined }];
    plan.goals.forEach((g, i) => {
      for (const p of g.progress) {
        out.push({ date: p.date, kind: 'progress', title: `Goal ${i + 1} progress${p.value !== null ? `: ${p.value}` : ''}`, detail: p.note || g.description });
      }
      if (g.targetDate) out.push({ date: g.targetDate, kind: 'target', title: `Goal ${i + 1} target date`, detail: g.description });
    });
    for (const s of sessions) {
      out.push({
        date: s.date,
        kind: 'session',
        title: s.attendance === 'absent' ? 'Session (absent)' : `Session${s.durationMinutes ? ` · ${s.durationMinutes} min` : ''}`,
        detail: [s.skill, s.performance].filter(Boolean).join(' · ') || undefined,
      });
    }
    if (plan.reviewDate) out.push({ date: plan.reviewDate, kind: 'review', title: 'Plan review date' });
    out.push({ date: today, kind: 'today', title: 'Today' });
    const order: Record<TimelineItem['kind'], number> = { start: 0, session: 1, progress: 2, target: 3, review: 4, today: 5 };
    return out.sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind]);
  }, [plan, sessions, today]);

  const icon = {
    start: Flag,
    progress: LineIcon,
    session: CalendarCheck2,
    review: CircleDot,
    target: Target,
    today: CircleDot,
  };

  return (
    <ol className="relative space-y-0">
      {items.map((it, i) => {
        const Icon = icon[it.kind];
        const future = it.date > today;
        if (it.kind === 'today') {
          return (
            <li key={`today-${i}`} className="relative flex items-center gap-2 py-2" aria-label="Today">
              <span className="h-px flex-1 bg-blue/50" />
              <span className="text-[11.5px] font-semibold tracking-wide text-blue-ink uppercase">Today · {fmt(today)}</span>
              <span className="h-px flex-1 bg-blue/50" />
            </li>
          );
        }
        return (
          <li key={`${it.kind}-${it.date}-${i}`} className={cx('relative flex gap-3 pb-4', future && 'opacity-70')}>
            {i < items.length - 1 && <span className="absolute top-7 bottom-0 left-[13px] w-px bg-line" aria-hidden />}
            <span
              className={cx(
                'relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border',
                future ? 'border-dashed border-line-strong bg-surface text-muted' : it.kind === 'progress' ? 'border-sage/40 bg-sage-soft text-sage-ink' : 'border-line bg-surface-3 text-soft',
              )}
            >
              <Icon size={13} aria-hidden />
            </span>
            <div className="min-w-0 pt-0.5">
              <p className="text-[13px] font-medium text-heading">
                {it.title}
                {future && <span className="ml-1.5 text-[11px] font-normal text-muted">(upcoming)</span>}
              </p>
              <p className="text-[12px] text-muted">{fmt(it.date)}</p>
              {it.detail && <p className="mt-0.5 text-[12.5px] text-soft">{it.detail}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
