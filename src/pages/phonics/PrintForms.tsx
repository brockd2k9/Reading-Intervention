import { useEffect, useMemo, useState } from 'react';
import { MessageSquareText, Printer } from 'lucide-react';
import { Button, Checkbox, Field, Input, Notice, PageHeader, Segmented, Select, cx, useFieldId } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { useSettings } from '../../app/context';
import { useStudents } from '../../app/data';
import { navigate, withQuery } from '../../app/router';
import { fullName } from '../../lib/insights';
import { PHONICS_SKILL_SETS } from '../../lib/importer/skillSets';
import { ERROR_CATEGORIES, ERROR_LABEL } from '../../lib/phonics/labels';
import { taskMax } from '../../lib/phonics/scoring';
import type { PhonicsForm, PhonicsTask } from '../../lib/phonics/types';
import { CRUMB, PhonicsSubnav, useConfigs, useForms } from './parts';

export type PrintLayout = 'student' | 'teacher';
const SIZES = { large: 1, larger: 1.25, largest: 1.5 } as const;
type SizeKey = keyof typeof SIZES;

const setName = (id: number) => PHONICS_SKILL_SETS.find((s) => s.id === id)?.name ?? `Skill Set ${id}`;

/** Skill sets from a query value like "1,2,6"; empty or invalid means all 13. */
export function parseSets(v: string | null): number[] {
  const ids = (v ?? '')
    .split(',')
    .map((x) => Number(x))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 13);
  const unique = [...new Set(ids)].sort((a, b) => a - b);
  return unique.length ? unique : PHONICS_SKILL_SETS.map((s) => s.id);
}

/** Link to the print page with a form and skill sets already chosen. */
export function printHref(formId: string, sets: number[], layout: PrintLayout = 'teacher', studentId?: string): string {
  return '#' + withQuery('/phonics/print', { form: formId, sets: sets.join(','), layout, student: studentId || undefined });
}

function Line({ label, value, width = '13rem' }: { label: string; value?: string; width?: string }) {
  return (
    <span className="inline-flex items-end gap-2">
      <span>{label}</span>
      <span className="inline-block border-b border-[#526477] pb-0.5" style={{ minWidth: width }}>
        {value || '\u00a0'}
      </span>
    </span>
  );
}

function Blank({ max, label }: { max: number; label?: string }) {
  return (
    <span className="inline-flex items-end gap-1.5 whitespace-nowrap">
      {label && <span>{label}</span>}
      <span className="inline-block w-12 border-b border-[#526477]">&nbsp;</span>
      <span>/ {max}</span>
    </span>
  );
}

const Box = () => <span aria-hidden className="mx-auto block h-[13px] w-[13px] rounded-[2px] border border-[#526477]" />;

function grid(t: PhonicsTask): number {
  if (t.kind === 'letter' || t.kind === 'sound') return 6;
  if (t.items.length > 12) return 3;
  return 2;
}

