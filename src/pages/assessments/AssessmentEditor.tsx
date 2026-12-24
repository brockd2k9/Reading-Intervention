import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Info, Timer } from 'lucide-react';
import { db } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import { useStudents, useTemplates } from '../../app/data';
import { navigate } from '../../app/router';
import { saveAssessment } from '../../lib/repo';
import { calculateFluency, formatDuration, isScore, parseDuration, scorePercent, validateScore, wordsPerMinute } from '../../lib/calc';
import { isValidISODate, todayISO } from '../../lib/dates';
import { fullName } from '../../lib/insights';
import type { Assessment, AssessmentField, AssessmentTemplate, FieldValue, ScoreValue } from '../../lib/types';
import { Button, Card, Field, Input, Notice, PageHeader, Select, Spinner, Textarea, cx, useFieldId } from '../../components/ui';
import { NatureTag, NumberInput, StudentSelect } from '../../components/domain';

export const ASSESSMENT_TYPE_SUGGESTIONS = [
  'Screening',
  'Benchmark - Fall',
  'Benchmark - Winter',
  'Benchmark - Spring',
  'Progress monitoring',
  'Diagnostic',
  'Informal check',
];

interface FluencyDraft {
  passage: string;
  passageLevel: string;
  timeText: string;
  wordsAttempted: number | null;
  errors: number | null;
}

const emptyFluency: FluencyDraft = { passage: '', passageLevel: '', timeText: '', wordsAttempted: null, errors: null };

