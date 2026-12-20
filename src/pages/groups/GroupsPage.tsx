import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarDays, Clock, MapPin, Plus, Printer, UsersRound } from 'lucide-react';
import { db } from '../../lib/db';
import { useStudentMap } from '../../app/data';
import { navigate } from '../../app/router';
import { Avatar, Badge, Button, EmptyState, PageHeader, SampleBadge, Spinner, Tabs, cx } from '../../components/ui';
import { fullName, initials } from '../../lib/insights';
import { WEEKDAYS } from '../../lib/defaults';
import type { ReadingGroup, Weekday } from '../../lib/types';
import { GroupFormModal, formatSlotTime, slotEnd } from './GroupForm';

export function GroupsPage({ query }: { query: URLSearchParams }) {
  const groups = useLiveQuery(() => db.groups.toArray(), []);
  const tab: 'groups' | 'schedule' = query.get('tab') === 'schedule' ? 'schedule' : 'groups';
  const setTab = (t: 'groups' | 'schedule') => navigate(t === 'schedule' ? '/groups?tab=schedule' : '/groups', { replace: true });
  const [formOpen, setFormOpen] = useState(false);
  const [showInactive, setShowInactive] = useState(false);

  useEffect(() => {
    if (query.get('new') === '1') setFormOpen(true);
  }, [query]);

  const sorted = useMemo(() => [...(groups ?? [])].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)), [groups]);
  const inactiveCount = sorted.filter((g) => !g.active).length;
  const shown = showInactive ? sorted : sorted.filter((g) => g.active);

  return (
    <>
      <PageHeader
        title="Reading Groups"
        description="Organize students into intervention groups, set schedules and record group sessions."
        actions={
          <>
            <Button icon={Printer} onClick={() => navigate('/reports?type=group')} disabled={!groups?.length}>
              Print schedule
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setFormOpen(true)}>
              Create group
            </Button>
          </>
        }
      />

      <div className="mb-5">
        <Tabs
          label="Group views"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'groups', label: 'Groups', count: groups?.filter((g) => g.active).length },
            { value: 'schedule', label: 'Weekly schedule' },
          ]}
        />
      </div>

      {!groups ? (
        <Spinner />
      ) : groups.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={UsersRound}
            title="No reading groups yet"
            action={
              <Button variant="primary" icon={Plus} onClick={() => setFormOpen(true)}>
                Create your first group
              </Button>
            }
          >
            Groups let you schedule small-group intervention and record a session for every member at once.
          </EmptyState>
        </div>
      ) : tab === 'groups' ? (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((g) => (
              <GroupCard key={g.id} group={g} />
            ))}
          </div>
          {inactiveCount > 0 && (
            <div className="mt-4 text-center">
              <Button variant="ghost" size="sm" onClick={() => setShowInactive((v) => !v)}>
                {showInactive ? 'Hide inactive groups' : `Show ${inactiveCount} inactive ${inactiveCount === 1 ? 'group' : 'groups'}`}
              </Button>
            </div>
          )}
        </>
      ) : (
        <WeeklySchedule groups={groups.filter((g) => g.active)} />
      )}

      <GroupFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          if (query.get('new')) navigate('/groups', { replace: true });
        }}
        onSaved={(g) => navigate(`/groups/${g.id}`)}
      />
    </>
  );
}