/** The student's sheets: one page per task, items only. */
export function StudentSheets({ form, sets, scale, numbers }: { form: PhonicsForm; sets: number[]; scale: number; numbers: boolean }) {
  const tasks = form.tasks.filter((t) => sets.includes(t.skillSet));
  return (
    <div data-testid="qpa-student-sheets">
      {tasks.map((t, i) => {
        const cols = grid(t);
        const letters = t.kind === 'letter' || t.kind === 'sound';
        // Fit the longest item in its column: about 7.4in of text width, 0.62em per character in Inter at this weight.
        const colWidth = (532 - (cols - 1) * 18) / cols - (numbers ? 22 : 0);
        const longest = Math.max(1, ...t.items.map((it) => it.display.length));
        const size = Math.min((letters ? 38 : t.items.length > 12 ? 24 : 28) * scale, colWidth / (longest * 0.62));
        return (
          <section key={t.id} className={cx('qpa-sheet', i > 0 && 'break-before mt-10 border-t border-dashed border-[#C9CED3] pt-8 print:mt-0 print:border-0 print:pt-0')} data-testid="qpa-sheet">
            <p className="mb-6 text-[9pt] tracking-wide text-[#7B858D] uppercase">
              Skill Set {t.skillSet} · Task {t.label}
            </p>
            {t.kind === 'spelling' ? (
              <ol className="space-y-7 text-[14pt]">
                {t.items.map((it, n) => (
                  <li key={it.id} className="flex items-end gap-3">
                    <span className="w-6 text-right text-[#7B858D]">{n + 1}.</span>
                    <span className="inline-block flex-1 border-b border-[#526477]">&nbsp;</span>
                  </li>
                ))}
              </ol>
            ) : (
              <ol className="grid gap-x-[18pt] gap-y-[0.55em]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, fontSize: `${size}pt` }}>
                {t.items.map((it, n) => (
                  <li key={it.id} className={cx('qpa-item flex items-baseline gap-[6pt] font-medium whitespace-nowrap text-[#1F2A33]', letters && 'justify-center')}>
                    {numbers && <span className="w-[16pt] shrink-0 text-right text-[8.5pt] font-normal text-[#9AA3AA] tabular-nums">{n + 1}</span>}
                    <span>{it.display}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** The teacher's record form: every item with what to listen for, boxes to tick and score lines. */
export function RecordForm({
  form,
  sets,
  studentName,
  date,
  teacher,
  directions,
  errorKey,
}: {
  form: PhonicsForm;
  sets: number[];
  studentName: string;
  date: string;
  teacher: string;
  directions: boolean;
  errorKey: boolean;
}) {
  const bySet = sets.map((id) => ({ id, tasks: form.tasks.filter((t) => t.skillSet === id) })).filter((s) => s.tasks.length);
  const th = 'border-b border-[#AEB7BE] px-1.5 py-1 text-left text-[8pt] font-semibold tracking-wide text-[#526477] uppercase';
  const td = 'border-b border-[#E4E8E5] px-1.5 py-[3px] align-middle';
  return (
    <div data-testid="qpa-record-form" className="text-[9.5pt]">
      <header className="mb-4 border-b-2 border-[#24364B] pb-3">
        <p className="text-[8.5pt] font-semibold tracking-[0.12em] text-[#526477] uppercase">Quick Phonics Assessment · Record form</p>
        <h1 className="mt-1 text-[17pt] font-semibold text-[#1F2A33]">
          {form.name}
          <span className="ml-2 text-[10pt] font-normal text-[#526477]">version {form.version}</span>
        </h1>
        <div className="mt-3 flex flex-wrap gap-x-7 gap-y-2 text-[10.5pt]">
          <Line label="Student" value={studentName} />
          <Line label="Date" value={date} width="8rem" />
          <Line label="Teacher" value={teacher} width="10rem" />
        </div>
      </header>
      <p className="mb-1 text-[8.5pt] text-[#526477]">
        Tick one box for each item: <strong>✓</strong> correct (1 point) · <strong>✗</strong> incorrect (0) · <strong>SC</strong> self-corrected (1) · <strong>NA</strong> not attempted (0). Part-credit items: circle or tick the points earned. Write what the student said for errors.
      </p>
      {errorKey && (
        <p className="mb-3 text-[8pt] text-[#7B858D]" data-testid="qpa-error-key">
          Error categories: {ERROR_CATEGORIES.map((c) => ERROR_LABEL[c]).join(' · ')}.
        </p>
      )}
      {bySet.map(({ id, tasks }) => {
        const total = tasks.reduce((n, t) => n + taskMax(t), 0);
        return (
          <section key={id} className="mt-4 break-inside-auto" data-testid="qpa-record-set">
            <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[#24364B] pb-1 break-after-avoid">
              <h2 className="text-[12pt] font-semibold text-[#24364B]">
                Skill Set {id}: {setName(id)}
              </h2>
              {tasks.length > 1 && <Blank label="Skill set total" max={total} />}
            </div>
            {tasks.map((t) => {
              const parts = t.scoring.method === 'parts' ? t.scoring : null;
              const cols = parts ? parts.levels.map((l) => String(l.points)) : ['✓', '✗', 'SC', 'NA'];
              const subtotals = t.items.some((it) => it.group);
              return (
                <div key={t.id} className="mt-2.5">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <h3 className="text-[10.5pt] font-semibold text-[#1F2A33]">
                      Task {t.label}: {t.title}
                    </h3>
                    <span className="flex flex-wrap gap-4">
                      {subtotals && (
                        <>
                          <Blank label="Consonants" max={t.items.filter((it) => it.group === 'consonant').length} />
                          <Blank label="Vowels" max={t.items.filter((it) => it.group === 'vowel').length} />
                        </>
                      )}
                      <Blank label={`Task ${t.label}`} max={taskMax(t)} />
                    </span>
                  </div>
                  {directions && <p className="mt-0.5 mb-1 text-[8.5pt] text-[#526477] italic">{t.directions}</p>}
                  {parts && (
                    <p className="mb-1 text-[8.5pt] text-[#526477]">
                      {parts.levels.map((l) => `${l.points} = ${l.label.toLowerCase()}`).join(' · ')}
                    </p>
                  )}
                  <table className="w-full border-collapse" data-testid="qpa-record-table">
                    <thead>
                      <tr>
                        <th className={cx(th, 'w-6 text-right')}>#</th>
                        <th className={cx(th, 'w-[16%]')}>Item</th>
                        <th className={th}>Listen for</th>
                        {cols.map((c) => (
                          <th key={c} className={cx(th, 'w-8 text-center')}>
                            {c}
                          </th>
                        ))}
                        <th className={cx(th, 'w-[27%]')}>Student said / notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {t.items.map((it, n) => (
                        <tr key={it.id} data-testid="qpa-record-row">
                          <td className={cx(td, 'text-right text-[#7B858D] tabular-nums')}>{n + 1}</td>
                          <td className={cx(td, 'qpa-item text-[11pt] font-semibold text-[#1F2A33]')}>{it.display}</td>
                          <td className={cx(td, 'text-[8.5pt] text-[#4A5B6C]')}>
                            {it.expected}
                            {it.sentence ? <span className="block text-[#7B858D]">“{it.sentence}”</span> : null}
                          </td>
                          {cols.map((c) => (
                            <td key={c} className={td}>
                              <Box />
                            </td>
                          ))}
                          <td className={td}>&nbsp;</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
            <div className="mt-2 flex items-end gap-2 break-inside-avoid">
              <span className="text-[8.5pt] text-[#526477]">Notes</span>
              <span className="inline-block flex-1 border-b border-[#AEB7BE]">&nbsp;</span>
            </div>
          </section>
        );
      })}
      <section className="mt-6 break-inside-avoid" data-testid="qpa-record-summary">
        <h2 className="mb-1 text-[12pt] font-semibold text-[#24364B]">Summary</h2>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>Skill set</th>
              <th className={cx(th, 'w-24')}>Task A</th>
              <th className={cx(th, 'w-24')}>Task B</th>
              <th className={cx(th, 'w-24')}>Total</th>
              <th className={cx(th, 'w-20')}>Percent</th>
            </tr>
          </thead>
          <tbody>
            {bySet.map(({ id, tasks }) => {
              const a = tasks.find((t) => t.label === 'A');
              const b = tasks.find((t) => t.label === 'B');
              return (
                <tr key={id}>
                  <td className={td}>
                    {id}. {setName(id)}
                  </td>
                  <td className={td}>{a ? <Blank max={taskMax(a)} /> : '—'}</td>
                  <td className={td}>{b ? <Blank max={taskMax(b)} /> : '—'}</td>
                  <td className={td}>
                    <Blank max={tasks.reduce((n, t) => n + taskMax(t), 0)} />
                  </td>
                  <td className={td}>
                    <span className="inline-block w-10 border-b border-[#526477]">&nbsp;</span> %
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="mt-3 flex items-end gap-2">
          <span className="text-[8.5pt] text-[#526477]">Observations</span>
          <span className="inline-block flex-1 border-b border-[#AEB7BE]">&nbsp;</span>
        </div>
        <div className="mt-3 border-b border-[#AEB7BE]">&nbsp;</div>
      </section>
      <p className="mt-5 border-t border-[#E4E8E5] pt-2 text-[7.5pt] leading-snug text-[#7B858D]">
        The items are original to Reading Intervention Manager. This is an informal, teacher-administered check of phonics skills: it is not standardized or norm-referenced, is not validated against any published assessment, and is not a diagnosis. To keep a paper result with the student's records, enter these marks in Quick Phonics &gt; New Assessment.
      </p>
    </div>
  );
}

export function PhonicsPrintPage({ query }: { query: URLSearchParams }) {
  const { settings, fmt } = useSettings();
  const students = useStudents() ?? [];
  const forms = useForms();
  const configs = useConfigs();
  const ids = { s: useFieldId(), d: useFieldId(), f: useFieldId(), c: useFieldId() };
  const layout: PrintLayout = query.get('layout') === 'student' ? 'student' : 'teacher';
  const formId = query.get('form') ?? settings.phonics.defaultFormId;
  const form = forms.find((f) => f.id === formId) ?? forms[0];
  const sets = parseSets(query.get('sets'));
  const available = useMemo(() => [...new Set(form.tasks.map((t) => t.skillSet))], [form]);
  const shown = sets.filter((s) => available.includes(s));
  const [studentId, setStudentId] = useState(query.get('student') ?? '');
  const [date, setDate] = useState('');
  const [size, setSize] = useState<SizeKey>('larger');
  const [numbers, setNumbers] = useState(true);
  const [directions, setDirections] = useState(true);
  const [errorKey, setErrorKey] = useState(true);
  const student = students.find((x) => x.id === studentId);

  const update = (patch: Record<string, string | undefined>) =>
    navigate(withQuery('/phonics/print', { layout, form: form.id, sets: shown.join(','), student: studentId || undefined, ...patch }), { replace: true });

  useEffect(() => {
    const original = document.title;
    const t = `Quick Phonics ${form.name} - ${layout === 'teacher' ? 'record form' : 'student sheets'}${student ? ` - ${fullName(student)}` : ''}`.replace(/[\\/:*?"<>|]/g, '');
    const before = () => (document.title = t);
    const after = () => (document.title = original);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, [form, layout, student]);

  const toggleSet = (id: number, on: boolean) => {
    const next = on ? [...shown, id] : shown.filter((x) => x !== id);
    update({ sets: (next.length ? next : [id]).sort((a, b) => a - b).join(',') });
  };

  return (
    <>
      <div className="no-print">
        <PageHeader
          crumbs={[CRUMB, { label: 'Printable Forms' }]}
          title="Printable Forms"
          description="Print the items for the student and a record form for you, to give the assessment on paper."
          actions={
            <Button variant="primary" icon={Printer} onClick={() => window.print()} data-testid="qpa-print">
              Print or save as PDF
            </Button>
          }
        />
        <PhonicsSubnav active="print" />
        <div className="card mb-5 p-5">
          <div className="flex flex-wrap items-end gap-4">
            <Field label="What to print">
              <Segmented
                label="What to print"
                value={layout}
                onChange={(v) => update({ layout: v })}
                options={[
                  { value: 'teacher', label: 'Teacher record form' },
                  { value: 'student', label: 'Student item sheets' },
                ]}
              />
            </Field>
            <Field label="Form" htmlFor={ids.f}>
              <Select id={ids.f} value={form.id} onChange={(e) => update({ form: e.target.value })}>
                {forms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                    {f.builtIn ? '' : ` (yours, version ${f.version})`}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Start from" htmlFor={ids.c}>
              <Select
                id={ids.c}
                value=""
                onChange={(e) => {
                  const c = configs.find((x) => x.id === e.target.value);
                  if (c) update({ sets: c.skillSets.join(','), form: c.formId ?? form.id });
                }}
              >
                <option value="">Choose a saved assessment…</option>
                {configs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            {layout === 'teacher' ? (
              <>
                <Field label="Student (optional)" htmlFor={ids.s}>
                  <StudentSelect
                    id={ids.s}
                    students={students}
                    value={studentId}
                    onChange={(v) => {
                      setStudentId(v);
                      update({ student: v || undefined });
                    }}
                    blankLabel="Leave blank to write by hand"
                  />
                </Field>
                <Field label="Date (optional)" htmlFor={ids.d}>
                  <Input id={ids.d} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </Field>
              </>
            ) : (
              <Field label="Item size">
                <Segmented
                  label="Item size"
                  value={size}
                  onChange={(v) => setSize(v as SizeKey)}
                  options={[
                    { value: 'large', label: 'Large' },
                    { value: 'larger', label: 'Larger' },
                    { value: 'largest', label: 'Largest' },
                  ]}
                />
              </Field>
            )}
          </div>
          <fieldset className="mt-4">
            <legend className="mb-1.5 text-[13px] font-medium text-heading">Skill sets</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5" data-testid="qpa-print-sets">
              {PHONICS_SKILL_SETS.filter((s) => available.includes(s.id)).map((s) => (
                <Checkbox key={s.id} checked={shown.includes(s.id)} onChange={(on) => toggleSet(s.id, on)} label={`${s.id}. ${s.name}`} />
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => update({ sets: available.join(',') })}>
                Select all
              </Button>
            </div>
          </fieldset>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
            {layout === 'teacher' ? (
              <>
                <Checkbox checked={directions} onChange={setDirections} label="Directions for each task" />
                <Checkbox checked={errorKey} onChange={setErrorKey} label="List of error categories" />
              </>
            ) : (
              <Checkbox checked={numbers} onChange={setNumbers} label="Small item numbers (to match the record form)" />
            )}
          </div>
          <div className="mt-4">
            <Notice tone="blue" icon={MessageSquareText}>
              {layout === 'student'
                ? 'Each task prints on its own page, with no answers, scores or names. Print it once and reuse it, or place it in a sheet protector.'
                : 'The record form lists what to listen for, so keep it out of the student\u2019s view.'}{' '}
              In the print dialog choose <strong>Save as PDF</strong> to create a PDF. Set paper size to Letter and turn off "Headers and footers" under More settings.
            </Notice>
          </div>
        </div>
        <p className="mb-3 text-[12px] font-semibold tracking-wide text-muted uppercase">Print preview</p>
      </div>
      <div className="overflow-x-auto pb-6 print:overflow-visible print:pb-0">
        <article
          className="report-page mx-auto w-[8.5in] max-w-none bg-white px-[0.55in] py-[0.55in] text-[#263238] shadow-[0_2px_16px_rgba(15,23,32,0.10)] ring-1 ring-[#E4E8E5]"
          aria-label="Print preview"
          data-testid="report"
        >
          <div className="report-light">
            {layout === 'student' ? (
              <StudentSheets form={form} sets={shown} scale={SIZES[size]} numbers={numbers} />
            ) : (
              <RecordForm
                form={form}
                sets={shown}
                studentName={student ? fullName(student) : ''}
                date={date ? fmt(date) : ''}
                teacher={settings.report.includeTeacher ? settings.teacherName : ''}
                directions={directions}
                errorKey={errorKey}
              />
            )}
          </div>
        </article>
      </div>
    </>
  );
}

