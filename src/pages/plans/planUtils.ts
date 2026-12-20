import type { InterventionPlan, PlanGoal } from '../../lib/types';
import { goalDirection, goalPercent } from '../../lib/calc';
import { latestGoalValue } from '../../lib/insights';

export function goalSummary(plan: InterventionPlan) {
  const total = plan.goals.length;
  const met = plan.goals.filter((g) => g.status === 'met').length;
  return { total, met };
}

/** Neutral, data-only description of where the latest recorded value sits. */
export function goalDirectionText(goal: PlanGoal): string {
  const latest = latestGoalValue(goal);
  if (latest === null) return goal.progress.length ? 'Progress notes recorded without numeric values.' : 'No progress recorded yet.';
  const d = goalDirection(goal.baseline, goal.target, latest);
  switch (d) {
    case 'toward':
      if (goal.target !== null && (goal.target > (goal.baseline ?? 0) ? latest >= goal.target : latest <= goal.target)) {
        return 'Latest recorded value has reached the target.';
      }
      return 'Latest recorded value is closer to the target than the baseline.';
    case 'away':
      return 'Latest recorded value is further from the target than the baseline.';
    case 'flat':
      return 'Latest recorded value is the same as the baseline.';
    default:
      return 'Add a baseline and target to compare recorded values.';
  }
}

export function goalProgressPercent(goal: PlanGoal): number | null {
  return goalPercent(goal.baseline, goal.target, latestGoalValue(goal));
}

export const FREQUENCY_SUGGESTIONS = ['Daily', '4 times per week', '3 times per week', '2 times per week', 'Weekly'];
export const DURATION_SUGGESTIONS = ['20 minutes per session', '30 minutes per session', '45 minutes per session', '6 weeks', '8 weeks', '12 weeks'];
export const MONITORING_SUGGESTIONS = [
  'Weekly oral reading fluency check',
  'Biweekly phonics skill check',
  'Skill tracker observations',
  'Comprehension retell rating every 2 weeks',
  'Sight word list check every 2 weeks',
];
