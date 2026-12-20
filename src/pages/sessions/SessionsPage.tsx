import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarPlus, Printer, UsersRound, X } from 'lucide-react';
import { db } from '../../lib/db';
import { useSettings } from '../../app/context';
import { useStudents, useStudentMap } from '../../app/data';
import { navigate, withQuery } from '../../app/router';
import { Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select, Spinner, Tabs, cx, useFieldId } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { SimpleBarChart } from '../../components/charts';
import { fillPeriods, fullName, summarizeSessions } from '../../lib/insights';
import { addDays, monthLabel, shortDate, startOfMonth, startOfWeek, todayISO } from '../../lib/dates';
import type { ReadingGroup, SessionLog } from '../../lib/types';
import { GroupSessionModal, SessionFormModal } from './SessionForm';
import { SessionList } from './SessionList';

type Tab = 'history' | 'week' | 'month';

export function SessionsPage({ query }: { query: URLSearchParams }) {
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const groups = useLiveQuery(() => db.groups.toArray(), []) ?? [];
  const students = useStudents(true) ?? [];
  const [tab, setTab] = useState<Tab>('history');
  const [studentId, setStudentId] = useState(query.get('student') ?? '');
  const [groupId, setGroupId] = useState('');
  const [skill, setSkill] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [groupPicker, setGroupPicker] = useState(false);
  const [groupSession, setGroupSession] = useState<ReadingGroup | null>(null);
  const ids = { student: useFieldId('f-st'), group: useFieldId('f-gr'), skill: useFieldId('f-sk'), from: useFieldId('f-from'), to: useFieldId('f-to') };

  useEffect(() => {
    const st = query.get('student');
    if (st) setStudentId(st);
    const g = query.get('group');
    if (query.get('new') === '1') {
      if (g) {
        const grp = groups.find((x) => x.id === g);
        if (grp) setGroupSession(grp);
      } else setFormOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, groups.length]);

  const clearNewParam = () => {
    if (query.get('new')) navigate(withQuery('/sessions', { student: query.get('student') }), { replace: true });
  };

  const filtered = useMemo(() => {
    const q = skill.trim().toLowerCase();
    return (sessions ?? []).filter(
      (s) =>
        (!studentId || s.studentId === studentId) &&
        (!groupId || s.groupId === groupId) &&
        (!from || s.date >= from) &&
        (!to || s.date <= to) &&
        (!q || [s.skill, s.activity, s.strategy].some((v) => (v ?? '').toLowerCase().includes(q))),
    );
  }, [sessions, studentId, groupId, skill, from, to]);

  const hasFilters = !!(studentId || groupId || skill || from || to);
  const clearFilters = () => {
    setStudentId('');
    setGroupId('');
    setSkill('');
    setFrom('');
    setTo('');
  };

  return (
    <>
      <PageHeader
        title="Session Logs"
        description="Record intervention sessions quickly and review session history and activity summaries."
        actions={
          <>
            <Button icon={Printer} onClick={() => navigate(withQuery('/reports', { type: 'sessions', student: studentId, from, to }))}>
              Print summary
            </Button>
            <Button icon={UsersRound} onClick={() => setGroupPicker(true)} disabled={!groups.length} title={groups.length ? undefined : 'Create a reading group first'}>
              Log group session
            </Button>
            <Button variant="primary" icon={CalendarPlus} onClick={() => setFormOpen(true)}>
              Log session
            </Button>
          </>
        }
      />

      <div className="card mb-5 px-5 py-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_150px_150px_auto] lg:items-end">
          <Field label="Student" htmlFor={ids.student}>
            <StudentSelect id={ids.student} students={students} value={studentId} onChange={setStudentId} blankLabel="All students" />
          </Field>
          <Field label="Group" htmlFor={ids.group}>
            <Select id={ids.group} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">All sessions</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Skill or activity" htmlFor={ids.skill}>
            <Input id={ids.skill} value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="Search" />
          </Field>
          <Field label="From" htmlFor={ids.from}>
            <Input id={ids.from} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To" htmlFor={ids.to}>
            <Input id={ids.to} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <Button variant="ghost" icon={X} onClick={clearFilters} disabled={!hasFilters}>
            Clear
          </Button>
        </div>
      </div>

      <div className="card">
        <div className="px-5 pt-2">
          <Tabs
            label="Session views"
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'history', label: 'History', count: filtered.length },
              { value: 'week', label: 'Weekly summary' },
              { value: 'month', label: 'Monthly summary' },
            ]}
          />
        </div>
        <div className="p-5">
          {!sessions ? (
            <Spinner />
          ) : tab === 'history' ? (
            sessions.length === 0 ? (
              <EmptyState
                icon={CalendarPlus}
                title="No sessions logged yet"
                action={
                  <Button variant="primary" icon={CalendarPlus} onClick={() => setFormOpen(true)}>
                    Log your first session
                  </Button>
                }
              >
                Logging a session takes under a minute: choose the student, the skill practiced and how it went.
              </EmptyState>
            ) : (
              <SessionList sessions={filtered} emptyText="No sessions match the current filters." />
            )
          ) : (
            <Summary sessions={filtered} by={tab} />
          )}
        </div>
      </div>

      <SessionFormModal
        open={formOpen}
        defaults={{ studentId: studentId || undefined }}
        onClose={() => {
          setFormOpen(false);
          clearNewParam();
        }}
      />
      <GroupPickerModal
        open={groupPicker}
        groups={groups.filter((g) => g.active)}
        onClose={() => setGroupPicker(false)}
        onPick={(g) => {
          setGroupPicker(false);
          setGroupSession(g);
        }}
      />
      {groupSession && (
        <GroupSessionModal
          open
          group={groupSession}
          onClose={() => {
            setGroupSession(null);
            clearNewParam();
          }}
        />
      )}
    </>
  );
}

