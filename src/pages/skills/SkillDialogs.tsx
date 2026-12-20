import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { db } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import { useSkillCatalog } from '../../app/data';
import { deleteCustomSkill, deleteCustomSkillCategory, deleteSkillRecord, recordSkillStatus, saveSkill, saveSkillCategory } from '../../lib/repo';
import { SKILL_STATUSES, SKILL_STATUS_META } from '../../lib/defaults';
import { isValidISODate, todayISO } from '../../lib/dates';
import { newestFirst } from '../../lib/insights';
import type { Skill, SkillStatus } from '../../lib/types';
import { Badge, Button, EmptyState, Field, IconButton, Input, Modal, Select, Textarea, cx, useFieldId } from '../../components/ui';
import { SKILL_COLOR, SkillStatusBadge } from '../../components/domain';

export function StatusDot({ status }: { status: SkillStatus }) {
  return <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SKILL_COLOR[status] }} />;
}

/** Record a new status observation (always adds a history record). */
export function UpdateSkillModal({
  open,
  onClose,
  studentId,
  studentName,
  skill,
  current,
}: {
  open: boolean;
  onClose: () => void;
  studentId: string;
  studentName: string;
  skill: Skill | null;
  current: SkillStatus;
}) {
  const { toast } = useUi();
  const [status, setStatus] = useState<SkillStatus>(current);
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const ids = { date: useFieldId('sd'), note: useFieldId('sn') };

  useEffect(() => {
    if (!open) return;
    setStatus(current);
    setDate(todayISO());
    setNote('');
  }, [open, current, skill?.id]);

  const dateError = !isValidISODate(date) ? 'Enter a valid date.' : date > todayISO() ? 'Observation date cannot be in the future.' : null;

  const save = async () => {
    if (!skill || dateError) return;
    setSaving(true);
    try {
      await recordSkillStatus({ studentId, skillId: skill.id, status, date, note: note.trim() || undefined });
      toast(`${skill.name}: ${SKILL_STATUS_META[status].label}`);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={skill ? `Update ${skill.name}` : 'Update skill'}
      description={`${studentName}. A new dated observation is added; earlier observations are kept in the history.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={saving || !!dateError}>
            Save observation
          </Button>
        </>
      }
    >
      <fieldset>
        <legend className="label">Status</legend>
        <div role="radiogroup" aria-label="Skill status" className="grid gap-2 sm:grid-cols-2">
          {SKILL_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={status === s}
              onClick={() => setStatus(s)}
              className={cx(
                'flex items-center gap-2.5 rounded-md border px-3 py-2 text-left text-sm transition-colors',
                status === s ? 'border-primary bg-surface-2 font-medium text-heading ring-1 ring-primary' : 'border-line-strong text-ink hover:bg-surface-2',
              )}
            >
              <StatusDot status={s} />
              {SKILL_STATUS_META[s].label}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="mt-4 grid gap-4 sm:grid-cols-[180px_1fr]">
        <Field label="Observation date" htmlFor={ids.date} error={dateError}>
          <Input id={ids.date} type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Note" htmlFor={ids.note} hint="Optional. What you observed.">
          <Textarea id={ids.note} value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        </Field>
      </div>
      <p className="mt-3 text-[12px] text-muted">Statuses reflect your professional judgement. The application never changes a status automatically.</p>
    </Modal>
  );
}

export function SkillHistoryModal({ open, onClose, studentId, skill }: { open: boolean; onClose: () => void; studentId: string; skill: Skill | null }) {
  const { fmt } = useSettings();
  const { confirm, toast } = useUi();
  const records = useLiveQuery(
    async () => (skill ? db.skillRecords.where('[studentId+skillId]').equals([studentId, skill.id]).toArray() : []),
    [studentId, skill?.id],
  );
  const list = newestFirst(records ?? []);
  return (
    <Modal open={open} onClose={onClose} title={skill ? `${skill.name}: history` : 'History'} description="All recorded status changes, newest first.">
      {list.length === 0 ? (
        <EmptyState icon={Eye} title="No observations yet" compact>
          This skill has not been updated for this student. It is shown as Not introduced.
        </EmptyState>
      ) : (
        <ol className="relative space-y-0 border-l border-line pl-5">
          {list.map((r, i) => (
            <li key={r.id} className="relative pb-4 last:pb-0">
              <span className="absolute top-1.5 -left-[26px] rounded-full border-2 border-surface" aria-hidden>
                <StatusDot status={r.status} />
              </span>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium text-heading">{fmt(r.date)}</span>
                    <SkillStatusBadge status={r.status} />
                    {i === 0 && <Badge tone="navy">Current</Badge>}
                  </p>
                  {r.note && <p className="mt-1 text-[13px] whitespace-pre-wrap text-soft">{r.note}</p>}
                </div>
                <IconButton
                  icon={Trash2}
                  label={`Delete observation from ${fmt(r.date)}`}
                  className="hover:text-danger"
                  onClick={async () => {
                    const ok = await confirm({
                      title: 'Delete this observation?',
                      tone: 'danger',
                      confirmLabel: 'Delete',
                      message: `The ${SKILL_STATUS_META[r.status].label} observation from ${fmt(r.date)} will be removed. ${i === 0 ? 'The previous observation becomes the current status.' : ''}`,
                    });
                    if (!ok) return;
                    await deleteSkillRecord(r.id);
                    toast('Observation deleted');
                  }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </Modal>
  );
}

export function ManageSkillsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { settings, update } = useSettings();
  const { toast, confirm } = useUi();
  const catalog = useSkillCatalog();
  const [newCat, setNewCat] = useState('');
  const [skillCat, setSkillCat] = useState(catalog.categories[0]?.id ?? '');
  const [newSkill, setNewSkill] = useState('');
  const ids = { cat: useFieldId('mc'), sc: useFieldId('msc'), sk: useFieldId('msk') };
  const hidden = new Set(settings.hiddenSkillIds);

  const addCategory = async () => {
    const name = newCat.trim();
    if (!name) return;
    if (catalog.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      toast('A category with that name already exists.', 'error');
      return;
    }
    const c = await saveSkillCategory({ name, order: 100 + catalog.categories.length, builtIn: false });
    setNewCat('');
    setSkillCat(c.id);
    toast(`Category "${name}" added`);
  };

  const addSkill = async () => {
    const name = newSkill.trim();
    if (!name || !skillCat) return;
    if (catalog.allSkills.some((s) => s.categoryId === skillCat && s.name.toLowerCase() === name.toLowerCase())) {
      toast('That skill already exists in this category.', 'error');
      return;
    }
    const order = Math.max(0, ...catalog.allSkills.filter((s) => s.categoryId === skillCat).map((s) => s.order)) + 1;
    await saveSkill({ categoryId: skillCat, name, order, builtIn: false });
    setNewSkill('');
    toast(`Skill "${name}" added`);
  };

  const toggleHidden = (id: string) => {
    const next = hidden.has(id) ? settings.hiddenSkillIds.filter((x) => x !== id) : [...settings.hiddenSkillIds, id];
    update({ hiddenSkillIds: next });
  };

  return (
    <Modal open={open} onClose={onClose} size="lg" title="Manage skills" description="Add your own categories and skills, or hide built-in skills you do not teach. Hiding a skill keeps its history." footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
      <div className="grid gap-4 border-b border-line pb-5 sm:grid-cols-2">
        <div>
          <Field label="New category" htmlFor={ids.cat}>
            <div className="flex gap-2">
              <Input id={ids.cat} value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCategory()} placeholder="e.g. Morphology" />
              <Button icon={Plus} onClick={addCategory} disabled={!newCat.trim()}>
                Add
              </Button>
            </div>
          </Field>
        </div>
        <div>
          <Field label="New skill" htmlFor={ids.sk}>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select aria-label="Category for new skill" id={ids.sc} value={skillCat} onChange={(e) => setSkillCat(e.target.value)} className="sm:w-40">
                {catalog.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Input id={ids.sk} value={newSkill} onChange={(e) => setNewSkill(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addSkill()} placeholder="Skill name" />
              <Button icon={Plus} onClick={addSkill} disabled={!newSkill.trim()}>
                Add
              </Button>
            </div>
          </Field>
        </div>
      </div>
      <div className="mt-4 max-h-[50vh] space-y-4 overflow-y-auto pr-1 scroll-thin">
        {catalog.categories.map((c) => {
          const skills = catalog.allSkills.filter((s) => s.categoryId === c.id).sort((a, b) => a.order - b.order);
          return (
            <div key={c.id}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-heading">
                  {c.name} {!c.builtIn && <Badge tone="blue">Custom</Badge>}
                </p>
                {!c.builtIn && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Trash2}
                    onClick={async () => {
                      if (!(await confirm({ title: `Delete category "${c.name}"?`, tone: 'danger', confirmLabel: 'Delete', message: 'Only empty categories can be deleted.' }))) return;
                      const r = await deleteCustomSkillCategory(c.id);
                      toast(r.ok ? 'Category deleted' : `Remove the ${r.skills} skill${r.skills === 1 ? '' : 's'} in this category first.`, r.ok ? 'success' : 'error');
                    }}
                  >
                    Delete category
                  </Button>
                )}
              </div>
              {skills.length === 0 ? (
                <p className="text-[12.5px] text-muted">No skills yet.</p>
              ) : (
                <ul className="divide-y divide-line rounded-md border border-line">
                  {skills.map((s) => (
                    <li key={s.id} className={cx('flex items-center justify-between gap-2 px-3 py-1.5 text-sm', hidden.has(s.id) && 'text-muted')}>
                      <span className="flex items-center gap-2">
                        {s.name}
                        {!s.builtIn && <Badge tone="blue">Custom</Badge>}
                        {hidden.has(s.id) && <Badge>Hidden</Badge>}
                      </span>
                      <span className="flex">
                        <IconButton icon={hidden.has(s.id) ? Eye : EyeOff} label={hidden.has(s.id) ? `Show ${s.name}` : `Hide ${s.name}`} onClick={() => toggleHidden(s.id)} />
                        {!s.builtIn && (
                          <IconButton
                            icon={Trash2}
                            label={`Delete ${s.name}`}
                            className="hover:text-danger"
                            onClick={async () => {
                              const r = await deleteCustomSkill(s.id);
                              toast(r.ok ? `"${s.name}" deleted` : `"${s.name}" has ${r.inUse} recorded observation${r.inUse === 1 ? '' : 's'}. Hide it instead to keep that history.`, r.ok ? 'success' : 'error');
                            }}
                          />
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
