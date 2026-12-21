import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowUp, ClipboardList, GitCompareArrows, Minus, Plus } from 'lucide-react';
import { db } from '../../lib/db';
import { useSettings } from '../../app/context';
import { useStudents, useTemplates } from '../../app/data';
import { navigate, withQuery } from '../../app/router';
import { fullName, newestFirst, oldestFirst } from '../../lib/insights';
import { round } from '../../lib/calc';
import type { Assessment, AssessmentCategory } from '../../lib/types';
import { Button, Checkbox, EmptyState, Field, Input, Modal, PageHeader, SearchInput, Select, Spinner, Tabs, useFieldId } from '../../components/ui';
import { NatureTag, StudentSelect } from '../../components/domain';
import { AssessmentList } from './AssessmentList';
import { assessmentHeadline, assessmentSummaryItems } from './summary';

type CatTab = 'all' | AssessmentCategory;

const CATS: { value: CatTab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'phonics', label: 'Phonics' },
  { value: 'spelling', label: 'Spelling' },
  { value: 'fluency', label: 'Fluency' },
  { value: 'comprehension', label: 'Comprehension' },
  { value: 'general', label: 'General' },
  { value: 'custom', label: 'Custom' },
];

const PAGE = 50;

export function AssessmentsPage({ query }: { query: URLSearchParams }) {
  const { scale } = useSettings();
  const templates = useTemplates();
  const students = useStudents(true);
  const assessments = useLiveQuery(() => db.assessments.toArray(), []);
  const studentFilter = query.get('student') ?? '';
  const catParam = (query.get('category') as CatTab | null) ?? 'all';
  const cat: CatTab = CATS.some((c) => c.value === catParam) ? catParam : 'all';
  const [templateFilter, setTemplateFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [compareOpen, setCompareOpen] = useState(false);
  const ids = { student: useFieldId('fs'), tpl: useFieldId('ft'), from: useFieldId('ff'), to: useFieldId('fto') };

  useEffect(() => {
    if (query.get('compare')) setCompareOpen(true);
  }, [query]);

  const setQuery = (patch: Record<string, string | undefined>) => {
    const next = { student: studentFilter || undefined, category: cat === 'all' ? undefined : cat, ...patch };
    navigate(withQuery('/assessments', next), { replace: true });
  };

  const studentMap = useMemo(() => new Map((students ?? []).map((s) => [s.id, s])), [students]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return newestFirst(
      (assessments ?? []).filter((a) => {
        if (cat !== 'all' && a.category !== cat) return false;
        if (studentFilter && a.studentId !== studentFilter) return false;
        if (templateFilter && a.templateId !== templateFilter) return false;
        if (from && a.date < from) return false;
        if (to && a.date > to) return false;
        if (q) {
          const t = templates.find((x) => x.id === a.templateId);
          const hay = [fullName(studentMap.get(a.studentId)), t?.name, a.assessmentType, a.notes, a.fluency?.passage, assessmentHeadline(a, t, scale)].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      }),
    );
  }, [assessments, cat, studentFilter, templateFilter, from, to, search, templates, studentMap, scale]);

  const countFor = (c: CatTab) => (assessments ?? []).filter((a) => (c === 'all' || a.category === c) && (!studentFilter || a.studentId === studentFilter)).length;
  const templatesInCat = templates.filter((t) => cat === 'all' || t.category === cat);
  const filtersActive = !!(templateFilter || from || to || search);

  return (
    <>
      <PageHeader
        title="Assessments"
        description="Every assessment is kept as a dated record, so you can look back at earlier results and compare them."
        actions={
          <>
            <Button icon={GitCompareArrows} onClick={() => setCompareOpen(true)} disabled={!assessments?.length}>
              Compare assessments
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => navigate(withQuery('/assessments/new', { student: studentFilter || undefined }))}>
              Record assessment
            </Button>
          </>
        }
      />

      <div className="card">
        <div className="px-5 pt-2">
          <Tabs
            label="Assessment category"
            value={cat}
            onChange={(v) => {
              setTemplateFilter('');
              setLimit(PAGE);
              setQuery({ category: v === 'all' ? undefined : v });
            }}
            tabs={CATS.map((c) => ({ ...c, count: assessments ? countFor(c.value) : undefined }))}
          />
        </div>
        <div className="grid gap-3 border-b border-line px-5 py-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_1fr_1fr_150px_150px]">
          <div>
            <SearchInput value={search} onChange={setSearch} placeholder="Search student, passage, notes" label="Search assessments" />
          </div>
          <div>
            <label className="sr-only" htmlFor={ids.student}>
              Student
            </label>
            <StudentSelect id={ids.student} students={students ?? []} value={studentFilter} onChange={(v) => setQuery({ student: v || undefined })} blankLabel="All students" />
          </div>
          <div>
            <label className="sr-only" htmlFor={ids.tpl}>
              Assessment
            </label>
            <Select id={ids.tpl} value={templateFilter} onChange={(e) => setTemplateFilter(e.target.value)}>
              <option value="">All assessment types</option>
              {templatesInCat.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="sr-only" htmlFor={ids.from}>
              From date
            </label>
            <Input id={ids.from} type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From date" />
          </div>
          <div>
            <label className="sr-only" htmlFor={ids.to}>
              To date
            </label>
            <Input id={ids.to} type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To date" />
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 px-5 py-2 text-[13px] text-muted">
          <span>
            {rows.length} {rows.length === 1 ? 'assessment' : 'assessments'}
          </span>
          {filtersActive && (
            <button
              type="button"
              className="font-medium text-blue-ink hover:underline"
              onClick={() => {
                setTemplateFilter('');
                setFrom('');
                setTo('');
                setSearch('');
              }}
            >
              Clear filters
            </button>
          )}
        </div>
        {!assessments ? (
          <Spinner />
        ) : assessments.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No assessments recorded yet"
            action={
              <Button variant="primary" icon={Plus} onClick={() => navigate('/assessments/new')}>
                Record an assessment
              </Button>
            }
          >
            Record phonics checks, timed fluency readings, comprehension ratings or your own custom assessments.
          </EmptyState>
        ) : rows.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No assessments match these filters">
            Try a different category, student or date range.
          </EmptyState>
        ) : (
          <>
            <div className="border-t border-line">
              <AssessmentList assessments={rows.slice(0, limit)} showStudent />
            </div>
            {rows.length > limit && (
              <div className="border-t border-line px-5 py-3 text-center">
                <Button size="sm" onClick={() => setLimit((l) => l + PAGE)}>
                  Show more ({rows.length - limit} remaining)
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      <CompareModal
        open={compareOpen}
        onClose={() => {
          setCompareOpen(false);
          if (query.get('compare')) setQuery({ compare: undefined });
        }}
        initialStudent={studentFilter || query.get('student') || ''}
        initialTemplate={query.get('compare') ?? ''}
        assessments={assessments ?? []}
      />
    </>
  );
}

function CompareModal({
  open,
  onClose,
  initialStudent,
  initialTemplate,
  assessments,
}: {
  open: boolean;
  onClose: () => void;
  initialStudent: string;
  initialTemplate: string;
  assessments: Assessment[];
}) {
  const { fmt, scale } = useSettings();
  const templates = useTemplates();
  const students = useStudents(true);
  const [studentId, setStudentId] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const ids = { s: useFieldId('cs'), t: useFieldId('ct') };

  useEffect(() => {
    if (!open) return;
    setStudentId(initialStudent);
    setTemplateId(initialTemplate);
  }, [open, initialStudent, initialTemplate]);

  const studentsWith = (students ?? []).filter((s) => assessments.some((a) => a.studentId === s.id));
  const templatesFor = templates.filter((t) => assessments.some((a) => a.studentId === studentId && a.templateId === t.id));
  const candidates = oldestFirst(assessments.filter((a) => a.studentId === studentId && a.templateId === templateId));

  // Default selection: the first and most recent assessment.
  useEffect(() => {
    if (!templatesFor.some((t) => t.id === templateId)) {
      if (templatesFor.length) setTemplateId(templatesFor[0].id);
      return;
    }
    const list = candidates;
    setSelected(list.length <= 2 ? list.map((a) => a.id) : [list[0].id, list[list.length - 1].id]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId, templateId, assessments.length]);

  const template = templates.find((t) => t.id === templateId);
  const chosen = candidates.filter((a) => selected.includes(a.id));
  const rowsByLabel = new Map<string, { label: string; nature: 'measured' | 'rated' | 'observation'; cells: Map<string, { value: string; numeric: number | null }> }>();
  for (const a of chosen) {
    for (const it of assessmentSummaryItems(a, template, scale)) {
      if (it.nature === 'observation' && it.id !== 'passage') continue;
      const row = rowsByLabel.get(it.id) ?? { label: it.label, nature: it.nature, cells: new Map() };
      row.cells.set(a.id, { value: it.value, numeric: it.numeric });
      rowsByLabel.set(it.id, row);
    }
  }
  const first = chosen[0];
  const last = chosen[chosen.length - 1];

  const toggle = (id: string, on: boolean) => {
    setSelected((s) => (on ? (s.length >= 4 ? s : [...s, id]) : s.filter((x) => x !== id)));
  };

  return (
    <Modal open={open} onClose={onClose} size="xl" title="Compare assessments" description="Choose a student and an assessment, then select up to four dates to compare side by side.">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Student" htmlFor={ids.s}>
          <StudentSelect id={ids.s} students={studentsWith} value={studentId} onChange={setStudentId} />
        </Field>
        <Field label="Assessment" htmlFor={ids.t}>
          <Select id={ids.t} value={templateId} onChange={(e) => setTemplateId(e.target.value)} disabled={!studentId}>
            {!templatesFor.length && <option value="">No assessments for this student</option>}
            {templatesFor.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {studentId && candidates.length > 0 && (
        <fieldset className="mt-4">
          <legend className="label">Dates to compare ({selected.length} of up to 4)</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {candidates.map((a) => (
              <Checkbox
                key={a.id}
                checked={selected.includes(a.id)}
                disabled={!selected.includes(a.id) && selected.length >= 4}
                onChange={(on) => toggle(a.id, on)}
                label={`${fmt(a.date)}${a.assessmentType ? ` · ${a.assessmentType}` : ''}`}
              />
            ))}
          </div>
        </fieldset>
      )}

      <div className="mt-5">
        {!studentId ? (
          <p className="rounded-md border border-dashed border-line-strong px-4 py-6 text-center text-[13px] text-muted">Choose a student to begin.</p>
        ) : chosen.length < 2 ? (
          <p className="rounded-md border border-dashed border-line-strong px-4 py-6 text-center text-[13px] text-muted">
            {candidates.length < 2 ? 'This student needs at least two assessments of this kind to compare.' : 'Select at least two dates.'}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-line">
            <table className="table-base [&_tbody_tr:last-child_th]:!border-b-0">
              <thead>
                <tr>
                  <th scope="col">Result</th>
                  {chosen.map((a) => (
                    <th key={a.id} scope="col" className="!normal-case">
                      {fmt(a.date)}
                    </th>
                  ))}
                  <th scope="col" className="!normal-case">
                    Change ({fmt(first.date)} to {fmt(last.date)})
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...rowsByLabel.entries()].map(([key, row]) => {
                  const a0 = row.cells.get(first.id);
                  const a1 = row.cells.get(last.id);
                  let change: ReactNode = <span className="text-muted">—</span>;
                  if (a0 && a1) {
                    if (row.nature === 'measured' && a0.numeric !== null && a1.numeric !== null) {
                      const d = round(a1.numeric - a0.numeric, 1);
                      const isPct = a0.value.includes('%') || key === 'accuracy';
                      const Icon = d > 0 ? ArrowUp : d < 0 ? ArrowDown : Minus;
                      change = (
                        <span className="inline-flex items-center gap-1 font-medium text-heading tabular-nums">
                          <Icon size={13} aria-hidden className="text-muted" />
                          {d > 0 ? '+' : ''}
                          {d}
                          {isPct ? ' pts' : ''}
                        </span>
                      );
                    } else if (row.nature === 'rated') {
                      change = a0.value === a1.value ? <span className="text-muted">No change</span> : <span>{`${a0.value} → ${a1.value}`}</span>;
                    }
                  }
                  return (
                    <tr key={key}>
                      <th scope="row" className="!border-b !border-line !bg-transparent !px-4 !py-3 !text-sm !font-medium !tracking-normal !text-ink !normal-case">
                        <span className="flex flex-wrap items-center gap-2">
                          {row.label}
                          {row.nature !== 'observation' && <NatureTag nature={row.nature} />}
                        </span>
                      </th>
                      {chosen.map((a) => (
                        <td key={a.id} className="tabular-nums">
                          {row.cells.get(a.id)?.value ?? <span className="text-muted">Not assessed</span>}
                        </td>
                      ))}
                      <td>{change}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-[12px] text-muted">
          Changes for measured results are simple differences between the first and last selected dates. Percentage changes are shown in percentage points. Teacher ratings are shown as label changes. Read changes alongside your own knowledge of the student and the testing conditions.
        </p>
      </div>
    </Modal>
  );
}
