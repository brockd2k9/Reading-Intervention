import { CalendarClock, Target } from 'lucide-react';
import type { InterventionPlan } from '../../lib/types';
import { useSettings } from '../../app/context';
import { useStudentMap } from '../../app/data';
import { Badge, ProgressBar, SampleBadge, cx } from '../../components/ui';
import { PlanStatusBadge } from '../../components/domain';
import { fullName, latestGoalValue } from '../../lib/insights';
import { todayISO } from '../../lib/dates';
import { goalProgressPercent, goalSummary } from './planUtils';

export function PlanCard({ plan, showStudent = false }: { plan: InterventionPlan; showStudent?: boolean }) {
  const { fmt } = useSettings();
  const studentMap = useStudentMap();
  const { total, met } = goalSummary(plan);
  const overdue = !!plan.reviewDate && plan.reviewDate < todayISO() && (plan.status === 'active' || plan.status === 'planned');
  const numericGoals = plan.goals.filter((g) => goalProgressPercent(g) !== null);

  return (
    <a href={`#/plans/${plan.id}`} className="card block p-4 transition-colors hover:border-line-strong hover:bg-surface-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {showStudent && <p className="text-[12.5px] font-medium text-soft">{fullName(studentMap.get(plan.studentId))}</p>}
          <p className="font-semibold text-heading">{plan.title}</p>
          {plan.targetSkill && (
            <p className="mt-0.5 flex items-center gap-1 text-[12.5px] text-muted">
              <Target size={12} aria-hidden /> {plan.targetSkill}
            </p>
          )}
        </div>
        <div className="flex shrink-0 gap-1">
          {plan.isSample && <SampleBadge />}
          <PlanStatusBadge status={plan.status} />
        </div>
      </div>
      <div className="mt-3 space-y-2">
        {numericGoals.slice(0, 2).map((g) => (
          <div key={g.id}>
            <div className="mb-1 flex justify-between gap-2 text-[12px]">
              <span className="truncate text-soft">{g.description}</span>
              <span className="shrink-0 text-muted tabular-nums">
                {latestGoalValue(g)} / {g.target}
              </span>
            </div>
            <ProgressBar value={goalProgressPercent(g) ?? 0} label={g.description} />
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
        <span>
          {met} of {total} {total === 1 ? 'goal' : 'goals'} met
        </span>
        <span>Started {fmt(plan.startDate)}</span>
        {plan.reviewDate && (
          <span className={cx('inline-flex items-center gap-1', overdue && 'font-medium text-danger-ink')}>
            <CalendarClock size={12} aria-hidden />
            Review {fmt(plan.reviewDate)}
            {overdue && <Badge tone="red">Overdue</Badge>}
          </span>
        )}
      </div>
    </a>
  );
}
