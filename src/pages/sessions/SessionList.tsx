import { useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarCheck2, Clock, Pencil, Trash2, UsersRound } from 'lucide-react';
import { db } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import { useStudentMap } from '../../app/data';
import { Badge, EmptyState, IconButton, SampleBadge } from '../../components/ui';
import { deleteSession } from '../../lib/repo';
import { fullName } from '../../lib/insights';
import type { SessionLog } from '../../lib/types';
import { SessionFormModal } from './SessionForm';

export function formatTime(t?: string) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  if (!Number.isFinite(h)) return t;
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m ?? 0).padStart(2, '0')} ${suffix}`;
}

export function SessionList({
  sessions,
  showStudent = true,
  emptyText,
}: {
  sessions: SessionLog[];
  showStudent?: boolean;
  emptyText?: ReactNode;
}) {
  const { fmt } = useSettings();
  const { toast, confirm } = useUi();
  const studentMap = useStudentMap();
  const groups = useLiveQuery(() => db.groups.toArray(), []) ?? [];
  const plans = useLiveQuery(() => db.plans.toArray(), []) ?? [];
  const groupName = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups]);
  const planTitle = useMemo(() => new Map(plans.map((p) => [p.id, p.title])), [plans]);
  const [editing, setEditing] = useState<SessionLog | null>(null);

  const byDate = useMemo(() => {
    const sorted = [...sessions].sort((a, b) =>
      a.date !== b.date ? b.date.localeCompare(a.date) : (b.startTime ?? '').localeCompare(a.startTime ?? '') || b.createdAt.localeCompare(a.createdAt),
    );
    const out: { date: string; rows: SessionLog[] }[] = [];
    for (const s of sorted) {
      const last = out[out.length - 1];
      if (last && last.date === s.date) last.rows.push(s);
      else out.push({ date: s.date, rows: [s] });
    }
    return out;
  }, [sessions]);

  const onDelete = async (s: SessionLog) => {
    const ok = await confirm({
      title: 'Delete session record?',
      tone: 'danger',
      confirmLabel: 'Delete',
      message: (
        <p>
          This deletes the {fmt(s.date)} session for <strong>{fullName(studentMap.get(s.studentId))}</strong>. This cannot be undone.
        </p>
      ),
    });
    if (!ok) return;
    await deleteSession(s.id);
    toast('Session deleted');
  };

  if (!sessions.length) {
    return (
      <EmptyState icon={CalendarCheck2} title="No sessions recorded" compact>
        {emptyText ?? 'Logged intervention sessions will appear here.'}
      </EmptyState>
    );
  }

  return (
    <>
      <div className="space-y-5">
        {byDate.map((day) => (
          <section key={day.date} aria-label={fmt(day.date)}>
            <h3 className="mb-2 flex items-center gap-2 text-[12px] font-semibold tracking-wide text-muted uppercase">
              {fmt(day.date)}
              <span className="font-normal normal-case">
                · {day.rows.length} {day.rows.length === 1 ? 'session' : 'sessions'}
              </span>
            </h3>
            <ul className="divide-y divide-line rounded-md border border-line">
              {day.rows.map((s) => {
                const st = studentMap.get(s.studentId);
                const absent = s.attendance === 'absent';
                return (
                  <li key={s.id} className="flex gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {showStudent && (
                          <a href={`#/students/${s.studentId}?tab=sessions`} className="font-medium text-heading hover:underline">
                            {fullName(st)}
                          </a>
                        )}
                        {s.skill && <span className={showStudent ? 'text-soft' : 'font-medium text-heading'}>{showStudent ? `· ${s.skill}` : s.skill}</span>}
                        {absent && <Badge tone="neutral">Absent</Badge>}
                        {s.performance && !absent && <Badge tone="sage">{s.performance}</Badge>}
                        {s.groupId && (
                          <a href={`#/groups/${s.groupId}`}>
                            <Badge tone="blue">
                              <UsersRound size={11} aria-hidden />
                              {groupName.get(s.groupId) ?? 'Group'}
                            </Badge>
                          </a>
                        )}
                        {s.planId && planTitle.get(s.planId) && (
                          <a href={`#/plans/${s.planId}`} className="text-[12px] text-blue-ink hover:underline">
                            Plan: {planTitle.get(s.planId)}
                          </a>
                        )}
                        {s.isSample && <SampleBadge />}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[12.5px] text-muted">
                        {(s.startTime || s.durationMinutes) && (
                          <span className="inline-flex items-center gap-1">
                            <Clock size={12} aria-hidden />
                            {[formatTime(s.startTime), s.durationMinutes ? `${s.durationMinutes} min` : ''].filter(Boolean).join(' · ')}
                          </span>
                        )}
                        {s.activity && <span>Activity: {s.activity}</span>}
                        {s.strategy && <span>Strategy: {s.strategy}</span>}
                      </div>
                      {(s.notes || s.nextSteps) && (
                        <div className="mt-1.5 space-y-0.5 text-[13px] text-ink">
                          {s.notes && <p className="whitespace-pre-line">{s.notes}</p>}
                          {s.nextSteps && (
                            <p className="text-soft">
                              <span className="font-medium">Next steps:</span> {s.nextSteps}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-start">
                      <IconButton icon={Pencil} label="Edit session" onClick={() => setEditing(s)} />
                      <IconButton icon={Trash2} label="Delete session" onClick={() => onDelete(s)} className="hover:text-danger" />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <SessionFormModal open={!!editing} session={editing} onClose={() => setEditing(null)} />
    </>
  );
}
