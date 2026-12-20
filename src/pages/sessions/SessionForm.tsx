import { useLayoutEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import { useSkillCatalog, useStudents, useStudentMap } from '../../app/data';
import { Button, Checkbox, Field, Input, Modal, Textarea, cx, useFieldId } from '../../components/ui';
import { NumberInput, StudentSelect } from '../../components/domain';
import { saveGroupSession, saveSession } from '../../lib/repo';
import { fullName } from '../../lib/insights';
import { isValidISODate, todayISO } from '../../lib/dates';
import type { ReadingGroup, SessionLog } from '../../lib/types';

const DURATION_KEY = 'rim.lastSessionDuration';
const QUICK_DURATIONS = [15, 20, 30, 45];

function lastDuration(): number | null {
  try {
    const v = Number(localStorage.getItem(DURATION_KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

function rememberDuration(n: number | null) {
  try {
    if (n && n > 0) localStorage.setItem(DURATION_KEY, String(n));
  } catch {
    /* ignore */
  }
}

/** Suggestions for skill/activity/strategy fields from recent sessions plus the skill catalog. */
export function useSessionSuggestions() {
  const catalog = useSkillCatalog();
  const recent = useLiveQuery(() => db.sessions.orderBy('date').reverse().limit(300).toArray(), []) ?? [];
  return useMemo(() => {
    const uniq = (vals: (string | undefined)[]) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const v of vals) {
        const t = v?.trim();
        if (t && !seen.has(t.toLowerCase())) {
          seen.add(t.toLowerCase());
          out.push(t);
        }
      }
      return out;
    };
    return {
      skills: uniq([...recent.map((s) => s.skill), ...catalog.categories.map((c) => c.name), ...catalog.skills.map((s) => s.name)]),
      activities: uniq(recent.map((s) => s.activity)),
      strategies: uniq(recent.map((s) => s.strategy)),
    };
  }, [recent, catalog]);
}

function DurationPicker({ id, value, onChange }: { id: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {QUICK_DURATIONS.map((d) => (
        <button
          key={d}
          type="button"
          onClick={() => onChange(d)}
          aria-pressed={value === d}
          className={cx(
            'h-9 rounded-md border px-2.5 text-[13px] font-medium tabular-nums transition-colors',
            value === d ? 'border-primary bg-primary text-primary-fg' : 'border-line-strong bg-surface text-soft hover:bg-surface-3',
          )}
        >
          {d}
        </button>
      ))}
      <NumberInput id={id} value={value} onChange={onChange} min={0} step={1} className="w-20" ariaLabel="Duration in minutes" placeholder="min" />
      <span className="text-[12.5px] text-muted">minutes</span>
    </div>
  );
}

function PerformanceChips({ value, onChange, labels, name }: { value: string; onChange: (v: string) => void; labels: string[]; name: string }) {
  return (
    <div role="radiogroup" aria-label={name} className="flex flex-wrap gap-1.5">
      {labels.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={value === l}
          onClick={() => onChange(value === l ? '' : l)}
          className={cx(
            'rounded-md border px-2.5 py-1.5 text-[12.5px] font-medium transition-colors',
            value === l ? 'border-sage bg-sage-soft text-sage-ink' : 'border-line-strong bg-surface text-soft hover:bg-surface-3',
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

interface Draft {
  studentId: string;
  date: string;
  startTime: string;
  durationMinutes: number | null;
  skill: string;
  activity: string;
  strategy: string;
  performance: string;
  notes: string;
  nextSteps: string;
  planId: string;
  groupId: string;
}

export function SessionFormModal({
  open,
  onClose,
  session,
  defaults,
}: {
  open: boolean;
  onClose: () => void;
  session?: SessionLog | null;
  defaults?: { studentId?: string; groupId?: string; planId?: string };
}) {
  const { scale } = useSettings();
  const { toast } = useUi();
  const students = useStudents() ?? [];
  const studentMap = useStudentMap();
  const sugg = useSessionSuggestions();
  const plans = useLiveQuery(() => db.plans.toArray(), []) ?? [];
  const [draft, setDraft] = useState<Draft>(() => blank());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [another, setAnother] = useState(false);
  const [saving, setSaving] = useState(false);
  const ids = {
    student: useFieldId('s-student'),
    date: useFieldId('s-date'),
    time: useFieldId('s-time'),
    dur: useFieldId('s-dur'),
    skill: useFieldId('s-skill'),
    activity: useFieldId('s-act'),
    strategy: useFieldId('s-strat'),
    notes: useFieldId('s-notes'),
    next: useFieldId('s-next'),
    plan: useFieldId('s-plan'),
    lists: useFieldId('s-list'),
  };

  function blank(): Draft {
    return {
      studentId: defaults?.studentId ?? '',
      date: todayISO(),
      startTime: '',
      durationMinutes: lastDuration() ?? 30,
      skill: '',
      activity: '',
      strategy: '',
      performance: '',
      notes: '',
      nextSteps: '',
      planId: defaults?.planId ?? '',
      groupId: defaults?.groupId ?? '',
    };
  }

  useLayoutEffect(() => {
    if (!open) return;
    setErrors({});
    if (session) {
      setDraft({
        studentId: session.studentId,
        date: session.date,
        startTime: session.startTime ?? '',
        durationMinutes: session.durationMinutes,
        skill: session.skill ?? '',
        activity: session.activity ?? '',
        strategy: session.strategy ?? '',
        performance: session.performance ?? '',
        notes: session.notes ?? '',
        nextSteps: session.nextSteps ?? '',
        planId: session.planId ?? '',
        groupId: session.groupId ?? '',
      });
    } else setDraft(blank());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, session]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  // Include the session's student even if archived when editing.
  const studentOptions = useMemo(() => {
    const list = [...students];
    if (draft.studentId && !list.some((s) => s.id === draft.studentId)) {
      const s = studentMap.get(draft.studentId);
      if (s) list.unshift(s);
    }
    return list;
  }, [students, studentMap, draft.studentId]);

  const studentPlans = plans.filter(
    (p) => p.studentId === draft.studentId && (p.status === 'active' || p.status === 'planned' || p.id === draft.planId),
  );

  const validate = () => {
    const e: Record<string, string> = {};
    if (!draft.studentId) e.studentId = 'Choose a student.';
    if (!isValidISODate(draft.date)) e.date = 'Enter a valid date.';
    if (draft.durationMinutes !== null && (draft.durationMinutes < 0 || draft.durationMinutes > 600)) e.duration = 'Enter a duration between 0 and 600 minutes.';
    if (!draft.skill.trim() && !draft.activity.trim()) e.skill = 'Enter the skill practiced or the activity.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async () => {
    if (saving || !validate()) return;
    setSaving(true);
    try {
      await saveSession({
        id: session?.id,
        studentId: draft.studentId,
        date: draft.date,
        startTime: draft.startTime || undefined,
        durationMinutes: draft.durationMinutes,
        skill: draft.skill.trim(),
        activity: draft.activity.trim(),
        strategy: draft.strategy.trim() || undefined,
        performance: draft.performance || undefined,
        notes: draft.notes.trim() || undefined,
        nextSteps: draft.nextSteps.trim() || undefined,
        planId: draft.planId || undefined,
        groupId: draft.groupId || undefined,
        groupSessionId: session?.groupSessionId,
        attendance: session?.attendance,
        isSample: session?.isSample,
      });
      rememberDuration(draft.durationMinutes);
      const name = fullName(studentMap.get(draft.studentId));
      toast(session ? 'Session updated' : `Session logged for ${name}`);
      if (!session && another) {
        // Keep date, duration, skill, activity and strategy for the next student.
        setDraft((d) => ({ ...d, studentId: '', performance: '', notes: '', nextSteps: '', planId: '' }));
        setErrors({});
        window.setTimeout(() => document.getElementById(ids.student)?.focus(), 30);
      } else onClose();
    } catch (err) {
      toast(`Could not save the session: ${err instanceof Error ? err.message : String(err)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    save();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      save();
    }
  };

  const perfLabels = scale('session').labels;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={session ? 'Edit session' : 'Log intervention session'}
      description={session ? 'Correct any details of this session record.' : 'Only the student, date and skill or activity are required. Press Ctrl+Enter to save.'}
      footer={
        <>
          {!session && (
            <div className="mr-auto">
              <Checkbox checked={another} onChange={setAnother} label="Log another after saving" />
            </div>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="session-form" disabled={saving}>
            {session ? 'Save changes' : 'Save session'}
          </Button>
        </>
      }
    >
      <form id="session-form" onSubmit={onSubmit} onKeyDown={onKeyDown} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_170px_130px]">
          <Field label="Student" required htmlFor={ids.student} error={errors.studentId}>
            <StudentSelect id={ids.student} students={studentOptions} value={draft.studentId} onChange={(v) => setDraft((d) => ({ ...d, studentId: v, planId: '' }))} invalid={!!errors.studentId} />
          </Field>
          <Field label="Date" required htmlFor={ids.date} error={errors.date}>
            <Input id={ids.date} type="date" value={draft.date} onChange={(e) => set('date', e.target.value)} aria-invalid={!!errors.date || undefined} />
          </Field>
          <Field label="Start time" htmlFor={ids.time} hint="Optional">
            <Input id={ids.time} type="time" value={draft.startTime} onChange={(e) => set('startTime', e.target.value)} />
          </Field>
        </div>

        <Field label="Duration" htmlFor={ids.dur} error={errors.duration}>
          <DurationPicker id={ids.dur} value={draft.durationMinutes} onChange={(v) => set('durationMinutes', v)} />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Skill practiced" htmlFor={ids.skill} error={errors.skill}>
            <Input id={ids.skill} list={`${ids.lists}-skill`} value={draft.skill} onChange={(e) => set('skill', e.target.value)} placeholder="e.g. Short vowels" aria-invalid={!!errors.skill || undefined} autoComplete="off" />
          </Field>
          <Field label="Activity" htmlFor={ids.activity}>
            <Input id={ids.activity} list={`${ids.lists}-act`} value={draft.activity} onChange={(e) => set('activity', e.target.value)} placeholder="e.g. Word building with letter tiles" autoComplete="off" />
          </Field>
          <Field label="Intervention strategy" htmlFor={ids.strategy} hint="Optional">
            <Input id={ids.strategy} list={`${ids.lists}-strat`} value={draft.strategy} onChange={(e) => set('strategy', e.target.value)} autoComplete="off" />
          </Field>
          <Field label="Linked plan" htmlFor={ids.plan} hint="Optional">
            <select id={ids.plan} className="input" value={draft.planId} onChange={(e) => set('planId', e.target.value)} disabled={!draft.studentId}>
              <option value="">{draft.studentId ? (studentPlans.length ? 'No plan' : 'No active plans for this student') : 'Choose a student first'}</option>
              {studentPlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <datalist id={`${ids.lists}-skill`}>
          {sugg.skills.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <datalist id={`${ids.lists}-act`}>
          {sugg.activities.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <datalist id={`${ids.lists}-strat`}>
          {sugg.strategies.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>

        <div>
          <p className="label">Performance</p>
          <PerformanceChips name="Performance" labels={perfLabels} value={draft.performance} onChange={(v) => set('performance', v)} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Notes" htmlFor={ids.notes}>
            <Textarea id={ids.notes} rows={2} value={draft.notes} onChange={(e) => set('notes', e.target.value)} />
          </Field>
          <Field label="Next steps" htmlFor={ids.next}>
            <Textarea id={ids.next} rows={2} value={draft.nextSteps} onChange={(e) => set('nextSteps', e.target.value)} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

interface MemberEntry {
  studentId: string;
  attendance: 'present' | 'absent';
  performance: string;
  notes: string;
}

export function GroupSessionModal({ open, onClose, group }: { open: boolean; onClose: () => void; group: ReadingGroup }) {
  const { scale } = useSettings();
  const { toast } = useUi();
  const studentMap = useStudentMap();
  const sugg = useSessionSuggestions();
  const [date, setDate] = useState(todayISO());
  const [startTime, setStartTime] = useState('');
  const [duration, setDuration] = useState<number | null>(group.durationMinutes ?? 30);
  const [skill, setSkill] = useState('');
  const [activity, setActivity] = useState('');
  const [strategy, setStrategy] = useState('');
  const [notes, setNotes] = useState('');
  const [nextSteps, setNextSteps] = useState('');
  const [members, setMembers] = useState<MemberEntry[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const ids = {
    date: useFieldId('g-date'),
    time: useFieldId('g-time'),
    dur: useFieldId('g-dur'),
    skill: useFieldId('g-skill'),
    act: useFieldId('g-act'),
    strat: useFieldId('g-strat'),
    notes: useFieldId('g-notes'),
    next: useFieldId('g-next'),
    lists: useFieldId('g-list'),
  };

  useLayoutEffect(() => {
    if (!open) return;
    setDate(todayISO());
    setStartTime('');
    setDuration(group.durationMinutes ?? lastDuration() ?? 30);
    setSkill(group.targetSkills[0] ?? '');
    setActivity('');
    setStrategy('');
    setNotes('');
    setNextSteps('');
    setErrors({});
    setMembers(
      group.studentIds
        .filter((id) => studentMap.get(id)?.status === 'active')
        .map((studentId) => ({ studentId, attendance: 'present', performance: '', notes: '' })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, group.id]);

  const update = (i: number, patch: Partial<MemberEntry>) => setMembers((m) => m.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const save = async () => {
    const e: Record<string, string> = {};
    if (!isValidISODate(date)) e.date = 'Enter a valid date.';
    if (!skill.trim() && !activity.trim()) e.skill = 'Enter the skill practiced or the activity.';
    if (!members.length) e.members = 'This group has no active members.';
    setErrors(e);
    if (Object.keys(e).length || saving) return;
    setSaving(true);
    try {
      await saveGroupSession(
        {
          date,
          startTime: startTime || undefined,
          durationMinutes: duration,
          skill: skill.trim(),
          activity: activity.trim(),
          strategy: strategy.trim() || undefined,
          notes: notes.trim() || undefined,
          nextSteps: nextSteps.trim() || undefined,
          groupId: group.id,
        },
        members.map((m) => ({ studentId: m.studentId, attendance: m.attendance, performance: m.performance || undefined, notes: m.notes.trim() || undefined })),
      );
      rememberDuration(duration);
      const present = members.filter((m) => m.attendance === 'present').length;
      toast(`Group session logged (${present} of ${members.length} present)`);
      onClose();
    } catch (err) {
      toast(`Could not save the group session: ${err instanceof Error ? err.message : String(err)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const perfLabels = scale('session').labels;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={`Record group session: ${group.name}`}
      description="Shared details are recorded once. Each present student receives their own session record."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={saving}>
            Save group session
          </Button>
        </>
      }
    >
      <div
        className="space-y-4"
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            save();
          }
        }}
      >
        <div className="grid gap-4 sm:grid-cols-[170px_130px_1fr]">
          <Field label="Date" required htmlFor={ids.date} error={errors.date}>
            <Input id={ids.date} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Start time" htmlFor={ids.time} hint="Optional">
            <Input id={ids.time} type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </Field>
          <Field label="Duration" htmlFor={ids.dur}>
            <DurationPicker id={ids.dur} value={duration} onChange={setDuration} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Skill practiced" htmlFor={ids.skill} error={errors.skill}>
            <Input id={ids.skill} list={`${ids.lists}-skill`} value={skill} onChange={(e) => setSkill(e.target.value)} autoComplete="off" />
          </Field>
          <Field label="Activity" htmlFor={ids.act}>
            <Input id={ids.act} list={`${ids.lists}-act`} value={activity} onChange={(e) => setActivity(e.target.value)} autoComplete="off" />
          </Field>
          <Field label="Intervention strategy" htmlFor={ids.strat}>
            <Input id={ids.strat} list={`${ids.lists}-strat`} value={strategy} onChange={(e) => setStrategy(e.target.value)} autoComplete="off" />
          </Field>
        </div>
        <datalist id={`${ids.lists}-skill`}>
          {[...group.targetSkills, ...sugg.skills].map((s, i) => (
            <option key={s + i} value={s} />
          ))}
        </datalist>
        <datalist id={`${ids.lists}-act`}>
          {sugg.activities.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <datalist id={`${ids.lists}-strat`}>
          {sugg.strategies.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>

        <div>
          <p className="label">Attendance and performance</p>
          {errors.members && (
            <p className="mb-2 text-[12.5px] text-danger" role="alert">
              {errors.members}
            </p>
          )}
          <div className="divide-y divide-line rounded-md border border-line">
            {members.map((m, i) => {
              const s = studentMap.get(m.studentId);
              const absent = m.attendance === 'absent';
              return (
                <div key={m.studentId} className={cx('grid gap-2 px-3 py-3 lg:grid-cols-[180px_auto_1fr] lg:items-start', absent && 'bg-surface-2')}>
                  <div className="flex items-center justify-between gap-2 lg:block">
                    <p className="font-medium text-heading">{fullName(s)}</p>
                    <div role="radiogroup" aria-label={`Attendance for ${fullName(s)}`} className="mt-1 inline-flex rounded-md border border-line-strong p-0.5 text-[12px]">
                      {(['present', 'absent'] as const).map((a) => (
                        <button
                          key={a}
                          type="button"
                          role="radio"
                          aria-checked={m.attendance === a}
                          onClick={() => update(i, { attendance: a })}
                          className={cx('rounded px-2 py-0.5 font-medium capitalize', m.attendance === a ? (a === 'present' ? 'bg-sage text-white' : 'bg-surface-3 text-ink') : 'text-muted')}
                        >
                          {a}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className={cx(absent && 'pointer-events-none opacity-40')}>
                    <PerformanceChips name={`Performance for ${fullName(s)}`} labels={perfLabels} value={m.performance} onChange={(v) => update(i, { performance: v })} />
                  </div>
                  <Input aria-label={`Note for ${fullName(s)}`} placeholder="Individual note (optional)" value={m.notes} onChange={(e) => update(i, { notes: e.target.value })} />
                </div>
              );
            })}
            {!members.length && <p className="px-3 py-4 text-[13px] text-muted">Add students to this group before recording a session.</p>}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Group notes" htmlFor={ids.notes} hint="Used for students without an individual note">
            <Textarea id={ids.notes} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <Field label="Next steps" htmlFor={ids.next}>
            <Textarea id={ids.next} rows={2} value={nextSteps} onChange={(e) => setNextSteps(e.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
