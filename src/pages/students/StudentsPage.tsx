import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Archive, ArchiveRestore, ChartNoAxesCombined, Pencil, Trash2, UserPlus, Users } from 'lucide-react';
import { db } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import { navigate } from '../../app/router';
import { Avatar, Badge, Button, EmptyState, IconButton, PageHeader, SampleBadge, SearchInput, Select, Spinner, Tabs } from '../../components/ui';
import { InterventionBadge, gradeLabel } from '../../components/domain';
import { StudentFormModal } from './StudentForm';
import { archiveStudent, deleteStudentPermanently, restoreStudent, studentRecordCounts } from '../../lib/repo';
import { byName, fullName, initials } from '../../lib/insights';
import { INTERVENTION_STATUS_LABELS } from '../../lib/defaults';
import type { Student } from '../../lib/types';

type Sort = 'name' | 'status' | 'grade' | 'recent';

const STATUS_ORDER = Object.keys(INTERVENTION_STATUS_LABELS);

export function StudentsPage({ query }: { query: URLSearchParams }) {
  const { settings, fmt } = useSettings();
  const { toast, confirm } = useUi();
  const all = useLiveQuery(() => db.students.toArray(), []);
  const assessments = useLiveQuery(() => db.assessments.toArray(), []);
  const plans = useLiveQuery(() => db.plans.toArray(), []);
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [search, setSearch] = useState('');
  const [grade, setGrade] = useState('');
  const [sort, setSort] = useState<Sort>('name');
  const [editing, setEditing] = useState<Student | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    if (query.get('new') === '1') {
      setEditing(null);
      setFormOpen(true);
    }
  }, [query]);

  const lastAssessment = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of assessments ?? []) if (!m.has(a.studentId) || m.get(a.studentId)! < a.date) m.set(a.studentId, a.date);
    return m;
  }, [assessments]);
  const activePlans = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of plans ?? []) if (p.status === 'active') m.set(p.studentId, (m.get(p.studentId) ?? 0) + 1);
    return m;
  }, [plans]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (all ?? []).filter(
      (s) =>
        s.status === tab &&
        (!grade || s.grade === grade) &&
        (!q ||
          fullName(s).toLowerCase().includes(q) ||
          (s.studentCode ?? '').toLowerCase().includes(q) ||
          s.concerns.some((c) => c.toLowerCase().includes(q)) ||
          s.targetSkills.some((c) => c.toLowerCase().includes(q))),
    );
    const sorted = [...list].sort(byName);
    if (sort === 'status') sorted.sort((a, b) => STATUS_ORDER.indexOf(a.interventionStatus) - STATUS_ORDER.indexOf(b.interventionStatus));
    if (sort === 'grade') sorted.sort((a, b) => settings.grades.indexOf(a.grade) - settings.grades.indexOf(b.grade));
    if (sort === 'recent') sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return sorted;
  }, [all, tab, grade, search, sort, settings.grades]);

  const counts = {
    active: (all ?? []).filter((s) => s.status === 'active').length,
    archived: (all ?? []).filter((s) => s.status === 'archived').length,
  };
  const gradesInUse = settings.grades.filter((g) => (all ?? []).some((s) => s.grade === g));

  const onArchive = async (s: Student) => {
    await archiveStudent(s.id);
    toast(`${fullName(s)} was archived`, 'success', { label: 'Undo', run: () => restoreStudent(s.id) });
  };

  const onDelete = async (s: Student) => {
    const c = await studentRecordCounts(s.id);
    const ok = await confirm({
      title: 'Permanently delete student?',
      tone: 'danger',
      confirmLabel: 'Delete permanently',
      typeToConfirm: 'DELETE',
      message: (
        <div className="space-y-2">
          <p>
            This permanently deletes <strong>{fullName(s)}</strong> and all of their records:
          </p>
          <ul className="list-disc pl-5 text-[13px]">
            <li>{c.assessments} assessments</li>
            <li>{c.skills} skill status records</li>
            <li>{c.plans} intervention plans</li>
            <li>{c.sessions} session logs</li>
          </ul>
          <p className="text-[13px] text-muted">This cannot be undone. Consider downloading a backup first.</p>
        </div>
      ),
    });
    if (!ok) return;
    await deleteStudentPermanently(s.id);
    toast(`${fullName(s)} was permanently deleted`);
  };

  return (
    <>
      <PageHeader
        title="Students"
        description="Manage the students you support. Open a student to see their assessments, skills, plans, sessions and progress."
        actions={
          <>
            <Button icon={ChartNoAxesCombined} onClick={() => navigate('/progress')}>
              Progress monitoring
            </Button>
            <Button
              variant="primary"
              icon={UserPlus}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Add student
            </Button>
          </>
        }
      />

      <div className="card">
        <div className="px-5 pt-2">
          <Tabs
            label="Student status"
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'active', label: 'Active', count: counts.active },
              { value: 'archived', label: 'Archived', count: counts.archived },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
          <SearchInput value={search} onChange={setSearch} placeholder="Search name, ID, concern or skill" className="w-full sm:w-72" label="Search students" />
          <Select aria-label="Filter by grade" value={grade} onChange={(e) => setGrade(e.target.value)} className="w-auto">
            <option value="">All grades</option>
            {gradesInUse.map((g) => (
              <option key={g} value={g}>
                {gradeLabel(g)}
              </option>
            ))}
          </Select>
          <Select aria-label="Sort students" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="w-auto">
            <option value="name">Sort by name</option>
            <option value="status">Sort by intervention status</option>
            <option value="grade">Sort by grade</option>
            <option value="recent">Recently added</option>
          </Select>
          <span className="ml-auto text-[13px] text-muted">
            {rows.length} {rows.length === 1 ? 'student' : 'students'}
          </span>
        </div>

        {!all ? (
          <Spinner />
        ) : rows.length === 0 ? (
          tab === 'active' && counts.active === 0 ? (
            <EmptyState
              icon={Users}
              title="No students yet"
              action={
                <div className="flex gap-2">
                  <Button variant="primary" icon={UserPlus} onClick={() => setFormOpen(true)}>
                    Add your first student
                  </Button>
                  <Button onClick={() => navigate('/settings?tab=data')}>Explore sample data</Button>
                </div>
              }
            >
              Add the students you work with. Only a first name and grade are needed to get started.
            </EmptyState>
          ) : (
            <EmptyState icon={Users} title={tab === 'archived' ? 'No archived students' : 'No students match your filters'}>
              {tab === 'archived' ? 'Students you archive appear here and can be restored at any time.' : 'Try a different search or grade.'}
            </EmptyState>
          )
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Grade</th>
                  <th scope="col">Intervention status</th>
                  <th scope="col" className="hidden lg:table-cell">
                    Primary concerns
                  </th>
                  <th scope="col" className="hidden md:table-cell">
                    Last assessed
                  </th>
                  <th scope="col" className="hidden md:table-cell">
                    Active plans
                  </th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} className="row-link">
                    <td>
                      <a href={`#/students/${s.id}`} className="flex items-center gap-3 font-medium text-heading hover:underline">
                        <Avatar text={initials(s)} sample={s.isSample} />
                        <span className="min-w-0">
                          <span className="block truncate">{fullName(s)}</span>
                          {s.studentCode && <span className="block text-[12px] font-normal text-muted">ID {s.studentCode}</span>}
                        </span>
                        {s.isSample && <SampleBadge />}
                      </a>
                    </td>
                    <td className="whitespace-nowrap">{gradeLabel(s.grade)}</td>
                    <td>
                      <InterventionBadge status={s.interventionStatus} />
                    </td>
                    <td className="hidden lg:table-cell">
                      <div className="flex max-w-xs flex-wrap gap-1">
                        {s.concerns.slice(0, 3).map((c) => (
                          <Badge key={c}>{c}</Badge>
                        ))}
                        {s.concerns.length > 3 && <span className="text-[12px] text-muted">+{s.concerns.length - 3}</span>}
                        {!s.concerns.length && <span className="text-muted">—</span>}
                      </div>
                    </td>
                    <td className="hidden whitespace-nowrap text-soft md:table-cell">{lastAssessment.get(s.id) ? fmt(lastAssessment.get(s.id)) : <span className="text-muted">Not yet</span>}</td>
                    <td className="hidden text-soft tabular-nums md:table-cell">{activePlans.get(s.id) ?? 0}</td>
                    <td className="text-right whitespace-nowrap">
                      {tab === 'active' ? (
                        <>
                          <IconButton
                            icon={Pencil}
                            label={`Edit ${fullName(s)}`}
                            onClick={() => {
                              setEditing(s);
                              setFormOpen(true);
                            }}
                          />
                          <IconButton icon={Archive} label={`Archive ${fullName(s)}`} onClick={() => onArchive(s)} />
                        </>
                      ) : (
                        <>
                          <IconButton
                            icon={ArchiveRestore}
                            label={`Restore ${fullName(s)}`}
                            onClick={async () => {
                              await restoreStudent(s.id);
                              toast(`${fullName(s)} was restored`);
                            }}
                          />
                          <IconButton icon={Trash2} label={`Permanently delete ${fullName(s)}`} onClick={() => onDelete(s)} className="hover:text-danger" />
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <StudentFormModal
        open={formOpen}
        student={editing}
        onClose={() => {
          setFormOpen(false);
          if (query.get('new')) navigate('/students', { replace: true });
        }}
      />
    </>
  );
}
