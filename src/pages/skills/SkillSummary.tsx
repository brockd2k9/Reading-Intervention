import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight } from 'lucide-react';
import { db } from '../../lib/db';
import { useSkillCatalog } from '../../app/data';
import { latestSkillStatus, skillStatusCounts } from '../../lib/insights';
import { SKILL_STATUSES, SKILL_STATUS_META } from '../../lib/defaults';
import { StatusStrip } from './SkillTracker';
import { StatusDot } from './SkillDialogs';

/** Compact per-category skill progress for one student. */
export function SkillSummary({ studentId }: { studentId: string }) {
  const catalog = useSkillCatalog();
  const records = useLiveQuery(() => db.skillRecords.where('studentId').equals(studentId).toArray(), [studentId]);
  const latest = useMemo(() => latestSkillStatus(records ?? []), [records]);
  const total = skillStatusCounts(studentId, catalog.skills, latest);
  const touched = (records ?? []).length > 0;

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <p className="text-[13px] text-muted">
          <span className="font-semibold text-heading">{total.mastered}</span> of {catalog.skills.length} skills mastered
          {total['needs-review'] > 0 && <span className="text-danger-ink"> · {total['needs-review']} need review</span>}
        </p>
        <a href={`#/skills?student=${studentId}`} className="inline-flex items-center gap-1 text-[13px] font-medium text-blue-ink hover:underline">
          Open tracker <ArrowRight size={13} aria-hidden />
        </a>
      </div>
      <StatusStrip counts={total} total={catalog.skills.length} />
      {!touched ? (
        <p className="mt-3 text-[13px] text-muted">No skill statuses recorded yet. All skills show as not introduced.</p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {catalog.categories.map((c) => {
            const skills = catalog.byCategory(c.id);
            if (!skills.length) return null;
            const counts = skillStatusCounts(studentId, skills, latest);
            return (
              <li key={c.id} className="grid grid-cols-[minmax(0,150px)_minmax(0,1fr)_56px] items-center gap-3 text-[13px]">
                <span className="truncate text-ink">{c.name}</span>
                <StatusStrip counts={counts} total={skills.length} height="h-2" />
                <span className="text-right text-muted tabular-nums">
                  {counts.mastered}/{skills.length}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <ul className="mt-4 flex flex-wrap gap-x-3 gap-y-1">
        {SKILL_STATUSES.map((s) => (
          <li key={s} className="flex items-center gap-1.5 text-[11.5px] text-muted">
            <StatusDot status={s} /> {SKILL_STATUS_META[s].label}
          </li>
        ))}
      </ul>
    </div>
  );
}
