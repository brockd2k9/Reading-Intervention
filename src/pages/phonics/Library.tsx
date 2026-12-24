import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowUp, Copy, Pencil, Play, Plus, Printer, Save, Trash2, X } from 'lucide-react';
import { Badge, Button, Checkbox, EmptyState, Field, Input, Modal, Notice, PageHeader, Select, Spinner, Textarea, cx } from '../../components/ui';
import { navigate, withQuery } from '../../app/router';
import { useUi } from '../../app/context';
import { db, newId } from '../../lib/db';
import { PHONICS_SKILL_SETS } from '../../lib/importer/skillSets';
import { BUILT_IN_FORMS } from '../../lib/phonics/forms';
import { taskMax } from '../../lib/phonics/scoring';
import { blankItem, copyForm, deleteConfig, deleteCustomForm, formSummary, saveConfig, saveCustomForm, validateForm } from '../../lib/phonics/store';
import type { CustomPhonicsConfig, CustomPhonicsForm, PhonicsForm, PhonicsItem, PhonicsTask } from '../../lib/phonics/types';
import { CRUMB, PhonicsSubnav, useConfigs, useForms } from './parts';
import { printHref } from './PrintForms';

export function ItemLibraryPage({ query }: { query: URLSearchParams }) {
  const forms = useForms();
  const { toast, confirm } = useUi();
  const [viewId, setViewId] = useState(query.get('form') ?? forms[0]?.id ?? 'qpa-a');
  const [copying, setCopying] = useState<PhonicsForm | null>(null);
  const view = forms.find((f) => f.id === viewId) ?? forms[0];
  return (
    <>
      <PageHeader
        title="Item Library"
        crumbs={[CRUMB, { label: 'Item Library' }]}
        description="The letters, words and made-up words used in each form. Forms A and B are original to this application and cannot be edited; copy one to make your own item set."
      />
      <PhonicsSubnav active="items" />
      <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-2" aria-label="Forms and item sets">
          {forms.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-current={f.id === view?.id ? 'true' : undefined}
              onClick={() => setViewId(f.id)}
              className={cx('block w-full rounded-md border px-3 py-2.5 text-left', f.id === view?.id ? 'border-primary bg-surface-2' : 'border-line hover:bg-surface-2')}
              data-testid="qpa-form-card"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-[13.5px] font-medium text-heading">{f.name}</span>
                <Badge tone={f.builtIn ? 'navy' : 'sage'}>{f.builtIn ? 'Built-in' : 'Yours'}</Badge>
              </span>
              <span className="block text-[12px] text-muted">
                Version {f.version} · {f.tasks.length} tasks · {f.tasks.reduce((n, t) => n + t.items.length, 0)} items
              </span>
            </button>
          ))}
        </aside>
        {view && (
          <section className="card p-4" aria-label={view.name}>
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-heading">{view.name}</h2>
                <p className="text-[12.5px] text-muted">
                  Version {view.version}
                  {view.description ? ` · ${view.description}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" icon={Printer} onClick={() => (window.location.hash = printHref(view.id, [...new Set(view.tasks.map((t) => t.skillSet))], 'student'))} data-testid="qpa-print-form">
                  Print
                </Button>
                <Button size="sm" icon={Copy} onClick={() => setCopying(view)} data-testid="qpa-copy-form">
                  Copy to a new item set
                </Button>
                {!view.builtIn && (
                  <>
                    <Button size="sm" icon={Pencil} onClick={() => navigate(`/phonics/items/${view.id}/edit`)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Trash2}
                      aria-label="Delete this item set"
                      onClick={async () => {
                        if (await confirm({ title: `Delete "${view.name}"?`, message: 'Results that used it keep their own copy of the items and are not affected.', confirmLabel: 'Delete', tone: 'danger' })) {
                          await deleteCustomForm(view.id);
                          setViewId('qpa-a');
                          toast('Item set deleted');
                        }
                      }}
                    />
                  </>
                )}
              </div>
            </div>
            <div className="space-y-4">
              {view.tasks.map((t) => (
                <div key={t.id}>
                  <p className="text-[13.5px] font-semibold text-heading">
                    Skill Set {t.skillSet}, Task {t.label}: {t.title} <span className="font-normal text-muted">(/{taskMax(t)})</span>
                  </p>
                  <p className="text-[12.5px] text-soft">{t.directions}</p>
                  <p className="qpa-item mt-1 text-[15px] leading-7">
                    {t.items.map((it) => (
                      <span key={it.id} className="mr-3 inline-block" title={it.pattern ? `Pattern: ${it.pattern}` : undefined}>
                        {it.display}
                      </span>
                    ))}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
      {copying && (
        <CopyDialog
          source={copying}
          onClose={() => setCopying(null)}
          onDone={(f) => {
            setCopying(null);
            toast('Item set created');
            navigate(`/phonics/items/${f.id}/edit`);
          }}
        />
      )}
    </>
  );
}

function CopyDialog({ source, onClose, onDone }: { source: PhonicsForm; onClose: () => void; onDone: (f: CustomPhonicsForm) => void }) {
  const [name, setName] = useState(`${source.name} (my copy)`);
  return (
    <Modal
      open
      onClose={onClose}
      title="Copy to a new item set"
      description={`Makes an editable copy of ${source.name}. The original is not changed.`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={async () => onDone(await copyForm(source, name))} disabled={!name.trim()}>
            Create item set
          </Button>
        </>
      }
    >
      <Field label="Name" htmlFor="qpa-copy-name">
        <Input id="qpa-copy-name" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
    </Modal>
  );
}

/** Editor for a teacher's own item set. Built-in forms never reach here. */
export function ItemSetEditor({ id }: { id: string }) {
  const { toast, confirm } = useUi();
  const stored = useLiveQuery(() => db.phonicsForms.get(id), [id]);
  const [f, setF] = useState<CustomPhonicsForm | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (stored && !f) {
      setF(stored);
      setOpen(stored.tasks[0]?.id ?? null);
    }
  }, [stored, f]);
  if (stored === undefined && !f) return <Spinner />;
  if (!f)
    return (
      <>
        <PageHeader title="Item set not found" crumbs={[CRUMB, { label: 'Item Library', href: '#/phonics/items' }, { label: 'Not found' }]} />
        <Notice tone="amber">{BUILT_IN_FORMS.some((b) => b.id === id) ? 'Built-in forms cannot be edited. Copy one to make your own item set.' : 'This item set no longer exists.'}</Notice>
      </>
    );

  const setTask = (taskId: string, fn: (t: PhonicsTask) => PhonicsTask) => setF({ ...f, tasks: f.tasks.map((t) => (t.id === taskId ? fn(t) : t)) });
  const setItem = (t: PhonicsTask, i: number, patch: Partial<PhonicsItem>) => setTask(t.id, (x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }));
  const move = (t: PhonicsTask, i: number, d: -1 | 1) =>
    setTask(t.id, (x) => {
      const items = [...x.items];
      const j = i + d;
      if (j < 0 || j >= items.length) return x;
      [items[i], items[j]] = [items[j], items[i]];
      return { ...x, items };
    });
  const save = async () => {
    const p = validateForm(f);
    setProblems(p);
    if (p.length) return;
    try {
      const rec = await saveCustomForm(f);
      setF(rec);
      toast(`Saved as version ${rec.version}`);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  const present = new Set(f.tasks.map((t) => t.skillSet));
  return (
    <>
      <PageHeader
        title={`Edit item set: ${f.name}`}
        crumbs={[CRUMB, { label: 'Item Library', href: withQuery('#/phonics/items', { form: f.id }) }, { label: 'Edit' }]}
        description="Changes apply to new assessments. Results already saved keep the items they were given. Each save counts the version up."
        actions={
          <>
            <Button icon={X} onClick={() => navigate(withQuery('/phonics/items', { form: f.id }))}>
              Close
            </Button>
            <Button variant="primary" icon={Save} onClick={() => void save()} data-testid="qpa-save-form">
              Save item set
            </Button>
          </>
        }
      />
      <PhonicsSubnav active="items" />
      {problems.length > 0 && (
        <div className="mb-4">
          <Notice tone="amber" title="Before saving">
            <ul className="list-disc pl-4">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </Notice>
        </div>
      )}
      <div className="card mb-4 grid gap-4 p-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="qpe-name" required>
          <Input id="qpe-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Description" htmlFor="qpe-desc">
          <Input id="qpe-desc" value={f.description ?? ''} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </Field>
        <p className="text-[12.5px] text-muted sm:col-span-2">
          Version {f.version} · {formSummary(f)}
          {PHONICS_SKILL_SETS.some((s) => !present.has(s.id)) && ` · No tasks for skill set ${PHONICS_SKILL_SETS.filter((s) => !present.has(s.id)).map((s) => s.id).join(', ')}`}
        </p>
      </div>
      <div className="space-y-3">
        {f.tasks.map((t) => {
          const isOpen = open === t.id;
          return (
            <section key={t.id} className="card" aria-label={`Skill Set ${t.skillSet}, Task ${t.label}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <button type="button" className="text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : t.id)}>
                  <span className="text-[14px] font-semibold text-heading">
                    Skill Set {t.skillSet}, Task {t.label}: {t.title}
                  </span>
                  <span className="ml-2 text-[12.5px] text-muted">
                    {t.items.length} items · /{taskMax(t)}
                  </span>
                </button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={Trash2}
                  onClick={async () => {
                    if (await confirm({ title: `Remove Task ${t.label} of Skill Set ${t.skillSet}?`, message: 'The task and its items are removed from this item set when you save.', confirmLabel: 'Remove', tone: 'danger' }))
                      setF({ ...f, tasks: f.tasks.filter((x) => x.id !== t.id) });
                  }}
                >
                  Remove task
                </Button>
              </div>
              {isOpen && (
                <div className="border-t border-line px-4 py-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Task title" htmlFor={`qpe-title-${t.id}`}>
                      <Input id={`qpe-title-${t.id}`} value={t.title} onChange={(e) => setTask(t.id, (x) => ({ ...x, title: e.target.value }))} />
                    </Field>
                    <Field label="Directions (teacher)" htmlFor={`qpe-dir-${t.id}`}>
                      <Textarea id={`qpe-dir-${t.id}`} rows={2} value={t.directions} onChange={(e) => setTask(t.id, (x) => ({ ...x, directions: e.target.value }))} />
                    </Field>
                  </div>
                  <table className="mt-3 w-full text-[13px]">
                    <thead>
                      <tr className="text-left text-[12px] text-muted">
                        <th className="w-8 py-1 font-medium">#</th>
                        <th className="py-1 font-medium">Shown to the student</th>
                        <th className="py-1 font-medium">Listen for (teacher)</th>
                        <th className="py-1 font-medium">Pattern</th>
                        {t.kind === 'spelling' && <th className="py-1 font-medium">Dictation sentence</th>}
                        <th className="py-1" />
                      </tr>
                    </thead>
                    <tbody>
                      {t.items.map((it, i) => (
                        <tr key={it.id} className="border-t border-line">
                          <td className="py-1 text-muted">{i + 1}</td>
                          <td className="py-1 pr-2">
                            <Input aria-label={`Item ${i + 1} shown to the student`} className="h-8" value={it.display} onChange={(e) => setItem(t, i, { display: e.target.value })} />
                          </td>
                          <td className="py-1 pr-2">
                            <Input aria-label={`Item ${i + 1} expected response`} className="h-8" value={it.expected} onChange={(e) => setItem(t, i, { expected: e.target.value })} />
                          </td>
                          <td className="py-1 pr-2">
                            <Input aria-label={`Item ${i + 1} pattern`} className="h-8 w-28" value={it.pattern ?? ''} onChange={(e) => setItem(t, i, { pattern: e.target.value || undefined })} />
                          </td>
                          {t.kind === 'spelling' && (
                            <td className="py-1 pr-2">
                              <Input aria-label={`Item ${i + 1} sentence`} className="h-8" value={it.sentence ?? ''} onChange={(e) => setItem(t, i, { sentence: e.target.value || undefined })} />
                            </td>
                          )}
                          <td className="py-1 whitespace-nowrap">
                            <Button size="sm" variant="ghost" icon={ArrowUp} aria-label={`Move item ${i + 1} up`} disabled={i === 0} onClick={() => move(t, i, -1)} />
                            <Button size="sm" variant="ghost" icon={ArrowDown} aria-label={`Move item ${i + 1} down`} disabled={i === t.items.length - 1} onClick={() => move(t, i, 1)} />
                            <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove item ${i + 1}`} onClick={() => setTask(t.id, (x) => ({ ...x, items: x.items.filter((_, j) => j !== i) }))} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <Button size="sm" className="mt-2" icon={Plus} onClick={() => setTask(t.id, (x) => ({ ...x, items: [...x.items, blankItem(f.id, x)] }))} data-testid="qpa-add-item">
                    Add item
                  </Button>
                  {t.scoring.method === 'parts' && <p className="mt-2 text-[12px] text-muted">Part-credit task: each item is worth {t.scoring.pointsPerItem} points.</p>}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

/** Saved selections of skill sets, e.g. "Beginning Phonics Assessment". */
export function CustomAssessmentsPage() {
  const configs = useConfigs();
  const forms = useForms();
  const { toast, confirm } = useUi();
  const [editing, setEditing] = useState<Partial<CustomPhonicsConfig> | null>(null);
  return (
    <>
      <PageHeader
        title="Custom Assessments"
        crumbs={[CRUMB, { label: 'Custom Assessments' }]}
        description="Saved choices of skill sets for quick, focused checks. The built-in choices cannot be changed; save your own alongside them."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setEditing({ id: newId(), name: '', skillSets: [] })} data-testid="qpa-new-config">
            New custom assessment
          </Button>
        }
      />
      <PhonicsSubnav active="custom" />
      {configs.length === 0 ? (
        <EmptyState icon={Plus} title="No custom assessments" />
      ) : (
        <ul className="card divide-y divide-line">
          {configs.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" data-testid="qpa-config-row">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium text-heading">
                  {c.name} <Badge tone={c.builtIn ? 'navy' : 'sage'}>{c.builtIn ? 'Built-in' : 'Yours'}</Badge>
                </p>
                <p className="text-[12.5px] text-muted">
                  Skill sets {c.skillSets.join(', ')}
                  {c.formId ? ` · ${forms.find((f) => f.id === c.formId)?.name ?? 'Form no longer available'}` : ''}
                  {c.description ? ` · ${c.description}` : ''}
                </p>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="primary" icon={Play} onClick={() => navigate(withQuery('/phonics', c.id === 'qpc-full' ? { mode: 'full' } : { mode: 'selected', config: c.id }))}>
                  Use
                </Button>
                {!c.builtIn && (
                  <>
                    <Button size="sm" icon={Pencil} onClick={() => setEditing(c as CustomPhonicsConfig)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Trash2}
                      aria-label={`Delete ${c.name}`}
                      onClick={async () => {
                        if (await confirm({ title: `Delete "${c.name}"?`, message: 'Results already saved are not affected.', confirmLabel: 'Delete', tone: 'danger' })) {
                          await deleteConfig(c.id);
                          toast('Custom assessment deleted');
                        }
                      }}
                    />
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <ConfigDialog
          c={editing}
          forms={forms}
          onClose={() => setEditing(null)}
          onSave={async (c) => {
            try {
              await saveConfig(c);
              toast('Custom assessment saved');
              setEditing(null);
            } catch (e) {
              toast((e as Error).message, 'error');
            }
          }}
        />
      )}
    </>
  );
}

function ConfigDialog({ c, forms, onClose, onSave }: { c: Partial<CustomPhonicsConfig>; forms: PhonicsForm[]; onClose: () => void; onSave: (c: Omit<CustomPhonicsConfig, 'createdAt' | 'updatedAt' | 'builtIn'> & { createdAt?: string }) => void }) {
  const [name, setName] = useState(c.name ?? '');
  const [description, setDescription] = useState(c.description ?? '');
  const [sets, setSets] = useState<number[]>(c.skillSets ?? []);
  const [formId, setFormId] = useState(c.formId ?? '');
  return (
    <Modal
      open
      onClose={onClose}
      title={c.name ? 'Edit custom assessment' : 'New custom assessment'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!name.trim() || !sets.length} onClick={() => onSave({ id: c.id!, name, description: description || undefined, skillSets: sets, formId: formId || undefined, createdAt: c.createdAt })} data-testid="qpa-save-config">
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Name" htmlFor="qpc-name" required>
          <Input id="qpc-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Digraphs and blends check" />
        </Field>
        <Field label="Description" htmlFor="qpc-desc">
          <Input id="qpc-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Form (optional)" htmlFor="qpc-form">
          <Select id="qpc-form" value={formId} onChange={(e) => setFormId(e.target.value)}>
            <option value="">Choose when starting</option>
            {forms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
        </Field>
        <fieldset>
          <legend className="label">Skill sets</legend>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {PHONICS_SKILL_SETS.map((s) => (
              <Checkbox key={s.id} checked={sets.includes(s.id)} onChange={(on) => setSets(on ? [...sets, s.id].sort((a, b) => a - b) : sets.filter((x) => x !== s.id))} label={`${s.id}. ${s.name}`} />
            ))}
          </div>
        </fieldset>
      </div>
    </Modal>
  );
}
