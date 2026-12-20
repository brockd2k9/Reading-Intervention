import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, ChevronRight, FileText, History, Info, ListChecks, Settings2, SlidersHorizontal, UserPlus } from 'lucide-react';
import { db } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import { useSkillCatalog, useStudents } from '../../app/data';
import { navigate, withQuery } from '../../app/router';
import { deleteSkillRecord, recordSkillStatus } from '../../lib/repo';
import { SKILL_STATUSES, SKILL_STATUS_META } from '../../lib/defaults';
import { todayISO } from '../../lib/dates';
import { fullName, latestSkillStatus, skillStatusCounts } from '../../lib/insights';
import type { Skill, SkillRecord, SkillStatus, Student } from '../../lib/types';
import { Button, EmptyState, IconButton, Notice, PageHeader, SearchInput, Segmented, Select, Spinner, cx, useFieldId } from '../../components/ui';
import { SKILL_COLOR, StudentSelect, gradeLabel } from '../../components/domain';
import { ManageSkillsModal, SkillHistoryModal, StatusDot, UpdateSkillModal } from './SkillDialogs';

export function StatusStrip({ counts, total, height = 'h-2.5' }: { counts: Record<SkillStatus, number>; total: number; height?: string }) {
  if (!total) return <div className={cx('w-full rounded-full bg-surface-3', height)} />;
  const order: SkillStatus[] = ['mastered', 'practicing', 'developing', 'introduced', 'needs-review', 'not-introduced'];
  return (
    <div
      className={cx('flex w-full overflow-hidden rounded-full bg-surface-3', height)}
      role="img"
      aria-label={order
        .filter((s) => counts[s])
        .map((s) => `${counts[s]} ${SKILL_STATUS_META[s].label}`)
        .join(', ')}
    >
      {order.map((s) =>
        counts[s] ? <div key={s} style={{ width: `${(counts[s] / total) * 100}%`, background: SKILL_COLOR[s] }} title={`${SKILL_STATUS_META[s].label}: ${counts[s]}`} /> : null,
      )}
    </div>
  );
}