function GroupCard({ group }: { group: ReadingGroup }) {
  const studentMap = useStudentMap();
  const members = group.studentIds.map((id) => studentMap.get(id)).filter((s): s is NonNullable<typeof s> => !!s && s.status === 'active');
  return (
    <a href={`#/groups/${group.id}`} className={cx('card flex flex-col p-5 transition-colors hover:border-line-strong hover:bg-surface-2', !group.active && 'opacity-70')}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-semibold text-heading">{group.name}</h2>
        <div className="flex gap-1">
          {!group.active && <Badge>Inactive</Badge>}
          {group.isSample && <SampleBadge />}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <div className="flex -space-x-2">
          {members.slice(0, 6).map((s) => (
            <span key={s.id} className="rounded-full ring-2 ring-surface">
              <Avatar text={initials(s)} sample={s.isSample} />
            </span>
          ))}
        </div>
        <span className="text-[13px] text-muted">
          {members.length} {members.length === 1 ? 'student' : 'students'}
        </span>
      </div>
      {members.length > 0 && <p className="mt-2 line-clamp-2 text-[12.5px] text-soft">{members.map((s) => fullName(s)).join(', ')}</p>}
      {group.targetSkills.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1">
          {group.targetSkills.map((t) => (
            <Badge key={t} tone="blue">
              {t}
            </Badge>
          ))}
        </div>
      )}
      <div className="mt-auto space-y-1 pt-4 text-[12.5px] text-muted">
        {(group.frequency || group.durationMinutes) && (
          <p className="flex items-center gap-1.5">
            <Clock size={13} aria-hidden />
            {[group.frequency, group.durationMinutes ? `${group.durationMinutes} min` : ''].filter(Boolean).join(' · ')}
          </p>
        )}
        {group.schedule.length > 0 && (
          <p className="flex items-center gap-1.5">
            <CalendarDays size={13} aria-hidden />
            {group.schedule.map((s) => `${s.day} ${formatSlotTime(s.start)}`).join(', ')}
          </p>
        )}
        {group.location && (
          <p className="flex items-center gap-1.5">
            <MapPin size={13} aria-hidden />
            {group.location}
          </p>
        )}
      </div>
    </a>
  );
}

export function WeeklySchedule({ groups }: { groups: ReadingGroup[] }) {
  const studentMap = useStudentMap();
  const used = new Set(groups.flatMap((g) => g.schedule.map((s) => s.day)));
  const days = WEEKDAYS.filter((d, i) => i < 5 || used.has(d)) as Weekday[];
  const unscheduled = groups.filter((g) => !g.schedule.length);
  const memberCount = (g: ReadingGroup) => g.studentIds.filter((id) => studentMap.get(id)?.status === 'active').length;

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <div className="grid min-w-[720px] gap-3" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
          {days.map((d) => {
            const slots = groups
              .flatMap((g) => g.schedule.filter((s) => s.day === d).map((s) => ({ g, s })))
              .sort((a, b) => a.s.start.localeCompare(b.s.start));
            return (
              <section key={d} className="card min-h-40" aria-label={d}>
                <h3 className="border-b border-line px-3 py-2 text-[12px] font-semibold tracking-wide text-muted uppercase">{d}</h3>
                <ul className="space-y-2 p-2">
                  {slots.map(({ g, s }) => (
                    <li key={s.id}>
                      <a href={`#/groups/${g.id}`} className="block rounded-md border-l-[3px] border-sage bg-surface-2 px-2.5 py-2 hover:bg-surface-3">
                        <p className="text-[12px] font-medium text-soft tabular-nums">
                          {formatSlotTime(s.start)}
                          {g.durationMinutes ? ` – ${formatSlotTime(slotEnd(s.start, g.durationMinutes))}` : ''}
                        </p>
                        <p className="mt-0.5 text-[13px] leading-snug font-semibold text-heading">{g.name}</p>
                        <p className="text-[12px] text-muted">
                          {memberCount(g)} student{memberCount(g) === 1 ? '' : 's'}{g.location ? ` · ${g.location}` : ''}
                        </p>
                      </a>
                    </li>
                  ))}
                  {!slots.length && <li className="px-1 py-2 text-[12px] text-muted">No groups</li>}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
      {unscheduled.length > 0 && (
        <p className="text-[13px] text-muted">
          Not scheduled:{' '}
          {unscheduled.map((g, i) => (
            <span key={g.id}>
              {i > 0 && ', '}
              <a href={`#/groups/${g.id}`} className="text-blue-ink hover:underline">
                {g.name}
              </a>
            </span>
          ))}
          . Add days and times by editing the group.
        </p>
      )}
    </div>
  );
}
