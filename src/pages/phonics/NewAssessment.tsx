import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Play, PlayCircle, Printer, Trash2 } from 'lucide-react';
import { Button, Checkbox, EmptyState, Field, Input, Notice, PageHeader, Segmented, Select } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { navigate } from '../../app/router';
import { useSettings, useUi } from '../../app/context';
import { useStudents, useStudentMap } from '../../app/data';
import { db } from '../../lib/db';
import { todayISO } from '../../lib/dates';
import { fullName } from '../../lib/insights';
import { PHONICS_SKILL_SETS } from '../../lib/importer/skillSets';
import { MODE_LABEL } from '../../lib/phonics/labels';
import { overall, scoreSession, taskMax, tasksFor } from '../../lib/phonics/scoring';
import { deleteDraft, startAssessment } from '../../lib/phonics/store';
import type { AssessmentMode, PhonicsDraft } from '../../lib/phonics/types';
import { PhonicsSubnav, useConfigs, useForms } from './parts';
import { printHref } from './PrintForms';

export function NewAssessmentPage({ query }: { query: URLSearchParams }) {
  const { settings } = useSettings();
  const { toast } = useUi();
  const students = useStudents() ?? [];
  const forms = useForms();
  const configs = useConfigs();
  const [studentId, setStudentId] = useState(query.get('student') ?? '');
  const [date, setDate] = useState(todayISO());
  const [formId, setFormId] = useState(query.get('form') ?? settings.phonics.defaultFormId);
  const [mode, setMode] = useState<AssessmentMode>((query.get('mode') as AssessmentMode) || 'full');
  const [single, setSingle] = useState(Number(query.get('set')) || 1);
  const [configId, setConfigId] = useState(query.get('config') ?? '');
  const [selected, setSelected] = useState<number[]>([1, 2, 3]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const form = forms.find((f) => f.id === formId) ?? forms[0];
  const config = configs.find((c) => c.id === configId);
  useEffect(() => {
    if (config) {
      setSelected(config.skillSets);
      if (config.formId && forms.some((f) => f.id === config.formId)) setFormId(config.formId);
    }
    // Runs when the chosen saved assessment is available (teacher-made ones load after the first render).
  }, [config?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const sets = mode === 'full' ? PHONICS_SKILL_SETS.map((s) => s.id) : mode === 'single' ? [single] : selected;
  const available = new Set(form?.tasks.map((t) => t.skillSet) ?? []);
  const missing = sets.filter((n) => !available.has(n));
  const items = form ? form.tasks.filter((t) => sets.includes(t.skillSet)).reduce((n, t) => n + t.items.length, 0) : 0;

  const start = async () => {
    setError('');
    if (!studentId) return setError('Choose a student.');
    if (!form) return setError('Choose a form.');
    if (!sets.filter((n) => available.has(n)).length) return setError('Choose at least one skill set that this form includes.');
    setBusy(true);
    try {
      const d = await startAssessment({
        studentId,
        date,
        form,
        mode,
        skillSets: sets,
        configId: mode === 'selected' ? config?.id : undefined,
        configName: mode === 'selected' && config && config.skillSets.join() === [...selected].sort((a, b) => a - b).join() ? config.name : undefined,
        fontSize: settings.phonics.fontSize,
      });
      navigate(`/phonics/session/${d.id}`);
    } catch (e) {
      setError((e as Error).message);
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Quick Phonics Assessment"
        crumbs={[{ label: 'Assessments', href: '#/assessments' }, { label: 'Quick Phonics Assessment' }]}
        description="An individual phonics assessment across 13 skill sets, scored item by item. The items are original to this application; results are a record of what the student read, not standardized scores."
      />
      <PhonicsSubnav active="new" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="card p-5" aria-label="New assessment">
          <h2 className="mb-4 text-[15px] font-semibold text-heading">New assessment</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Student" required htmlFor="qpa-student">
              <StudentSelect id="qpa-student" students={students} value={studentId} onChange={setStudentId} />
            </Field>
            <Field label="Assessment date" required htmlFor="qpa-date">
              <Input id="qpa-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field label="Form" htmlFor="qpa-form" hint={form ? `${form.builtIn ? 'Built-in' : 'Your item set'} · version ${form.version}` : undefined}>
              <Select id="qpa-form" value={form?.id ?? ''} onChange={(e) => setFormId(e.target.value)}>
                {forms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                    {f.builtIn ? '' : ' (your item set)'}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Assessment mode">
              <Segmented<AssessmentMode>
                label="Assessment mode"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'full', label: 'Full assessment' },
                  { value: 'single', label: 'One skill set' },
                  { value: 'selected', label: 'Selected skill sets' },
                ]}
              />
            </Field>
          </div>

          {mode === 'single' && (
            <Field label="Skill set" htmlFor="qpa-single" className="mt-4">
              <Select id="qpa-single" value={single} onChange={(e) => setSingle(Number(e.target.value))}>
                {PHONICS_SKILL_SETS.map((s) => (
                  <option key={s.id} value={s.id}>
                    Skill Set {s.id}: {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {mode === 'selected' && (
            <div className="mt-4 space-y-3">
              <Field label="Start from a saved assessment (optional)" htmlFor="qpa-config">
                <Select id="qpa-config" value={configId} onChange={(e) => setConfigId(e.target.value)}>
                  <option value="">Choose skill sets below</option>
                  {configs
                    .filter((c) => c.id !== 'qpc-full')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.skillSets.join(', ')})
                      </option>
                    ))}
                </Select>
              </Field>
              <fieldset>
                <legend className="label">Skill sets</legend>
                <div className="grid gap-1.5 sm:grid-cols-2" data-testid="qpa-set-choices">
                  {PHONICS_SKILL_SETS.map((s) => (
                    <Checkbox
                      key={s.id}
                      checked={selected.includes(s.id)}
                      onChange={(on) => setSelected(on ? [...selected, s.id] : selected.filter((x) => x !== s.id))}
                      label={`${s.id}. ${s.name}`}
                    />
                  ))}
                </div>
              </fieldset>
            </div>
          )}

          {form && (
            <div className="mt-5 rounded-md border border-line bg-surface-2 p-3 text-[13px]">
              <p className="font-medium text-heading">
                {sets.length} skill set{sets.length === 1 ? '' : 's'} · {items} items
              </p>
              <ul className="mt-1 grid gap-0.5 text-soft sm:grid-cols-2">
                {sets
                  .filter((n) => available.has(n))
                  .map((n) => (
                    <li key={n}>
                      {n}. {PHONICS_SKILL_SETS[n - 1].name}:{' '}
                      {tasksFor(form, n)
                        .map((t) => `Task ${t.label} /${taskMax(t)}`)
                        .join(', ')}
                    </li>
                  ))}
              </ul>
              {missing.length > 0 && <p className="mt-2 text-amber-ink">This item set has no items for skill set{missing.length === 1 ? '' : 's'} {missing.join(', ')}; they will be left out.</p>}
            </div>
          )}
          {error && (
            <p className="mt-3 text-[13px] text-danger" role="alert">
              {error}
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button variant="primary" icon={Play} onClick={() => void start()} disabled={busy} data-testid="qpa-start">
              Start assessment
            </Button>
            <Button icon={Printer} onClick={() => (window.location.hash = printHref(form.id, sets.filter((n) => form.tasks.some((t) => t.skillSet === n)), 'teacher', studentId))} data-testid="qpa-print-forms">
              Print paper forms
            </Button>
            <span className="text-[12.5px] text-muted">Responses are saved as you go. You can pause and resume at any time.</span>
          </div>
        </section>
        <aside className="space-y-5">
          <Drafts studentId={studentId} />
          <Notice tone="blue" title="How it works">
            Show the student the items on a second screen or in full-screen view while you score on this screen. The student view shows only the letters and words: no answers, scores or notes.
          </Notice>
        </aside>
      </div>
    </>
  );
}

/** Paused and unfinished assessments. */
export function Drafts({ studentId, compact }: { studentId?: string; compact?: boolean }) {
  const { fmt } = useSettings();
  const { confirm, toast } = useUi();
  const studentMap = useStudentMap();
  const drafts = useLiveQuery(async () => (await db.phonicsDrafts.toArray()).filter((d) => !studentId || d.studentId === studentId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [studentId]);
  const list = drafts ?? [];
  const progress = (d: PhonicsDraft) => {
    const o = overall(scoreSession(d));
    return `${o.setsComplete} of ${o.setsTotal} skill sets complete · ${o.itemsScored}/${o.itemsTotal} items`;
  };
  return (
    <section className="card p-4" aria-label="Unfinished assessments" data-testid="qpa-drafts">
      <h2 className="mb-2 text-[14px] font-semibold text-heading">Unfinished assessments</h2>
      {list.length === 0 ? (
        <EmptyState icon={PlayCircle} title="No unfinished assessments" compact={compact}>
          Paused assessments appear here so you can resume them.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((d) => {
            const s = studentMap.get(d.studentId);
            return (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5" data-testid="qpa-draft-row">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-medium text-heading">
                    {s ? fullName(s) : 'Deleted student'} · {d.editingAssessmentId ? 'Editing a saved result' : d.configName ?? MODE_LABEL[d.mode]}
                  </p>
                  <p className="text-[12px] text-muted">
                    {fmt(d.date)} · {d.form.name} · {progress(d)}
                    {d.pausedAt ? ' · paused' : ''}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="primary" icon={Play} onClick={() => navigate(`/phonics/session/${d.id}`)}>
                    Resume
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={Trash2}
                    aria-label="Discard this unfinished assessment"
                    onClick={async () => {
                      if (await confirm({ title: 'Discard this unfinished assessment?', message: 'Its responses will be deleted. Saved results are not affected.', confirmLabel: 'Discard', tone: 'danger' })) {
                        await deleteDraft(d.id);
                        toast('Unfinished assessment discarded');
                      }
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