function GroupPickerModal({ open, groups, onClose, onPick }: { open: boolean; groups: ReadingGroup[]; onClose: () => void; onPick: (g: ReadingGroup) => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Log group session" description="Choose the group you worked with." size="sm">
      {groups.length ? (
        <ul className="space-y-1.5">
          {groups.map((g) => (
            <li key={g.id}>
              <button type="button" onClick={() => onPick(g)} className="flex w-full items-center justify-between rounded-md border border-line px-3 py-2.5 text-left hover:border-line-strong hover:bg-surface-2">
                <span className="font-medium text-heading">{g.name}</span>
                <span className="text-[12.5px] text-muted">{g.studentIds.length} students</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">There are no active reading groups. Create a group in Reading Groups first.</p>
      )}
    </Modal>
  );
}

function Summary({ sessions, by }: { sessions: SessionLog[]; by: 'week' | 'month' }) {
  const { fmt } = useSettings();
  const studentMap = useStudentMap();
  const count = 12;
  const latest = sessions.reduce((m, s) => (s.date > m ? s.date : m), '');
  const end = latest && latest > todayISO() ? latest : todayISO();
  const rows = useMemo(() => fillPeriods(summarizeSessions(sessions, by), by, end, count), [sessions, by, end, count]);
  const [selected, setSelected] = useState<string>('');
  const selectedKey = selected && rows.some((r) => r.period === selected) ? selected : [...rows].reverse().find((r) => r.sessions > 0)?.period ?? rows[rows.length - 1]?.period;

  const label = (p: string) => (by === 'week' ? `Week of ${shortDate(p)}` : monthLabel(p));
  const periodEnd = (p: string) => (by === 'week' ? addDays(p, 6) : addDays(startOfMonth(addDays(p, 32)), -1));

  const breakdown = useMemo(() => {
    if (!selectedKey) return [];
    const endP = periodEnd(selectedKey);
    const m = new Map<string, { sessions: number; minutes: number; absent: number; skills: Set<string> }>();
    for (const s of sessions) {
      const key = by === 'week' ? startOfWeek(s.date) : startOfMonth(s.date);
      if (key !== selectedKey || s.date > endP) continue;
      const e = m.get(s.studentId) ?? { sessions: 0, minutes: 0, absent: 0, skills: new Set<string>() };
      if (s.attendance === 'absent') e.absent++;
      else {
        e.sessions++;
        e.minutes += s.durationMinutes ?? 0;
        if (s.skill) e.skills.add(s.skill);
      }
      m.set(s.studentId, e);
    }
    return [...m.entries()].map(([id, e]) => ({ id, ...e })).sort((a, b) => fullName(studentMap.get(a.id)).localeCompare(fullName(studentMap.get(b.id))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, selectedKey, by, studentMap]);

  const totals = rows.reduce((t, r) => ({ sessions: t.sessions + r.sessions, minutes: t.minutes + r.minutes }), { sessions: 0, minutes: 0 });

  if (!sessions.length) {
    return (
      <EmptyState icon={CalendarPlus} title="Nothing to summarize" compact>
        Summaries are calculated from logged sessions. No sessions match the current filters.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={`Sessions (last ${count} ${by === 'week' ? 'weeks' : 'months'})`} value={totals.sessions} />
        <Stat label="Minutes of intervention" value={totals.minutes.toLocaleString()} />
        <Stat label={`Average sessions per ${by}`} value={(totals.sessions / count).toFixed(1)} />
      </div>
      <div>
        <p className="mb-2 text-[13px] font-medium text-soft">Sessions per {by}</p>
        <SimpleBarChart data={rows as unknown as Record<string, unknown>[]} xKey="period" xFormatter={(p) => (by === 'week' ? shortDate(p) : monthLabel(p).split(' ')[0])} series={[{ key: 'sessions', label: 'Sessions', color: '#3F6386' }]} height={200} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="overflow-x-auto rounded-md border border-line">
          <table className="table-base">
            <thead>
              <tr>
                <th scope="col">{by === 'week' ? 'Week' : 'Month'}</th>
                <th scope="col" className="text-right">
                  Sessions
                </th>
                <th scope="col" className="text-right">
                  Minutes
                </th>
                <th scope="col" className="text-right">
                  Students
                </th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr
                  key={r.period}
                  className={cx('row-link cursor-pointer', r.period === selectedKey && '[&>td]:bg-blue-soft')}
                  onClick={() => setSelected(r.period)}
                  tabIndex={0}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setSelected(r.period))}
                  aria-selected={r.period === selectedKey}
                >
                  <td className="whitespace-nowrap">{label(r.period)}</td>
                  <td className="text-right tabular-nums">{r.sessions}</td>
                  <td className="text-right tabular-nums">{r.minutes}</td>
                  <td className="text-right tabular-nums">{r.students}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Card
          title={selectedKey ? label(selectedKey) : 'Breakdown'}
          description={selectedKey ? `${fmt(selectedKey)} – ${fmt(periodEnd(selectedKey))} · select a row to change` : undefined}
          bodyClassName="p-0"
        >
          {breakdown.length ? (
            <table className="table-base">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col" className="text-right">
                    Sessions
                  </th>
                  <th scope="col" className="text-right">
                    Minutes
                  </th>
                  <th scope="col">Skills practiced</th>
                </tr>
              </thead>
              <tbody>
                {breakdown.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <a href={`#/students/${b.id}?tab=sessions`} className="font-medium text-heading hover:underline">
                        {fullName(studentMap.get(b.id))}
                      </a>
                      {b.absent > 0 && <span className="block text-[12px] text-muted">{b.absent} absent</span>}
                    </td>
                    <td className="text-right tabular-nums">{b.sessions}</td>
                    <td className="text-right tabular-nums">{b.minutes}</td>
                    <td className="text-[12.5px] text-soft">{[...b.skills].join(', ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="px-5 py-6 text-[13px] text-muted">No sessions in this period.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-md border border-line bg-surface-2 px-4 py-3">
      <p className="text-[12.5px] text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold text-heading tabular-nums">{value}</p>
    </div>
  );
}