export function RatingPicker({
  labels,
  value,
  onChange,
  label,
}: {
  labels: string[];
  value: number | null;
  onChange: (v: number | null) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      <button
        type="button"
        role="radio"
        aria-checked={value === null}
        onClick={() => onChange(null)}
        className={cx(
          'rounded-md border px-2.5 py-1 text-[12.5px] transition-colors',
          value === null ? 'border-line-strong bg-surface-3 text-ink' : 'border-dashed border-line-strong text-muted hover:text-ink',
        )}
      >
        Not assessed
      </button>
      {labels.map((l, i) => (
        <button
          key={l + i}
          type="button"
          role="radio"
          aria-checked={value === i}
          onClick={() => onChange(i)}
          className={cx(
            'rounded-md border px-2.5 py-1 text-[12.5px] font-medium transition-colors',
            value === i ? 'border-primary bg-primary text-primary-fg' : 'border-line-strong bg-surface text-soft hover:border-blue hover:text-ink',
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function ScoreInput({ field, value, onChange }: { field: AssessmentField; value: ScoreValue; onChange: (v: ScoreValue) => void }) {
  const err = validateScore(value);
  const pct = scorePercent(value);
  const id = useFieldId('score');
  return (
    <div className="grid grid-cols-[1fr_auto] items-start gap-x-4 gap-y-1 border-b border-line py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_260px_70px]">
      <label htmlFor={id} className="pt-2 text-sm font-medium text-ink">
        {field.label}
        {field.help && <span className="block text-[12px] font-normal text-muted">{field.help}</span>}
      </label>
      <div className="flex items-center gap-2">
        <NumberInput id={id} ariaLabel={`${field.label} items correct`} value={value.correct} onChange={(c) => onChange({ ...value, correct: c, total: value.total ?? field.defaultTotal ?? null })} placeholder="Correct" invalid={!!err} step={1} />
        <span className="text-muted">of</span>
        <NumberInput ariaLabel={`${field.label} items given`} value={value.total} onChange={(t) => onChange({ ...value, total: t })} placeholder="Given" invalid={!!err} step={1} />
      </div>
      <span className="hidden pt-2 text-right text-sm font-medium text-heading tabular-nums sm:block">{pct !== null ? `${pct}%` : ''}</span>
      {err && (
        <p className="col-span-full text-[12.5px] text-danger" role="alert">
          {err}
        </p>
      )}
    </div>
  );
}

export function AssessmentEditor({ id, query }: { id?: string; query: URLSearchParams }) {
  const { scale } = useSettings();
  const { toast } = useUi();
  const templates = useTemplates();
  const activeStudents = useStudents(false);
  const allStudents = useStudents(true);
  const existing = useLiveQuery(async () => (id ? (await db.assessments.get(id)) ?? null : null), [id]);

  const [studentId, setStudentId] = useState(query.get('student') ?? '');
  const [templateId, setTemplateId] = useState(query.get('template') ?? 'tpl-phonics');
  const [date, setDate] = useState(todayISO());
  const [assessmentType, setAssessmentType] = useState('Progress monitoring');
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [fluency, setFluency] = useState<FluencyDraft>(emptyFluency);
  const [notes, setNotes] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);

  const ids = { student: useFieldId('st'), tpl: useFieldId('tpl'), date: useFieldId('date'), type: useFieldId('type'), notes: useFieldId('notes'), passage: useFieldId('psg'), level: useFieldId('lvl'), time: useFieldId('time'), words: useFieldId('words'), errors: useFieldId('errs'), typeList: useFieldId('typelist') };

  useEffect(() => {
    if (!existing || loadedId === existing.id) return;
    setLoadedId(existing.id);
    setStudentId(existing.studentId);
    setTemplateId(existing.templateId);
    setDate(existing.date);
    setAssessmentType(existing.assessmentType ?? '');
    setValues(existing.values ?? {});
    setNotes(existing.notes ?? '');
    if (existing.fluency) {
      setFluency({
        passage: existing.fluency.passage ?? '',
        passageLevel: existing.fluency.passageLevel ?? '',
        timeText: formatDuration(existing.fluency.seconds),
        wordsAttempted: existing.fluency.wordsAttempted,
        errors: existing.fluency.errors,
      });
    }
  }, [existing, loadedId]);

  const template: AssessmentTemplate | undefined = templates.find((t) => t.id === templateId);
  const isFluency = template?.category === 'fluency';
  const seconds = parseDuration(fluency.timeText);
  const calc = calculateFluency({ seconds, wordsAttempted: fluency.wordsAttempted, errors: fluency.errors });
  const fluencyTouched = !!(fluency.timeText || fluency.wordsAttempted !== null || fluency.errors !== null);
  const timeInvalid = !!fluency.timeText && seconds === null;

  const studentOptions = useMemo(() => {
    const list = activeStudents ?? [];
    if (!studentId || list.some((s) => s.id === studentId)) return list;
    const extra = (allStudents ?? []).find((s) => s.id === studentId);
    return extra ? [...list, extra] : list;
  }, [activeStudents, allStudents, studentId]);

  const fieldErrors = (template?.fields ?? [])
    .filter((f) => f.kind === 'score' && isScore(values[f.id]))
    .map((f) => validateScore(values[f.id] as ScoreValue))
    .filter(Boolean);

  const hasResult =
    (isFluency && fluencyTouched) ||
    (template?.fields ?? []).some((f) => {
      const v = values[f.id];
      if (v === null || v === undefined || v === '') return false;
      if (isScore(v)) return v.correct !== null || v.total !== null;
      if (typeof v === 'string') return v.trim().length > 0;
      return true;
    });

  const problems: string[] = [];
  if (!studentId) problems.push('Choose a student.');
  if (!template) problems.push('Choose an assessment type.');
  if (!isValidISODate(date)) problems.push('Enter a valid assessment date.');
  if (!hasResult) problems.push('Enter at least one result.');
  if (fieldErrors.length) problems.push('Fix the highlighted scores.');
  if (isFluency && fluencyTouched && calc.errors.length) problems.push('Complete the fluency timing details or clear them.');
  if (timeInvalid) problems.push('Enter reading time as minutes:seconds (1:30) or seconds (90).');

  const setValue = (fid: string, v: FieldValue) => setValues((prev) => ({ ...prev, [fid]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (problems.length || !template) return;
    setSaving(true);
    try {
      // Only keep values for fields in this template (template may have been switched).
      const kept: Record<string, FieldValue> = {};
      for (const f of template.fields) {
        const v = values[f.id];
        if (v === undefined || v === null || v === '') continue;
        if (isScore(v) && v.correct === null && v.total === null) continue;
        kept[f.id] = typeof v === 'string' ? v.trim() : v;
      }
      const rec: Omit<Assessment, 'id' | 'createdAt' | 'updatedAt'> & { id?: string } = {
        id: existing?.id,
        studentId,
        templateId: template.id,
        category: template.category,
        date,
        assessmentType: assessmentType.trim(),
        values: kept,
        notes: notes.trim() || undefined,
        isSample: existing?.isSample,
      };
      if (isFluency) {
        rec.fluency = {
          passage: fluency.passage.trim(),
          passageLevel: fluency.passageLevel.trim() || undefined,
          seconds,
          wordsAttempted: fluency.wordsAttempted,
          errors: fluency.errors,
          wcpm: calc.wcpm,
          accuracy: calc.accuracy,
        };
      }
      const saved = await saveAssessment(rec);
      toast(existing ? 'Assessment updated' : 'Assessment recorded');
      navigate(`/assessments/${saved.id}`);
    } catch (err) {
      toast(`Could not save the assessment: ${err instanceof Error ? err.message : String(err)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (id && existing === undefined) return <Spinner />;
  if (id && existing === null) {
    return (
      <>
        <PageHeader title="Assessment not found" crumbs={[{ label: 'Assessments', href: '#/assessments' }, { label: 'Not found' }]} />
        <Notice tone="amber" icon={AlertTriangle}>
          This assessment no longer exists. It may have been deleted. <a href="#/assessments" className="underline">Back to assessments</a>
        </Notice>
      </>
    );
  }
  if (existing?.quickPhonics) {
    return (
      <>
        <PageHeader title="Edit Quick Phonics result" crumbs={[{ label: 'Assessments', href: '#/assessments' }, { label: 'Edit' }]} />
        <Notice tone="blue" icon={Info}>
          This result was scored item by item in the Quick Phonics Assessment. Change it there so the item scores, task totals and skill set totals stay consistent.{' '}
          <a href={`#/phonics/results/${existing.id}`} className="underline">
            Open the result
          </a>
        </Notice>
      </>
    );
  }
  if (existing?.fluency?.details) {
    return (
      <>
        <PageHeader title="Fluency assessment" crumbs={[{ label: 'Assessments', href: '#/assessments' }, { label: 'Fluency assessment' }]} />
        <Notice tone="blue" icon={AlertTriangle}>
          This reading was scored word by word on the Fluency Assessment screen, so it is changed on its result page (use “Edit”).{' '}
          <a href={`#/fluency/results/${existing.id}`} className="underline">Open the result</a>
        </Notice>
      </>
    );
  }
  if (existing?.imported) {
    return (
      <>
        <PageHeader title="Imported assessment" crumbs={[{ label: 'Assessments', href: '#/assessments' }, { label: 'Imported assessment' }]} />
        <Notice tone="blue" icon={AlertTriangle}>
          This result was graded question by question with the Assessment Importer, so its scores are changed on the result page (use “Adjust scores”).{' '}
          <a href={`#/assessments/${existing.id}`} className="underline">Open the result</a>
        </Notice>
      </>
    );
  }

  const student = studentOptions.find((s) => s.id === studentId);

  return (
    <>
      <PageHeader
        title={existing ? 'Edit assessment' : 'Record assessment'}
        description={
          existing
            ? 'Changes update this assessment only. Other assessments in the student history are not affected.'
            : 'Each assessment is saved as a new dated record, so earlier results are always kept.'
        }
        crumbs={[
          { label: 'Assessments', href: '#/assessments' },
          ...(existing ? [{ label: 'Assessment', href: `#/assessments/${existing.id}` }] : []),
          { label: existing ? 'Edit' : 'Record' },
        ]}
      />
      {studentOptions.length === 0 && !existing ? (
        <Notice tone="blue" icon={Info} title="Add a student first">
          Assessments are recorded for a student. <a href="#/students?new=1" className="font-medium underline">Add a student</a> to get started.
        </Notice>
      ) : (
        <form onSubmit={submit} noValidate className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-5">
            <Card title="Assessment details">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Student" required htmlFor={ids.student} error={submitted && !studentId ? 'Choose a student.' : null}>
                  <StudentSelect id={ids.student} students={studentOptions} value={studentId} onChange={setStudentId} invalid={submitted && !studentId} />
                </Field>
                <Field label="Assessment" required htmlFor={ids.tpl} hint={template?.builtIn === false ? 'Custom assessment type' : undefined}>
                  <Select id={ids.tpl} value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                    <optgroup label="Built-in">
                      {templates
                        .filter((t) => t.builtIn && !t.managedBy)
                        .map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                    </optgroup>
                    {templates.some((t) => !t.builtIn && !t.importTemplateId) && (
                      <optgroup label="Custom">
                        {templates
                          .filter((t) => !t.builtIn && !t.importTemplateId)
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </Select>
                </Field>
                <Field label="Assessment date" required htmlFor={ids.date} error={submitted && !isValidISODate(date) ? 'Enter a valid date.' : null}>
                  <Input id={ids.date} type="date" value={date} onChange={(e) => setDate(e.target.value)} max="2100-12-31" />
                </Field>
                <Field label="Assessment type" htmlFor={ids.type} hint="Choose a suggestion or type your own.">
                  <Input id={ids.type} list={ids.typeList} value={assessmentType} onChange={(e) => setAssessmentType(e.target.value)} />
                  <datalist id={ids.typeList}>
                    {ASSESSMENT_TYPE_SUGGESTIONS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </Field>
              </div>
              {template?.description && <p className="mt-4 text-[13px] text-muted">{template.description}</p>}
            </Card>

            {isFluency && (
              <Card title="Oral reading fluency" description="Words correct per minute and accuracy are calculated as you type.">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Passage name" htmlFor={ids.passage}>
                    <Input id={ids.passage} value={fluency.passage} onChange={(e) => setFluency({ ...fluency, passage: e.target.value })} placeholder="e.g. The Garden Hose" />
                  </Field>
                  <Field label="Passage level or difficulty" htmlFor={ids.level} hint="Your own label, e.g. Grade 2, Level J.">
                    <Input id={ids.level} value={fluency.passageLevel} onChange={(e) => setFluency({ ...fluency, passageLevel: e.target.value })} />
                  </Field>
                  <Field label="Reading time" htmlFor={ids.time} hint={seconds !== null ? `${seconds} seconds (${formatDuration(seconds)})` : 'Minutes:seconds (1:00) or seconds (60).'} error={timeInvalid ? 'Use minutes:seconds such as 1:30, or seconds such as 90.' : null}>
                    <div className="relative">
                      <Timer size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" aria-hidden />
                      <Input id={ids.time} className="pl-9" value={fluency.timeText} onChange={(e) => setFluency({ ...fluency, timeText: e.target.value })} placeholder="1:00" aria-invalid={timeInvalid || undefined} inputMode="numeric" />
                    </div>
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Words attempted" htmlFor={ids.words}>
                      <NumberInput id={ids.words} value={fluency.wordsAttempted} onChange={(v) => setFluency({ ...fluency, wordsAttempted: v })} step={1} />
                    </Field>
                    <Field label="Errors" htmlFor={ids.errors}>
                      <NumberInput id={ids.errors} value={fluency.errors} onChange={(v) => setFluency({ ...fluency, errors: v })} step={1} />
                    </Field>
                  </div>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <CalcStat label="Words correct per minute" value={calc.wcpm} />
                  <CalcStat label="Accuracy" value={calc.accuracy} suffix="%" />
                  <CalcStat label="Words attempted per minute" value={wordsPerMinute(fluency.wordsAttempted, seconds)} />
                </div>
                {fluencyTouched && calc.errors.length > 0 && (
                  <ul className="mt-3 space-y-0.5 text-[12.5px] text-danger" role="alert">
                    {calc.errors.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                )}
                <p className="mt-4 flex items-start gap-2 text-[12.5px] text-muted">
                  <Info size={14} className="mt-0.5 shrink-0" aria-hidden />
                  Reading rate is one indicator. Consider it alongside accuracy, expression, phrasing and comprehension. It does not measure reading ability on its own.
                </p>
              </Card>
            )}

            {template && template.fields.length > 0 && (
              <Card
                title={isFluency ? 'Reading quality' : 'Results'}
                description={isFluency ? 'Teacher ratings of expression and phrasing.' : 'Leave anything you did not assess blank.'}
              >
                <FieldsEditor template={template} values={values} setValue={setValue} scale={scale} />
              </Card>
            )}

            <Card title="Notes">
              <Field label="Notes and observations" htmlFor={ids.notes} hint="Optional. Behaviours, error patterns, conditions of testing.">
                <Textarea id={ids.notes} value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} />
              </Field>
            </Card>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-0 lg:self-start">
            <div className="card p-5">
              <p className="text-[13px] font-semibold text-heading">Summary</p>
              <dl className="mt-3 space-y-2 text-[13px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Student</dt>
                  <dd className="text-right text-ink">{student ? fullName(student) : '—'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Assessment</dt>
                  <dd className="text-right text-ink">{template?.name ?? '—'}</dd>
                </div>
                {isFluency && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">WCPM / accuracy</dt>
                    <dd className="text-right text-ink tabular-nums">
                      {calc.wcpm ?? '—'} / {calc.accuracy !== null ? `${calc.accuracy}%` : '—'}
                    </dd>
                  </div>
                )}
              </dl>
              {submitted && problems.length > 0 && (
                <ul className="mt-4 space-y-1 rounded-md bg-danger-soft px-3 py-2 text-[12.5px] text-danger-ink" role="alert">
                  {problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex flex-col gap-2">
                <Button type="submit" variant="primary" disabled={saving}>
                  {existing ? 'Save changes' : 'Save assessment'}
                </Button>
                <Button onClick={() => (existing ? navigate(`/assessments/${existing.id}`) : history.length > 1 ? history.back() : navigate('/assessments'))}>Cancel</Button>
              </div>
            </div>
            <p className="px-1 text-[12px] text-muted">
              This application records the results of assessments you give. It does not provide standardized or validated assessments, and it does not score or diagnose students.
            </p>
          </aside>
        </form>
      )}
    </>
  );
}

function CalcStat({ label, value, suffix = '' }: { label: string; value: number | null; suffix?: string }) {
  return (
    <div className="rounded-md border border-line bg-surface-2 px-4 py-3">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold text-heading tabular-nums" aria-live="polite">
        {value === null ? '—' : `${value}${suffix}`}
      </p>
    </div>
  );
}

function FieldsEditor({
  template,
  values,
  setValue,
  scale,
}: {
  template: AssessmentTemplate;
  values: Record<string, FieldValue>;
  setValue: (id: string, v: FieldValue) => void;
  scale: ReturnType<typeof useSettings>['scale'];
}) {
  const scores = template.fields.filter((f) => f.kind === 'score');
  const others = template.fields.filter((f) => f.kind !== 'score');
  return (
    <div className="space-y-5">
      {scores.length > 0 && (
        <div>
          <div className="mb-1 flex items-center gap-2">
            <NatureTag nature="measured" />
            <span className="text-[12.5px] text-muted">Items correct out of items given</span>
          </div>
          {scores.map((f) => {
            const v = values[f.id];
            const sv: ScoreValue = isScore(v) ? v : { correct: null, total: null };
            return <ScoreInput key={f.id} field={f} value={sv} onChange={(nv) => setValue(f.id, nv)} />;
          })}
        </div>
      )}
      {others.map((f) => (
        <OtherField key={f.id} field={f} value={values[f.id]} onChange={(v) => setValue(f.id, v)} scale={scale} />
      ))}
    </div>
  );
}

function OtherField({
  field,
  value,
  onChange,
  scale,
}: {
  field: AssessmentField;
  value: FieldValue | undefined;
  onChange: (v: FieldValue) => void;
  scale: ReturnType<typeof useSettings>['scale'];
}) {
  const id = useFieldId('fld');
  const nature = field.kind === 'number' ? 'measured' : field.kind === 'rating' ? 'rated' : 'observation';
  const header = (
    <div className="mb-1.5 flex flex-wrap items-center gap-2">
      <label htmlFor={field.kind === 'rating' ? undefined : id} className="text-sm font-medium text-ink" id={`${id}-l`}>
        {field.label}
      </label>
      <NatureTag nature={nature} />
    </div>
  );
  return (
    <div className="border-t border-line pt-4 first:border-t-0 first:pt-0">
      {header}
      {field.kind === 'rating' && (
        <RatingPicker label={field.label} labels={scale(field.scaleId ?? 'general').labels} value={typeof value === 'number' ? value : null} onChange={(v) => onChange(v)} />
      )}
      {field.kind === 'number' && (
        <div className="flex max-w-xs items-center gap-2">
          <NumberInput id={id} value={typeof value === 'number' ? value : null} onChange={(v) => onChange(v)} />
          {field.unit && <span className="text-[13px] text-muted">{field.unit}</span>}
        </div>
      )}
      {field.kind === 'text' && <Input id={id} value={typeof value === 'string' ? value : ''} onChange={(e) => onChange(e.target.value)} />}
      {field.kind === 'longtext' && <Textarea id={id} value={typeof value === 'string' ? value : ''} onChange={(e) => onChange(e.target.value)} rows={3} />}
      {field.help && <p className="mt-1 text-[12.5px] text-muted">{field.help}</p>}
    </div>
  );
}
