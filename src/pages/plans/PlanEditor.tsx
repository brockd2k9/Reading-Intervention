import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowUp, Plus, Target, Trash2 } from 'lucide-react';
import { db, newId } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import { useSkillCatalog, useStudentMap, useStudents, useTemplates } from '../../app/data';
import { navigate } from '../../app/router';
import { Button, Card, EmptyState, Field, IconButton, Input, Notice, PageHeader, Select, Spinner, Textarea, useFieldId } from '../../components/ui';
import { NumberInput, StudentSelect } from '../../components/domain';
import { savePlan } from '../../lib/repo';
import { fullName } from '../../lib/insights';
import { GOAL_STATUS_LABELS, PLAN_STATUS_LABELS } from '../../lib/defaults';
import { addDays, isValidISODate, todayISO } from '../../lib/dates';
import type { GoalStatus, InterventionPlan, PlanGoal, PlanStatus } from '../../lib/types';
import { DURATION_SUGGESTIONS, FREQUENCY_SUGGESTIONS, MONITORING_SUGGESTIONS } from './planUtils';

type Draft = Omit<InterventionPlan, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

function blankGoal(): PlanGoal {
  return { id: newId(), description: '', measure: '', baseline: null, target: null, targetDate: '', status: 'in-progress', progress: [] };
}

function blank(studentId = ''): Draft {
  const start = todayISO();
  return {
    studentId,
    title: '',
    startDate: start,
    reviewDate: addDays(start, 42),
    targetSkill: '',
    baselineAssessmentId: '',
    baselineSummary: '',
    strategy: '',
    frequency: '',
    duration: '',
    monitoringMethod: '',
    notes: '',
    status: 'active',
    goals: [blankGoal()],
  };
}

