import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Target } from 'lucide-react';
import { db } from '../../lib/db';
import { useSettings } from '../../app/context';
import { useStudentMap, useStudents } from '../../app/data';
import { navigate, withQuery } from '../../app/router';
import { Badge, Button, EmptyState, PageHeader, ProgressBar, SampleBadge, SearchInput, Spinner, Tabs, cx } from '../../components/ui';
import { PlanStatusBadge, StudentSelect } from '../../components/domain';
import { fullName, latestGoalValue } from '../../lib/insights';
import { PLAN_STATUS_LABELS } from '../../lib/defaults';
import { todayISO } from '../../lib/dates';
import type { PlanStatus } from '../../lib/types';
import { goalProgressPercent, goalSummary } from './planUtils';

type StatusFilter = 'all' | PlanStatus;

export function PlansPage({ query }: { query: URLSearchParams }) {
  const { fmt } = useSettings();
  const plans = useLiveQuery(() => db.plans.toArray(), []);
  const studentMap = useStudentMap();
  const students = useStudents(true) ?? [];
  const [status, setStatus] = useState<StatusFilter>('active');
  const [studentId, setStudentId] = useState(query.get('student') ?? '');
  const [search, setSearch] = useState('');
  const today = todayISO();

  useEffect(() => {
    setStudentId(query.get('student') ?? '');
  }, [query]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: 0 };
    for (const p of plans ?? []) {
      if (studentId && p.studentId !== studentId) continue;
      c.all++;
      c[p.status] = (c[p.status] ?? 0) + 1;
    }
    return c;
  }, [plans, studentId]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (plans ?? [])
      .filter(
        (p) =>
          (status === 'all' || p.status === status) &&
          (!studentId || p.studentId === studentId) &&
          (!q ||
            p.title.toLowerCase().includes(q) ||
            p.targetSkill.toLowerCase().includes(q) ||
            p.strategy.toLowerCase().includes(q) ||
            fullName(studentMap.get(p.studentId)).toLowerCase().includes(q)),
      )
      .sort((a, b) => (a.reviewDate ?? '9999').localeCompare(b.reviewDate ?? '9999') || b.startDate.localeCompare(a.startDate));
  }, [plans, status, studentId, search, studentMap]);

  const createHref = withQuery('/plans/new', { student: studentId });

  return (
    <>
      <PageHeader
        title="Intervention Plans"
        description="Individual reading intervention plans with goals, strategies and progress monitoring. Plans record your professional decisions; the application does not recommend interventions."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => navigate(createHref)}>
            Create plan
          </Button>
        }
      />

      <div className="card">
        <div className="px-5 pt-2">
          <Tabs
            label="Plan status"
            value={status}
            onChange={setStatus}
            tabs={[
              { value: 'active', label: 'Active', count: counts.active ?? 0 },
              { value: 'planned', label: 'Planned', count: counts.planned ?? 0 },
              { value: 'on-hold', label: 'On hold', count: counts['on-hold'] ?? 0 },
              { value: 'completed', label: 'Completed', count: counts.completed ?? 0 },
              { value: 'discontinued', label: 'Discontinued', count: counts.discontinued ?? 0 },
              { value: 'all', label: 'All', count: counts.all },
            ]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
          <SearchInput value={search} onChange={setSearch} placeholder="Search title, skill or strategy" className="w-full sm:w-72" label="Search plans" />
          <div className="w-full sm:w-64">
            <StudentSelect
              students={students}
              value={studentId}
              onChange={(v) => {
                setStudentId(v);
                navigate(withQuery('/plans', { student: v }), { replace: true });
              }}
              blankLabel="All students"
            />
          </div>
          <span className="ml-auto text-[13px] text-muted">
            {rows.length} {rows.length === 1 ? 'plan' : 'plans'}
          </span>
        </div>

        {!plans ? (
          <Spinner />
        ) : plans.length === 0 ? (
          <EmptyState
            icon={Target}
            title="No intervention plans yet"
            action={
              <Button variant="primary" icon={Plus} onClick={() => navigate(createHref)}>
                Create your first plan
              </Button>
            }
          >
            A plan records the target skill, baseline, goals, strategy, schedule and how you will monitor progress.
          </EmptyState>
        ) : rows.length === 0 ? (
          <EmptyState icon={Target} title="No plans match">
            {status !== 'all' ? `There are no ${PLAN_STATUS_LABELS[status].toLowerCase()} plans for the current filters.` : 'Try a different search or student.'}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th scope="col">Plan</th>
                  <th scope="col">Student</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="hidden md:table-cell">
                    Dates
                  </th>
                  <th scope="col" className="min-w-44">
                    Goals
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const st = studentMap.get(p.studentId);
                  const { total, met } = goalSummary(p);
                  const overdue = !!p.reviewDate && p.reviewDate < today && (p.status === 'active' || p.status === 'planned');
                  const first = p.goals.find((g) => goalProgressPercent(g) !== null);
                  return (
                    <tr key={p.id} className="row-link cursor-pointer" onClick={() => navigate(`/plans/${p.id}`)}>
                      <td>
                        <a href={`#/plans/${p.id}`} className="font-medium text-heading hover:underline" onClick={(e) => e.stopPropagation()}>
                          {p.title}
                        </a>
                        {p.targetSkill && <p className="text-[12.5px] text-muted">{p.targetSkill}</p>}
                      </td>
                      <td className="whitespace-nowrap">
                        <a href={`#/students/${p.studentId}?tab=plans`} className="text-ink hover:underline" onClick={(e) => e.stopPropagation()}>
                          {fullName(st)}
                        </a>
                        {p.isSample && <span className="ml-1.5"><SampleBadge /></span>}
                      </td>
                      <td>
                        <PlanStatusBadge status={p.status} />
                      </td>
                      <td className="hidden text-[12.5px] whitespace-nowrap text-soft md:table-cell">
                        <p>Start {fmt(p.startDate)}</p>
                        {p.reviewDate && (
                          <p className={cx(overdue && 'font-medium text-danger-ink')}>
                            Review {fmt(p.reviewDate)} {overdue && <Badge tone="red">Overdue</Badge>}
                          </p>
                        )}
                      </td>
                      <td>
                        <p className="text-[12.5px] text-soft">
                          {met} of {total} met
                        </p>
                        {first && (
                          <div className="mt-1 max-w-48">
                            <ProgressBar value={goalProgressPercent(first) ?? 0} label={first.description} />
                            <p className="mt-0.5 text-[11.5px] text-muted tabular-nums">
                              Latest {latestGoalValue(first)} · target {first.target}
                            </p>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
