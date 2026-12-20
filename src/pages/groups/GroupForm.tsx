import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useUi } from '../../app/context';
import { useSkillCatalog, useStudents } from '../../app/data';
import { Button, Checkbox, Field, IconButton, Input, Modal, SearchInput, Select, Textarea, useFieldId } from '../../components/ui';
import { NumberInput, TagInput, gradeLabel } from '../../components/domain';
import { saveGroup } from '../../lib/repo';
import { newId } from '../../lib/db';
import { fullName } from '../../lib/insights';
import { WEEKDAYS } from '../../lib/defaults';
import type { ReadingGroup, ScheduleSlot, Weekday } from '../../lib/types';

type Draft = Omit<ReadingGroup, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

const FREQUENCY_SUGGESTIONS = ['Daily', '4 times per week', '3 times per week', '2 times per week', 'Weekly'];

function blank(): Draft {
  return { name: '', studentIds: [], targetSkills: [], frequency: '', durationMinutes: 30, schedule: [], location: '', notes: '', active: true };
}

export function GroupFormModal({ open, onClose, group, onSaved }: { open: boolean; onClose: () => void; group?: ReadingGroup | null; onSaved?: (g: ReadingGroup) => void }) {
  const { toast } = useUi();
  const students = useStudents() ?? [];
  const catalog = useSkillCatalog();
  const [draft, setDraft] = useState<Draft>(blank);
  const [search, setSearch] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const ids = {
    name: useFieldId('g-name'),
    skills: useFieldId('g-skills'),
    freq: useFieldId('g-freq'),
    dur: useFieldId('g-dur'),
    loc: useFieldId('g-loc'),
    notes: useFieldId('g-notes'),
    list: useFieldId('g-freqlist'),
  };

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setSearch('');
    setDraft(group ? { ...blank(), ...group, schedule: group.schedule.map((s) => ({ ...s })) } : blank());
  }, [open, group]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => !q || fullName(s).toLowerCase().includes(q) || s.grade.toLowerCase() === q);
  }, [students, search]);

  const toggle = (id: string, on: boolean) => set('studentIds', on ? [...draft.studentIds, id] : draft.studentIds.filter((x) => x !== id));

  const updateSlot = (i: number, patch: Partial<ScheduleSlot>) => set('schedule', draft.schedule.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!draft.name.trim()) er.name = 'Enter a group name.';
    if (draft.durationMinutes !== null && (draft.durationMinutes < 0 || draft.durationMinutes > 600)) er.duration = 'Enter a duration between 0 and 600 minutes.';
    if (draft.schedule.some((s) => !s.start)) er.schedule = 'Enter a start time for each scheduled session.';
    setErrors(er);
    if (Object.keys(er).length) return;
    setSaving(true);
    try {
      const saved = await saveGroup({
        ...draft,
        name: draft.name.trim(),
        frequency: draft.frequency.trim(),
        location: draft.location?.trim() || undefined,
        notes: draft.notes?.trim() || undefined,
        schedule: [...draft.schedule].sort((a, b) => WEEKDAYS.indexOf(a.day) - WEEKDAYS.indexOf(b.day) || a.start.localeCompare(b.start)),
      });
      toast(group ? 'Group updated' : `Group "${saved.name}" created`);
      onSaved?.(saved);
      onClose();
    } catch (err) {
      toast(`Could not save the group: ${err instanceof Error ? err.message : String(err)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={group ? 'Edit reading group' : 'Create reading group'}
      description="Students can belong to more than one group."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="group-form" disabled={saving}>
            {group ? 'Save changes' : 'Create group'}
          </Button>
        </>
      }
    >
      <form id="group-form" onSubmit={submit} noValidate className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Group name" required htmlFor={ids.name} error={errors.name} className="sm:col-span-2">
            <Input id={ids.name} value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Grade 2 decoding group" aria-invalid={!!errors.name || undefined} autoComplete="off" />
          </Field>
          <Field label="Session frequency" htmlFor={ids.freq}>
            <Input id={ids.freq} list={ids.list} value={draft.frequency} onChange={(e) => set('frequency', e.target.value)} placeholder="e.g. 3 times per week" autoComplete="off" />
            <datalist id={ids.list}>
              {FREQUENCY_SUGGESTIONS.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </Field>
          <Field label="Session duration (minutes)" htmlFor={ids.dur} error={errors.duration}>
            <NumberInput id={ids.dur} value={draft.durationMinutes} onChange={(v) => set('durationMinutes', v)} step={1} />
          </Field>
          <Field label="Target skills" htmlFor={ids.skills} className="sm:col-span-2">
            <TagInput id={ids.skills} value={draft.targetSkills} onChange={(v) => set('targetSkills', v)} suggestions={catalog.categories.map((c) => c.name)} placeholder="e.g. Digraphs" />
          </Field>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="label mb-0">Students ({draft.studentIds.length} selected)</p>
            <SearchInput value={search} onChange={setSearch} placeholder="Find student" className="w-48" label="Find student" />
          </div>
          <div className="max-h-56 overflow-y-auto rounded-md border border-line p-2 scroll-thin">
            {visible.length ? (
              <div className="grid gap-1 sm:grid-cols-2">
                {visible.map((s) => (
                  <div key={s.id} className="rounded px-2 py-1.5 hover:bg-surface-2">
                    <Checkbox checked={draft.studentIds.includes(s.id)} onChange={(v) => toggle(s.id, v)} label={fullName(s)} description={`${gradeLabel(s.grade)}${s.isSample ? ' · Sample' : ''}`} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="px-2 py-3 text-[13px] text-muted">{students.length ? 'No students match.' : 'Add students first. You can still create the group now.'}</p>
            )}
          </div>
        </div>

        <div>
          <p className="label">Weekly schedule</p>
          {errors.schedule && (
            <p className="mb-2 text-[12.5px] text-danger" role="alert">
              {errors.schedule}
            </p>
          )}
          <div className="space-y-2">
            {draft.schedule.map((slot, i) => (
              <div key={slot.id} className="flex items-center gap-2">
                <Select aria-label={`Day for session ${i + 1}`} value={slot.day} onChange={(e) => updateSlot(i, { day: e.target.value as Weekday })} className="w-28">
                  {WEEKDAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
                <Input aria-label={`Start time for session ${i + 1}`} type="time" value={slot.start} onChange={(e) => updateSlot(i, { start: e.target.value })} className="w-36" />
                <IconButton icon={Trash2} label={`Remove session ${i + 1}`} onClick={() => set('schedule', draft.schedule.filter((_, j) => j !== i))} />
              </div>
            ))}
            <Button
              size="sm"
              icon={Plus}
              onClick={() => {
                const last = draft.schedule[draft.schedule.length - 1];
                const nextDay = last ? WEEKDAYS[Math.min(WEEKDAYS.indexOf(last.day) + 1, 4)] : 'Mon';
                set('schedule', [...draft.schedule, { id: newId(), day: nextDay, start: last?.start ?? '09:00' }]);
              }}
            >
              Add scheduled session
            </Button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Location" htmlFor={ids.loc} hint="Optional">
            <Input id={ids.loc} value={draft.location ?? ''} onChange={(e) => set('location', e.target.value)} />
          </Field>
          <div className="flex items-end pb-2">
            <Checkbox checked={draft.active} onChange={(v) => set('active', v)} label="Active group" description="Inactive groups are hidden from the schedule." />
          </div>
          <Field label="Notes" htmlFor={ids.notes} className="sm:col-span-2">
            <Textarea id={ids.notes} rows={2} value={draft.notes ?? ''} onChange={(e) => set('notes', e.target.value)} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

export function formatSlotTime(t: string) {
  const [h, m] = t.split(':').map(Number);
  if (!Number.isFinite(h)) return t;
  return `${((h + 11) % 12) + 1}:${String(m ?? 0).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

export function slotEnd(start: string, minutes: number | null) {
  if (!minutes) return '';
  const [h, m] = start.split(':').map(Number);
  if (!Number.isFinite(h)) return '';
  const total = h * 60 + (m || 0) + minutes;
  const hh = Math.floor(total / 60) % 24;
  return `${String(hh).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