export function PlanEditor({ id, query }: { id?: string; query: URLSearchParams }) {
  const { fmt } = useSettings();
  const { toast } = useUi();
  const existing = useLiveQuery(async () => (id ? ((await db.plans.get(id)) ?? null) : null), [id]);
  const students = useStudents() ?? [];
  const studentMap = useStudentMap();
  const templates = useTemplates();
  const catalog = useSkillCatalog();
  const [draft, setDraft] = useState<Draft | null>(id ? null : blank(query.get('student') ?? ''));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const assessments = useLiveQuery(() => (draft?.studentId ? db.assessments.where('studentId').equals(draft.studentId).toArray() : []), [draft?.studentId]) ?? [];
  const f = {
    student: useFieldId('p-st'),
    title: useFieldId('p-title'),
    start: useFieldId('p-start'),
    review: useFieldId('p-review'),
    status: useFieldId('p-status'),
    skill: useFieldId('p-skill'),
    baseline: useFieldId('p-base'),
    baseSum: useFieldId('p-basesum'),
    strategy: useFieldId('p-strat'),
    freq: useFieldId('p-freq'),
    dur: useFieldId('p-dur'),
    mon: useFieldId('p-mon'),
    notes: useFieldId('p-notes'),
    list: useFieldId('p-list'),
  };

  useEffect(() => {
    if (id && existing && !draft) setDraft({ ...existing, goals: existing.goals.map((g) => ({ ...g, progress: [...g.progress] })) });
  }, [id, existing, draft]);

  const studentOptions = useMemo(() => {
    const list = [...students];
    if (draft?.studentId && !list.some((s) => s.id === draft.studentId)) {
      const s = studentMap.get(draft.studentId);
      if (s) list.unshift(s);
    }
    return list;
  }, [students, studentMap, draft?.studentId]);

  const skillSuggestions = useMemo(() => [...catalog.categories.map((c) => c.name), ...catalog.skills.map((s) => s.name)], [catalog]);

  if (id && existing === undefined) return <Spinner />;
  if (id && existing === null) {
    return (
      <div className="card">
        <EmptyState icon={Target} title="Plan not found" action={<Button onClick={() => navigate('/plans')}>Back to plans</Button>}>
          This plan may have been deleted.
        </EmptyState>
      </div>
    );
  }
  if (!draft) return <Spinner />;

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const setGoal = (i: number, patch: Partial<PlanGoal>) => set('goals', draft.goals.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  const moveGoal = (i: number, dir: -1 | 1) => {
    const goals = [...draft.goals];
    const j = i + dir;
    if (j < 0 || j >= goals.length) return;
    [goals[i], goals[j]] = [goals[j], goals[i]];
    set('goals', goals);
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!draft.studentId) e.studentId = 'Choose a student.';
    if (!draft.title.trim()) e.title = 'Enter a plan title.';
    if (!isValidISODate(draft.startDate)) e.startDate = 'Enter a valid start date.';
    if (draft.reviewDate) {
      if (!isValidISODate(draft.reviewDate)) e.reviewDate = 'Enter a valid review date.';
      else if (isValidISODate(draft.startDate) && draft.reviewDate < draft.startDate) e.reviewDate = 'The review date cannot be before the start date.';
    }
    draft.goals.forEach((g, i) => {
      const touched = g.description.trim() || g.measure?.trim() || g.baseline !== null || g.target !== null || g.targetDate || g.progress.length;
      if (touched && !g.description.trim()) e[`goal-${i}`] = 'Describe this goal or remove it.';
      if (g.targetDate && !isValidISODate(g.targetDate)) e[`goal-${i}`] = 'Enter a valid target date.';
    });
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!validate()) {
      window.setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')?.scrollIntoView({ block: 'center' }), 20);
      return;
    }
    setSaving(true);
    try {
      const goals = draft.goals
        .filter((g) => g.description.trim())
        .map((g) => ({ ...g, description: g.description.trim(), measure: g.measure?.trim() || undefined, targetDate: g.targetDate || undefined }));
      const saved = await savePlan({
        ...draft,
        title: draft.title.trim(),
        targetSkill: draft.targetSkill.trim(),
        strategy: draft.strategy.trim(),
        frequency: draft.frequency.trim(),
        duration: draft.duration.trim(),
        monitoringMethod: draft.monitoringMethod.trim(),
        reviewDate: draft.reviewDate || undefined,
        baselineAssessmentId: draft.baselineAssessmentId || undefined,
        baselineSummary: draft.baselineSummary?.trim() || undefined,
        notes: draft.notes?.trim() || undefined,
        goals,
      });
      toast(id ? 'Plan updated' : 'Intervention plan created');
      navigate(`/plans/${saved.id}`, { replace: true });
    } catch (err) {
      toast(`Could not save the plan: ${err instanceof Error ? err.message : String(err)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const templateName = (tid: string) => templates.find((t) => t.id === tid)?.name ?? 'Assessment';
  const sortedAssessments = [...assessments].sort((a, b) => b.date.localeCompare(a.date));
  const cancelHref = id ? `/plans/${id}` : '/plans';

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader
        crumbs={[{ label: 'Intervention Plans', href: '#/plans' }, ...(id ? [{ label: existing?.title ?? 'Plan', href: `#/plans/${id}` }] : []), { label: id ? 'Edit' : 'New plan' }]}
        title={id ? 'Edit intervention plan' : 'Create intervention plan'}
        description="Record the plan you have decided on. Required fields are marked with an asterisk."
        actions={
          <>
            <Button onClick={() => navigate(cancelHref)}>Cancel</Button>
            <Button variant="primary" type="submit" disabled={saving}>
              {id ? 'Save changes' : 'Create plan'}
            </Button>
          </>
        }
      />

      <div className="space-y-5">
        <Card title="Plan overview">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Student" required htmlFor={f.student} error={errors.studentId}>
              <StudentSelect id={f.student} students={studentOptions} value={draft.studentId} onChange={(v) => setDraft((d) => (d ? { ...d, studentId: v, baselineAssessmentId: '' } : d))} invalid={!!errors.studentId} />
            </Field>
            <Field label="Plan title" required htmlFor={f.title} error={errors.title}>
              <Input id={f.title} value={draft.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Short vowel decoding support" aria-invalid={!!errors.title || undefined} autoComplete="off" />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Start date" required htmlFor={f.start} error={errors.startDate}>
                <Input id={f.start} type="date" value={draft.startDate} onChange={(e) => set('startDate', e.target.value)} aria-invalid={!!errors.startDate || undefined} />
              </Field>
              <Field label="Review date" htmlFor={f.review} error={errors.reviewDate}>
                <Input id={f.review} type="date" value={draft.reviewDate ?? ''} min={draft.startDate} onChange={(e) => set('reviewDate', e.target.value)} aria-invalid={!!errors.reviewDate || undefined} />
              </Field>
            </div>
            <Field label="Status" htmlFor={f.status}>
              <Select id={f.status} value={draft.status} onChange={(e) => set('status', e.target.value as PlanStatus)}>
                {Object.entries(PLAN_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Target skill" htmlFor={f.skill} className="md:col-span-2">
              <Input id={f.skill} list={`${f.list}-skill`} value={draft.targetSkill} onChange={(e) => set('targetSkill', e.target.value)} placeholder="e.g. Short vowels" autoComplete="off" />
            </Field>
          </div>
        </Card>

        <Card title="Baseline" description="Where the student started. Link a recorded assessment and/or summarize the baseline in your own words.">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Baseline assessment" htmlFor={f.baseline} hint={draft.studentId && !assessments.length ? 'No assessments recorded for this student yet.' : 'Optional'}>
              <Select id={f.baseline} value={draft.baselineAssessmentId ?? ''} onChange={(e) => set('baselineAssessmentId', e.target.value)} disabled={!draft.studentId}>
                <option value="">{draft.studentId ? 'None selected' : 'Choose a student first'}</option>
                {sortedAssessments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {fmt(a.date)} · {templateName(a.templateId)}
                    {a.assessmentType ? ` (${a.assessmentType})` : ''}
                    {a.fluency?.wcpm != null ? ` · ${a.fluency.wcpm} WCPM` : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Baseline summary" htmlFor={f.baseSum}>
              <Textarea id={f.baseSum} rows={2} value={draft.baselineSummary ?? ''} onChange={(e) => set('baselineSummary', e.target.value)} placeholder="e.g. Read 6 of 20 CVC words correctly" />
            </Field>
          </div>
        </Card>

        <Card title="Intervention approach">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Intervention strategy" htmlFor={f.strategy} className="md:col-span-2">
              <Textarea id={f.strategy} rows={2} value={draft.strategy} onChange={(e) => set('strategy', e.target.value)} placeholder="Describe the approach or program you will use" />
            </Field>
            <Field label="Frequency" htmlFor={f.freq}>
              <Input id={f.freq} list={`${f.list}-freq`} value={draft.frequency} onChange={(e) => set('frequency', e.target.value)} placeholder="e.g. 3 times per week" autoComplete="off" />
            </Field>
            <Field label="Duration" htmlFor={f.dur}>
              <Input id={f.dur} list={`${f.list}-dur`} value={draft.duration} onChange={(e) => set('duration', e.target.value)} placeholder="e.g. 30 minutes per session, 8 weeks" autoComplete="off" />
            </Field>
            <Field label="Progress monitoring method" htmlFor={f.mon} className="md:col-span-2">
              <Input id={f.mon} list={`${f.list}-mon`} value={draft.monitoringMethod} onChange={(e) => set('monitoringMethod', e.target.value)} placeholder="How and how often you will check progress" autoComplete="off" />
            </Field>
            <Field label="Teacher notes" htmlFor={f.notes} className="md:col-span-2">
              <Textarea id={f.notes} rows={3} value={draft.notes ?? ''} onChange={(e) => set('notes', e.target.value)} />
            </Field>
          </div>
        </Card>

        <Card
          title="Goals"
          description="Add one or more measurable goals. Numeric baseline and target values allow progress charts."
          actions={
            <Button size="sm" icon={Plus} onClick={() => set('goals', [...draft.goals, blankGoal()])}>
              Add goal
            </Button>
          }
        >
          {draft.goals.length === 0 ? (
            <p className="text-[13px] text-muted">No goals yet. Plans can be saved without goals, but goals make progress easier to monitor.</p>
          ) : (
            <ol className="space-y-4">
              {draft.goals.map((g, i) => (
                <GoalEditor
                  key={g.id}
                  index={i}
                  goal={g}
                  count={draft.goals.length}
                  error={errors[`goal-${i}`]}
                  onChange={(patch) => setGoal(i, patch)}
                  onMove={(dir) => moveGoal(i, dir)}
                  onRemove={() => set('goals', draft.goals.filter((_, j) => j !== i))}
                />
              ))}
            </ol>
          )}
        </Card>

        {id && existing && existing.studentId !== draft.studentId && (
          <Notice tone="amber">You changed the student for this plan. Goal progress already recorded will move with the plan to {fullName(studentMap.get(draft.studentId))}.</Notice>
        )}

        <div className="flex justify-end gap-2">
          <Button onClick={() => navigate(cancelHref)}>Cancel</Button>
          <Button variant="primary" type="submit" disabled={saving}>
            {id ? 'Save changes' : 'Create plan'}
          </Button>
        </div>
      </div>

      <datalist id={`${f.list}-skill`}>
        {skillSuggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <datalist id={`${f.list}-freq`}>
        {FREQUENCY_SUGGESTIONS.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <datalist id={`${f.list}-dur`}>
        {DURATION_SUGGESTIONS.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <datalist id={`${f.list}-mon`}>
        {MONITORING_SUGGESTIONS.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </form>
  );
}

function GoalEditor({
  goal,
  index,
  count,
  error,
  onChange,
  onMove,
  onRemove,
}: {
  goal: PlanGoal;
  index: number;
  count: number;
  error?: string;
  onChange: (patch: Partial<PlanGoal>) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const ids = {
    desc: useFieldId('g-desc'),
    measure: useFieldId('g-measure'),
    base: useFieldId('g-base'),
    target: useFieldId('g-target'),
    date: useFieldId('g-date'),
    status: useFieldId('g-status'),
  };
  return (
    <li className="rounded-md border border-line bg-surface-2 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-heading">Goal {index + 1}</p>
        <div className="flex items-center">
          {goal.progress.length > 0 && <span className="mr-2 text-[12px] text-muted">{goal.progress.length} progress entries kept</span>}
          <IconButton icon={ArrowUp} label={`Move goal ${index + 1} up`} onClick={() => onMove(-1)} disabled={index === 0} />
          <IconButton icon={ArrowDown} label={`Move goal ${index + 1} down`} onClick={() => onMove(1)} disabled={index === count - 1} />
          <IconButton icon={Trash2} label={`Remove goal ${index + 1}`} onClick={onRemove} className="hover:text-danger" />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-6">
        <Field label="Goal description" htmlFor={ids.desc} error={error} className="md:col-span-6">
          <Input id={ids.desc} value={goal.description} onChange={(e) => onChange({ description: e.target.value })} placeholder="e.g. Read CVC words with short vowels accurately" aria-invalid={!!error || undefined} />
        </Field>
        <Field label="Measure" htmlFor={ids.measure} hint="What the numbers represent" className="md:col-span-3">
          <Input id={ids.measure} value={goal.measure ?? ''} onChange={(e) => onChange({ measure: e.target.value })} placeholder="e.g. Words correct out of 20" />
        </Field>
        <Field label="Baseline" htmlFor={ids.base} className="md:col-span-1">
          <NumberInput id={ids.base} value={goal.baseline} onChange={(v) => onChange({ baseline: v })} min={-1e9} />
        </Field>
        <Field label="Target" htmlFor={ids.target} className="md:col-span-1">
          <NumberInput id={ids.target} value={goal.target} onChange={(v) => onChange({ target: v })} min={-1e9} />
        </Field>
        <Field label="Status" htmlFor={ids.status} className="md:col-span-1">
          <Select id={ids.status} value={goal.status} onChange={(e) => onChange({ status: e.target.value as GoalStatus })}>
            {Object.entries(GOAL_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Target date" htmlFor={ids.date} className="md:col-span-2">
          <Input id={ids.date} type="date" value={goal.targetDate ?? ''} onChange={(e) => onChange({ targetDate: e.target.value })} />
        </Field>
      </div>
    </li>
  );
}
