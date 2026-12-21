import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowUp, Gauge, ListPlus, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { db, newId } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import { useTemplates } from '../../app/data';
import { deleteBenchmark, deleteTemplate, saveBenchmark, saveTemplate } from '../../lib/repo';
import type { AssessmentField, AssessmentTemplate, Benchmark, FieldKind } from '../../lib/types';
import { Badge, Button, Card, EmptyState, Field, IconButton, Input, Modal, Select, Textarea, useFieldId } from '../../components/ui';
import { NumberInput, gradeLabel } from '../../components/domain';

const KIND_LABELS: Record<FieldKind, string> = {
  score: 'Score (correct out of total)',
  number: 'Number',
  rating: 'Rating scale',
  text: 'Short text',
  longtext: 'Long text / observation',
};

function describeField(f: AssessmentField, scaleName: (id: string) => string) {
  if (f.kind === 'rating') return `Rating: ${scaleName(f.scaleId ?? 'general')}`;
  if (f.kind === 'score') return f.defaultTotal ? `Score out of ${f.defaultTotal}` : 'Score';
  if (f.kind === 'number') return f.unit ? `Number (${f.unit})` : 'Number';
  return KIND_LABELS[f.kind];
}

// ---------- Custom assessment types ----------

export function TemplateManager() {
  const { settings } = useSettings();
  const { confirm, toast } = useUi();
  const templates = useTemplates();
  const [editing, setEditing] = useState<AssessmentTemplate | null>(null);
  const [open, setOpen] = useState(false);
  const scaleName = (id: string) => settings.ratingScales.find((s) => s.id === id)?.name ?? id;
  const builtIn = templates.filter((t) => t.builtIn);
  // Types created by the Assessment Importer are managed in the importer's template library.
  const custom = templates.filter((t) => !t.builtIn && !t.importTemplateId);

  const onDelete = async (t: AssessmentTemplate) => {
    const ok = await confirm({ title: `Delete "${t.name}"?`, tone: 'danger', confirmLabel: 'Delete', message: 'This custom assessment type and its benchmarks will be removed.' });
    if (!ok) return;
    const r = await deleteTemplate(t.id);
    if (!r.ok) toast(`"${t.name}" is used by ${r.inUse} recorded assessment${r.inUse === 1 ? '' : 's'} and cannot be deleted. Delete those assessments first.`, 'error');
    else toast('Assessment type deleted');
  };

  return (
    <Card
      title="Assessment types"
      description="Create your own assessment types with the fields you need. Built-in types cannot be changed, but you can rename rating labels under rating scales."
      actions={
        <Button
          size="sm"
          variant="primary"
          icon={Plus}
          onClick={() => {
            setEditing(null);
            setOpen(true);
          }}
        >
          New assessment type
        </Button>
      }
    >
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-[12px] font-semibold tracking-wide text-muted uppercase">Custom</p>
          {custom.length === 0 ? (
            <EmptyState icon={ListPlus} title="No custom assessment types" compact>
              Add a custom type for anything not covered by the built-in categories, for example a spelling inventory or a district screener you record by hand.
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line rounded-md border border-line">
              {custom.map((t) => (
                <li key={t.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-heading">{t.name}</p>
                    {t.description && <p className="text-[13px] text-muted">{t.description}</p>}
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {t.fields.map((f) => (
                        <Badge key={f.id} title={describeField(f, scaleName)}>
                          {f.label}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex">
                    <IconButton
                      icon={Pencil}
                      label={`Edit ${t.name}`}
                      onClick={() => {
                        setEditing(t);
                        setOpen(true);
                      }}
                    />
                    <IconButton icon={Trash2} label={`Delete ${t.name}`} onClick={() => onDelete(t)} className="hover:text-danger" />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="mb-2 text-[12px] font-semibold tracking-wide text-muted uppercase">Built-in</p>
          <ul className="divide-y divide-line rounded-md border border-line">
            {builtIn.map((t) => (
              <li key={t.id} className="px-4 py-3">
                <p className="flex items-center gap-2 font-medium text-heading">
                  <Lock size={13} className="text-muted" aria-hidden /> {t.name}
                </p>
                <p className="mt-1 text-[12.5px] text-muted">
                  {t.category === 'fluency' ? 'Passage, time, words attempted, errors (WCPM and accuracy calculated), ' : ''}
                  {t.fields.map((f) => f.label).join(', ')}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <TemplateModal open={open} onClose={() => setOpen(false)} template={editing} />
    </Card>
  );
}

function blankField(): AssessmentField {
  return { id: newId(), label: '', kind: 'score' };
}

function TemplateModal({ open, onClose, template }: { open: boolean; onClose: () => void; template: AssessmentTemplate | null }) {
  const { settings } = useSettings();
  const { toast } = useUi();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [fields, setFields] = useState<AssessmentField[]>([blankField()]);
  const [submitted, setSubmitted] = useState(false);
  const ids = { name: useFieldId('tn'), desc: useFieldId('td') };
  const inUse = useLiveQuery(async () => (template ? db.assessments.where('templateId').equals(template.id).count() : 0), [template?.id]) ?? 0;

  useEffect(() => {
    if (!open) return;
    setSubmitted(false);
    setName(template?.name ?? '');
    setDescription(template?.description ?? '');
    setFields(template ? template.fields.map((f) => ({ ...f })) : [blankField()]);
  }, [open, template]);

  const update = (i: number, patch: Partial<AssessmentField>) => setFields((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const move = (i: number, d: number) =>
    setFields((fs) => {
      const n = [...fs];
      const [x] = n.splice(i, 1);
      n.splice(i + d, 0, x);
      return n;
    });

  const nameError = !name.trim() ? 'Enter a name.' : null;
  const fieldErrors = fields.map((f) => (!f.label.trim() ? 'Enter a field label.' : null));
  const noFields = fields.length === 0;
  const valid = !nameError && !fieldErrors.some(Boolean) && !noFields;

  const save = async () => {
    setSubmitted(true);
    if (!valid) return;
    await saveTemplate({
      id: template?.id,
      name: name.trim(),
      description: description.trim() || undefined,
      category: 'custom',
      builtIn: false,
      order: template?.order ?? 100,
      fields: fields.map((f) => ({
        id: f.id,
        label: f.label.trim(),
        kind: f.kind,
        unit: f.kind === 'number' ? f.unit?.trim() || undefined : undefined,
        scaleId: f.kind === 'rating' ? f.scaleId || settings.ratingScales[0].id : undefined,
        defaultTotal: f.kind === 'score' && f.defaultTotal ? f.defaultTotal : undefined,
      })),
    });
    toast(template ? 'Assessment type updated' : 'Assessment type created');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={template ? 'Edit assessment type' : 'New assessment type'}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save}>
            {template ? 'Save changes' : 'Create assessment type'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" required htmlFor={ids.name} error={submitted ? nameError : null}>
            <Input id={ids.name} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Spelling inventory" />
          </Field>
          <Field label="Description" htmlFor={ids.desc} hint="Optional. Shown when recording.">
            <Textarea id={ids.desc} value={description} onChange={(e) => setDescription(e.target.value)} rows={1} />
          </Field>
        </div>
        {template && inUse > 0 && (
          <p className="rounded-md bg-amber-soft px-3 py-2 text-[12.5px] text-amber-ink">
            {inUse} assessment{inUse === 1 ? ' uses' : 's use'} this type. Renaming fields is safe. Removing a field hides its values in those assessments.
          </p>
        )}
        <div>
          <p className="label">Fields</p>
          <ol className="space-y-2">
            {fields.map((f, i) => (
              <li key={f.id} className="rounded-md border border-line bg-surface-2 p-3">
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                  <div>
                    <label className="sr-only" htmlFor={`fl-${f.id}`}>
                      Field {i + 1} label
                    </label>
                    <Input id={`fl-${f.id}`} value={f.label} placeholder={`Field ${i + 1} label`} onChange={(e) => update(i, { label: e.target.value })} aria-invalid={(submitted && !!fieldErrors[i]) || undefined} />
                  </div>
                  <div>
                    <label className="sr-only" htmlFor={`fk-${f.id}`}>
                      Field {i + 1} type
                    </label>
                    <Select id={`fk-${f.id}`} value={f.kind} onChange={(e) => update(i, { kind: e.target.value as FieldKind })}>
                      {Object.entries(KIND_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    {f.kind === 'rating' && (
                      <>
                        <label className="sr-only" htmlFor={`fs-${f.id}`}>
                          Rating scale
                        </label>
                        <Select id={`fs-${f.id}`} value={f.scaleId ?? settings.ratingScales[0].id} onChange={(e) => update(i, { scaleId: e.target.value })}>
                          {settings.ratingScales.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </Select>
                      </>
                    )}
                    {f.kind === 'number' && <Input aria-label="Unit" value={f.unit ?? ''} placeholder="Unit (optional)" onChange={(e) => update(i, { unit: e.target.value })} />}
                    {f.kind === 'score' && <NumberInput ariaLabel="Default total" value={f.defaultTotal ?? null} onChange={(v) => update(i, { defaultTotal: v ?? undefined })} placeholder="Default total (optional)" step={1} />}
                  </div>
                  <div className="flex items-center">
                    <IconButton icon={ArrowUp} label="Move field up" disabled={i === 0} onClick={() => move(i, -1)} />
                    <IconButton icon={ArrowDown} label="Move field down" disabled={i === fields.length - 1} onClick={() => move(i, 1)} />
                    <IconButton icon={Trash2} label="Remove field" onClick={() => setFields((fs) => fs.filter((_, j) => j !== i))} className="hover:text-danger" />
                  </div>
                </div>
                {submitted && fieldErrors[i] && <p className="mt-1 text-[12.5px] text-danger">{fieldErrors[i]}</p>}
              </li>
            ))}
          </ol>
          {submitted && noFields && <p className="mt-1 text-[12.5px] text-danger">Add at least one field.</p>}
          <Button size="sm" icon={Plus} className="mt-2" onClick={() => setFields((fs) => [...fs, blankField()])}>
            Add field
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// ---------- Benchmarks ----------

function benchmarkFieldOptions(t: AssessmentTemplate | undefined): { id: string; label: string }[] {
  if (!t) return [];
  const out: { id: string; label: string }[] = [];
  if (t.category === 'fluency') {
    out.push({ id: 'wcpm', label: 'Words correct per minute' }, { id: 'accuracy', label: 'Accuracy (%)' });
  }
  for (const f of t.fields) {
    if (f.kind === 'score') out.push({ id: f.id, label: `${f.label} (%)` });
    if (f.kind === 'number') out.push({ id: f.id, label: f.label + (f.unit ? ` (${f.unit})` : '') });
  }
  return out;
}

export function BenchmarkManager() {
  const { confirm, toast } = useUi();
  const templates = useTemplates();
  const benchmarks = useLiveQuery(() => db.benchmarks.toArray(), []) ?? [];
  const [editing, setEditing] = useState<Benchmark | null>(null);
  const [open, setOpen] = useState(false);

  const fieldLabel = (b: Benchmark) => benchmarkFieldOptions(templates.find((t) => t.id === b.templateId)).find((f) => f.id === b.fieldId)?.label ?? b.fieldId;
  const sorted = [...benchmarks].sort((a, b) => a.templateId.localeCompare(b.templateId) || a.fieldId.localeCompare(b.fieldId) || (a.grade ?? '').localeCompare(b.grade ?? ''));

  return (
    <Card
      title="Benchmarks"
      description="Optional reference points that you or your school choose. They appear on assessment results and progress charts. The application does not provide or recommend benchmark values."
      actions={
        <Button
          size="sm"
          variant="primary"
          icon={Plus}
          onClick={() => {
            setEditing(null);
            setOpen(true);
          }}
        >
          Add benchmark
        </Button>
      }
      bodyClassName={sorted.length ? '!p-0' : undefined}
    >
      {sorted.length === 0 ? (
        <EmptyState icon={Gauge} title="No benchmarks" compact>
          For example, add your district's words-correct-per-minute goal for a grade, or a mastery criterion for a phonics score.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th scope="col">Assessment</th>
                <th scope="col">Measure</th>
                <th scope="col">Grade</th>
                <th scope="col">Value</th>
                <th scope="col">Label</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((b) => (
                <tr key={b.id}>
                  <td>{templates.find((t) => t.id === b.templateId)?.name ?? 'Removed type'}</td>
                  <td>{fieldLabel(b)}</td>
                  <td>{b.grade ? gradeLabel(b.grade) : <span className="text-muted">All grades</span>}</td>
                  <td className="font-medium tabular-nums">{b.value}</td>
                  <td>
                    {b.label}
                    {b.note && <span className="block text-[12px] text-muted">{b.note}</span>}
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <IconButton
                      icon={Pencil}
                      label="Edit benchmark"
                      onClick={() => {
                        setEditing(b);
                        setOpen(true);
                      }}
                    />
                    <IconButton
                      icon={Trash2}
                      label="Delete benchmark"
                      className="hover:text-danger"
                      onClick={async () => {
                        if (await confirm({ title: 'Delete benchmark?', tone: 'danger', confirmLabel: 'Delete', message: `"${b.label}" will be removed. Assessments are not affected.` })) {
                          await deleteBenchmark(b.id);
                          toast('Benchmark deleted');
                        }
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <BenchmarkModal open={open} onClose={() => setOpen(false)} benchmark={editing} />
    </Card>
  );
}

function BenchmarkModal({ open, onClose, benchmark }: { open: boolean; onClose: () => void; benchmark: Benchmark | null }) {
  const { settings } = useSettings();
  const { toast } = useUi();
  const templates = useTemplates();
  const eligible = templates.filter((t) => benchmarkFieldOptions(t).length > 0);
  const [templateId, setTemplateId] = useState('');
  const [fieldId, setFieldId] = useState('');
  const [grade, setGrade] = useState('');
  const [value, setValue] = useState<number | null>(null);
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const ids = { t: useFieldId('bt'), f: useFieldId('bf'), g: useFieldId('bg'), v: useFieldId('bv'), l: useFieldId('bl'), n: useFieldId('bn') };

  useEffect(() => {
    if (!open) return;
    setSubmitted(false);
    const t = benchmark?.templateId ?? 'tpl-fluency';
    setTemplateId(t);
    setFieldId(benchmark?.fieldId ?? benchmarkFieldOptions(templates.find((x) => x.id === t))[0]?.id ?? '');
    setGrade(benchmark?.grade ?? '');
    setValue(benchmark?.value ?? null);
    setLabel(benchmark?.label ?? '');
    setNote(benchmark?.note ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, benchmark]);

  const fieldOptions = benchmarkFieldOptions(templates.find((t) => t.id === templateId));
  const errors = {
    field: !fieldId ? 'Choose a measure.' : null,
    value: value === null ? 'Enter a value.' : null,
    label: !label.trim() ? 'Enter a label, e.g. "Spring goal".' : null,
  };

  const save = async () => {
    setSubmitted(true);
    if (errors.field || errors.value || errors.label) return;
    await saveBenchmark({ id: benchmark?.id, templateId, fieldId, grade: grade || undefined, value: value as number, label: label.trim(), note: note.trim() || undefined });
    toast(benchmark ? 'Benchmark updated' : 'Benchmark added');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={benchmark ? 'Edit benchmark' : 'Add benchmark'}
      description="Use a value your school or program has chosen. Percent measures are entered as a number from 0 to 100."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save}>
            Save benchmark
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Assessment" htmlFor={ids.t}>
          <Select
            id={ids.t}
            value={templateId}
            onChange={(e) => {
              setTemplateId(e.target.value);
              setFieldId(benchmarkFieldOptions(templates.find((t) => t.id === e.target.value))[0]?.id ?? '');
            }}
          >
            {eligible.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Measure" htmlFor={ids.f} error={submitted ? errors.field : null}>
          <Select id={ids.f} value={fieldId} onChange={(e) => setFieldId(e.target.value)}>
            {fieldOptions.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Grade" htmlFor={ids.g} hint="Optional. Leave as all grades to apply everywhere.">
          <Select id={ids.g} value={grade} onChange={(e) => setGrade(e.target.value)}>
            <option value="">All grades</option>
            {settings.grades.map((g) => (
              <option key={g} value={g}>
                {gradeLabel(g)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Value" required htmlFor={ids.v} error={submitted ? errors.value : null}>
          <NumberInput id={ids.v} value={value} onChange={setValue} />
        </Field>
        <Field label="Label" required htmlFor={ids.l} error={submitted ? errors.label : null} className="sm:col-span-2">
          <Input id={ids.l} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. District spring goal" />
        </Field>
        <Field label="Note" htmlFor={ids.n} hint="Optional. Where the value comes from." className="sm:col-span-2">
          <Input id={ids.n} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