function StatusSelect({ value, onChange, label, compact }: { value: SkillStatus; onChange: (s: SkillStatus) => void; label: string; compact?: boolean }) {
  return (
    <div className="relative inline-flex items-center">
      <span className="pointer-events-none absolute left-2.5">
        <StatusDot status={value} />
      </span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as SkillStatus)}
        className={cx(
          'appearance-auto rounded-md border border-line-strong bg-surface pr-6 pl-7 text-ink hover:border-blue focus:border-blue focus:ring-2 focus:ring-blue/25 focus:outline-none',
          compact ? 'h-7 text-[12px]' : 'h-8 text-[13px]',
        )}
      >
        {SKILL_STATUSES.map((s) => (
          <option key={s} value={s}>
            {SKILL_STATUS_META[s].label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function SkillTracker({ query }: { query: URLSearchParams }) {
  const { fmt } = useSettings();
  const { toast } = useUi();
  const students = useStudents(false);
  const catalog = useSkillCatalog();
  const records = useLiveQuery(() => db.skillRecords.toArray(), []);
  const view = query.get('view') === 'class' ? 'class' : 'student';
  const paramStudent = query.get('student') ?? '';
  const [category, setCategory] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | SkillStatus>('');
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [updating, setUpdating] = useState<{ skill: Skill; studentId: string; current: SkillStatus } | null>(null);
  const [historyFor, setHistoryFor] = useState<{ skill: Skill; studentId: string } | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const ids = { student: useFieldId('sts'), cat: useFieldId('cat'), status: useFieldId('stf') };

  const archivedParam = useLiveQuery(async () => (paramStudent ? ((await db.students.get(paramStudent)) ?? null) : null), [paramStudent]);
  const studentList: Student[] = useMemo(() => {
    const list = students ?? [];
    if (archivedParam && !list.some((s) => s.id === archivedParam.id)) return [...list, archivedParam];
    return list;
  }, [students, archivedParam]);
  const studentId = studentList.some((s) => s.id === paramStudent) ? paramStudent : (students?.[0]?.id ?? '');
  const student = studentList.find((s) => s.id === studentId);

  const setParams = (patch: Record<string, string | undefined>) =>
    navigate(withQuery('/skills', { student: studentId || undefined, view: view === 'class' ? 'class' : undefined, ...patch }), { replace: true });

  // Class view needs a single category.
  useEffect(() => {
    if (view === 'class' && !category && catalog.categories.length) setCategory(catalog.categories[0].id);
  }, [view, category, catalog.categories]);

  const latest = useMemo(() => latestSkillStatus(records ?? []), [records]);
  const statusOf = (sid: string, skillId: string): SkillRecord | undefined => latest.get(`${sid}|${skillId}`);

  const quickSet = async (sid: string, skill: Skill, status: SkillStatus) => {
    const rec = await recordSkillStatus({ studentId: sid, skillId: skill.id, status, date: todayISO() });
    toast(`${skill.name}: ${SKILL_STATUS_META[status].label} (today)`, 'success', { label: 'Undo', run: () => deleteSkillRecord(rec.id) });
  };

  if (!students || !records) return <Spinner />;

  const header = (
    <PageHeader
      title="Phonics Skill Tracker"
      description="Record where each student is with each skill. Every change is saved as a dated observation, so you can see how a skill developed over time."
      actions={
        <>
          <Segmented
            label="View"
            value={view}
            onChange={(v) => setParams({ view: v === 'class' ? 'class' : undefined })}
            options={[
              { value: 'student', label: 'Student view' },
              { value: 'class', label: 'Class view' },
            ]}
          />
          <Button icon={Settings2} onClick={() => setManageOpen(true)}>
            Manage skills
          </Button>
          {student && view === 'student' && (
            <Button icon={FileText} onClick={() => navigate(withQuery('/reports', { type: 'phonics', student: student.id }))}>
              Phonics report
            </Button>
          )}
        </>
      }
    />
  );

  if (!students.length && !archivedParam) {
    return (
      <>
        {header}
        <div className="card">
          <EmptyState
            icon={ListChecks}
            title="Add a student to start tracking skills"
            action={
              <Button variant="primary" icon={UserPlus} onClick={() => navigate('/students?new=1')}>
                Add student
              </Button>
            }
          >
            Skill statuses are recorded for individual students.
          </EmptyState>
        </div>
        <ManageSkillsModal open={manageOpen} onClose={() => setManageOpen(false)} />
      </>
    );
  }

  const q = search.trim().toLowerCase();
  const visibleCategories = catalog.categories.filter((c) => (!category || c.id === category) && catalog.byCategory(c.id).length > 0);
  const totalCounts = student ? skillStatusCounts(student.id, catalog.skills, latest) : null;

  return (
    <>
      {header}

      <Notice tone="blue" icon={Info}>
        Statuses reflect your professional judgement. The application never marks a skill mastered automatically or from a score.
      </Notice>

      {view === 'student' ? (
        <div className="mt-5 space-y-5">
          <div className="card p-5">
            <div className="grid gap-5 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:items-center">
              <div>
                <label className="label" htmlFor={ids.student}>
                  Student
                </label>
                <StudentSelect id={ids.student} students={studentList} value={studentId} onChange={(v) => setParams({ student: v })} includeBlank={false} />
                {student && (
                  <p className="mt-1.5 text-[12.5px] text-muted">
                    {gradeLabel(student.grade)}
                    {student.status === 'archived' ? ' · Archived' : ''} · <a className="text-blue-ink hover:underline" href={`#/students/${student.id}`}>Open profile</a>
                  </p>
                )}
              </div>
              {totalCounts && (
                <div>
                  <div className="mb-2 flex items-baseline justify-between gap-2">
                    <p className="text-[13px] font-medium text-soft">Overall</p>
                    <p className="text-[13px] text-muted">
                      <span className="font-semibold text-heading">{totalCounts.mastered}</span> of {catalog.skills.length} skills mastered
                    </p>
                  </div>
                  <StatusStrip counts={totalCounts} total={catalog.skills.length} />
                  <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
                    {SKILL_STATUSES.map((s) => (
                      <li key={s}>
                        <button
                          type="button"
                          onClick={() => setStatusFilter(statusFilter === s ? '' : s)}
                          aria-pressed={statusFilter === s}
                          className={cx('flex items-center gap-1.5 rounded px-1 text-[12.5px] hover:bg-surface-3', statusFilter === s ? 'font-semibold text-heading' : 'text-soft')}
                        >
                          <StatusDot status={s} />
                          {SKILL_STATUS_META[s].label} <span className="tabular-nums text-muted">{totalCounts[s]}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SearchInput value={search} onChange={setSearch} placeholder="Search skills" className="w-full sm:w-64" label="Search skills" />
            <Select id={ids.cat} aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)} className="w-auto">
              <option value="">All categories</option>
              {catalog.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select id={ids.status} aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as SkillStatus | '')} className="w-auto">
              <option value="">All statuses</option>
              {SKILL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {SKILL_STATUS_META[s].label}
                </option>
              ))}
            </Select>
            <div className="ml-auto flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setCollapsed(new Set())}>
                Expand all
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setCollapsed(new Set(catalog.categories.map((c) => c.id)))}>
                Collapse all
              </Button>
            </div>
          </div>

          {student &&
            (() => {
              const sections = visibleCategories
                .map((c) => {
                  const all = catalog.byCategory(c.id);
                  const skills = all.filter((sk) => {
                    const st = statusOf(student.id, sk.id)?.status ?? 'not-introduced';
                    return (!statusFilter || st === statusFilter) && (!q || sk.name.toLowerCase().includes(q) || c.name.toLowerCase().includes(q));
                  });
                  return { c, all, skills };
                })
                .filter((s) => s.skills.length > 0);
              if (!sections.length) {
                return (
                  <div className="card">
                    <EmptyState icon={SlidersHorizontal} title="No skills match these filters">
                      Try a different search, category or status.
                    </EmptyState>
                  </div>
                );
              }
              return sections.map(({ c, all, skills }) => {
                const counts = skillStatusCounts(student.id, all, latest);
                const isCollapsed = collapsed.has(c.id) && !q && !statusFilter;
                return (
                  <section key={c.id} className="card">
                    <h2>
                      <button
                        type="button"
                        aria-expanded={!isCollapsed}
                        onClick={() =>
                          setCollapsed((s) => {
                            const n = new Set(s);
                            if (n.has(c.id)) n.delete(c.id);
                            else n.add(c.id);
                            return n;
                          })
                        }
                        className="flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-surface-2"
                      >
                        {isCollapsed ? <ChevronRight size={16} className="text-muted" aria-hidden /> : <ChevronDown size={16} className="text-muted" aria-hidden />}
                        <span className="flex-1 text-[15px] font-semibold text-heading">{c.name}</span>
                        <span className="hidden w-40 sm:block">
                          <StatusStrip counts={counts} total={all.length} height="h-2" />
                        </span>
                        <span className="w-24 text-right text-[12.5px] text-muted tabular-nums">
                          {counts.mastered}/{all.length} mastered
                        </span>
                      </button>
                    </h2>
                    {!isCollapsed && (
                      <div className="overflow-x-auto border-t border-line">
                        <table className="table-base lg:table-fixed">
                          <thead>
                            <tr>
                              <th scope="col" className="lg:w-[28%]">Skill</th>
                              <th scope="col" className="lg:w-[200px]">Status</th>
                              <th scope="col" className="hidden sm:table-cell lg:w-[130px]">
                                Observed
                              </th>
                              <th scope="col" className="hidden md:table-cell">
                                Note
                              </th>
                              <th scope="col" className="lg:w-[190px]">
                                <span className="sr-only">Actions</span>
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {skills.map((sk) => {
                              const rec = statusOf(student.id, sk.id);
                              const st = rec?.status ?? 'not-introduced';
                              return (
                                <tr key={sk.id}>
                                  <td className="font-medium text-ink">{sk.name}</td>
                                  <td>
                                    <StatusSelect value={st} label={`Status for ${sk.name}`} onChange={(v) => v !== st && quickSet(student.id, sk, v)} />
                                  </td>
                                  <td className="hidden whitespace-nowrap text-soft sm:table-cell">{rec ? fmt(rec.date) : <span className="text-muted">—</span>}</td>
                                  <td className="hidden max-w-[280px] truncate text-[13px] text-soft md:table-cell" title={rec?.note}>
                                    {rec?.note || <span className="text-muted">—</span>}
                                  </td>
                                  <td className="text-right whitespace-nowrap">
                                    <Button size="sm" variant="ghost" onClick={() => setUpdating({ skill: sk, studentId: student.id, current: st })}>
                                      Add observation
                                    </Button>
                                    <IconButton icon={History} label={`History for ${sk.name}`} onClick={() => setHistoryFor({ skill: sk, studentId: student.id })} />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                );
              });
            })()}
        </div>
      ) : (
        <ClassView
          students={students}
          category={category}
          setCategory={setCategory}
          statusOf={statusOf}
          onCell={(s, sk, current) => setUpdating({ skill: sk, studentId: s.id, current })}
        />
      )}

      <UpdateSkillModal
        open={!!updating}
        onClose={() => setUpdating(null)}
        studentId={updating?.studentId ?? ''}
        studentName={fullName(studentList.find((s) => s.id === updating?.studentId))}
        skill={updating?.skill ?? null}
        current={updating?.current ?? 'not-introduced'}
      />
      <SkillHistoryModal open={!!historyFor} onClose={() => setHistoryFor(null)} studentId={historyFor?.studentId ?? ''} skill={historyFor?.skill ?? null} />
      <ManageSkillsModal open={manageOpen} onClose={() => setManageOpen(false)} />
    </>
  );
}

function ClassView({
  students,
  category,
  setCategory,
  statusOf,
  onCell,
}: {
  students: Student[];
  category: string;
  setCategory: (c: string) => void;
  statusOf: (sid: string, skillId: string) => SkillRecord | undefined;
  onCell: (s: Student, sk: Skill, current: SkillStatus) => void;
}) {
  const { fmt } = useSettings();
  const catalog = useSkillCatalog();
  const id = useFieldId('cvc');
  const skills = catalog.byCategory(category);
  return (
    <div className="mt-5 card">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
        <label htmlFor={id} className="text-[13px] font-medium text-soft">
          Category
        </label>
        <Select id={id} value={category} onChange={(e) => setCategory(e.target.value)} className="w-auto">
          {catalog.categories
            .filter((c) => catalog.byCategory(c.id).length)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </Select>
        <ul className="ml-auto flex flex-wrap gap-x-3 gap-y-1">
          {SKILL_STATUSES.map((s) => (
            <li key={s} className="flex items-center gap-1.5 text-[12px] text-soft">
              <StatusDot status={s} /> {SKILL_STATUS_META[s].label}
            </li>
          ))}
        </ul>
      </div>
      {!students.length ? (
        <EmptyState icon={ListChecks} title="No active students">
          Add students to use the class view.
        </EmptyState>
      ) : !skills.length ? (
        <EmptyState icon={ListChecks} title="No visible skills in this category">
          Use Manage skills to add or show skills.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto scroll-thin">
          <table className="table-base">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 min-w-[170px]">
                  Student
                </th>
                {skills.map((sk) => (
                  <th key={sk.id} scope="col" className="min-w-[120px] !normal-case !tracking-normal">
                    {sk.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id}>
                  <th scope="row" className="sticky left-0 z-10 !border-b !border-line !bg-surface !px-4 !text-left !text-sm !font-medium !tracking-normal !text-ink !normal-case">
                    <a href={withQuery('#/skills', { student: s.id })} className="hover:underline">
                      {fullName(s)}
                    </a>
                  </th>
                  {skills.map((sk) => {
                    const rec = statusOf(s.id, sk.id);
                    const st = rec?.status ?? 'not-introduced';
                    return (
                      <td key={sk.id} className="!px-2 !py-2">
                        <button
                          type="button"
                          onClick={() => onCell(s, sk, st)}
                          title={rec ? `${SKILL_STATUS_META[st].label}, observed ${fmt(rec.date)}` : 'Not introduced'}
                          aria-label={`${fullName(s)}, ${sk.name}: ${SKILL_STATUS_META[st].label}. Update`}
                          className="flex w-full items-center gap-1.5 rounded-md border border-transparent px-2 py-1 text-left text-[12px] text-soft hover:border-line-strong hover:bg-surface-2"
                        >
                          <StatusDot status={st} />
                          <span className="truncate">{SKILL_STATUS_META[st].label}</span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
