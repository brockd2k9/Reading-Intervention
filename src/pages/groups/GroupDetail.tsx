import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarPlus, Pencil, Printer, Trash2, UserMinus, UserPlus, UsersRound } from 'lucide-react';
import { db } from '../../lib/db';
import { useUi } from '../../app/context';
import { useStudents, useStudentMap } from '../../app/data';
import { navigate } from '../../app/router';
import { Avatar, Badge, Button, Card, EmptyState, IconButton, KeyValue, PageHeader, SampleBadge, Select, Spinner } from '../../components/ui';
import { InterventionBadge, gradeLabel } from '../../components/domain';
import { deleteGroup, saveGroup } from '../../lib/repo';
import { fullName, initials } from '../../lib/insights';
import { GroupFormModal, formatSlotTime, slotEnd } from './GroupForm';
import { GroupSessionModal } from '../sessions/SessionForm';
import { SessionList } from '../sessions/SessionList';

export function GroupDetail({ id }: { id: string }) {
  const group = useLiveQuery(async () => (await db.groups.get(id)) ?? null, [id]);
  const sessions = useLiveQuery(() => db.sessions.where('groupId').equals(id).toArray(), [id]) ?? [];
  const studentMap = useStudentMap();
  const active = useStudents() ?? [];
  const { toast, confirm } = useUi();
  const [editOpen, setEditOpen] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [addId, setAddId] = useState('');

  const members = useMemo(() => (group ? group.studentIds.map((sid) => studentMap.get(sid)).filter((s): s is NonNullable<typeof s> => !!s) : []), [group, studentMap]);
  const groupSessionCount = new Set(sessions.map((s) => s.groupSessionId ?? s.id)).size;

  if (group === undefined) return <Spinner />;
  if (group === null) {
    return (
      <div className="card">
        <EmptyState icon={UsersRound} title="Group not found" action={<Button onClick={() => navigate('/groups')}>Back to groups</Button>}>
          This group may have been deleted.
        </EmptyState>
      </div>
    );
  }

  const addable = active.filter((s) => !group.studentIds.includes(s.id));

  const addMember = async () => {
    if (!addId) return;
    await saveGroup({ ...group, studentIds: [...group.studentIds, addId] });
    toast(`${fullName(studentMap.get(addId))} added to ${group.name}`);
    setAddId('');
  };
  const removeMember = async (sid: string) => {
    await saveGroup({ ...group, studentIds: group.studentIds.filter((x) => x !== sid) });
    toast(`${fullName(studentMap.get(sid))} removed from the group`, 'success', {
      label: 'Undo',
      run: async () => {
        const g = await db.groups.get(group.id);
        if (g && !g.studentIds.includes(sid)) await saveGroup({ ...g, studentIds: [...g.studentIds, sid] });
      },
    });
  };
  const onDelete = async () => {
    const ok = await confirm({
      title: 'Delete reading group?',
      tone: 'danger',
      confirmLabel: 'Delete group',
      message: (
        <p>
          This deletes <strong>{group.name}</strong>. Students and their {sessions.length} session records are kept; sessions will no longer be linked to this group.
        </p>
      ),
    });
    if (!ok) return;
    await deleteGroup(group.id);
    toast('Group deleted');
    navigate('/groups');
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Reading Groups', href: '#/groups' }, { label: group.name }]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {group.name}
            {!group.active && <Badge>Inactive</Badge>}
            {group.isSample && <SampleBadge />}
          </span>
        }
        description={(() => { const n = members.filter((m) => m.status === 'active').length; return `${n} student${n === 1 ? '' : 's'} · ${groupSessionCount} group session${groupSessionCount === 1 ? '' : 's'} recorded`; })()}
        actions={
          <>
            <Button icon={Printer} onClick={() => navigate(`/reports?type=group&group=${group.id}`)}>
              Print roster
            </Button>
            <Button icon={Pencil} onClick={() => setEditOpen(true)}>
              Edit
            </Button>
            <IconButton icon={Trash2} label="Delete group" onClick={onDelete} className="hover:text-danger" />
            <Button variant="primary" icon={CalendarPlus} onClick={() => setSessionOpen(true)}>
              Record group session
            </Button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card title="Roster" bodyClassName="p-0">
            {members.length ? (
              <ul className="divide-y divide-line">
                {members.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar text={initials(s)} sample={s.isSample} />
                    <div className="min-w-0 flex-1">
                      <a href={`#/students/${s.id}`} className="font-medium text-heading hover:underline">
                        {fullName(s)}
                      </a>
                      <p className="text-[12.5px] text-muted">
                        {gradeLabel(s.grade)}
                        {s.status === 'archived' ? ' · Archived' : ''}
                      </p>
                    </div>
                    <InterventionBadge status={s.interventionStatus} />
                    <IconButton icon={UserMinus} label={`Remove ${fullName(s)} from group`} onClick={() => removeMember(s.id)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-5 text-[13px] text-muted">No students in this group yet.</p>
            )}
            <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
              <Select aria-label="Student to add" value={addId} onChange={(e) => setAddId(e.target.value)} className="w-auto min-w-56 flex-1 sm:flex-none" disabled={!addable.length}>
                <option value="">{addable.length ? 'Add a student to this group' : 'All active students are in this group'}</option>
                {addable.map((s) => (
                  <option key={s.id} value={s.id}>
                    {fullName(s)} ({gradeLabel(s.grade)})
                  </option>
                ))}
              </Select>
              <Button size="sm" icon={UserPlus} onClick={addMember} disabled={!addId}>
                Add
              </Button>
            </div>
          </Card>

          <Card title="Group session history">
            <SessionList sessions={sessions} emptyText="Use “Record group session” to log attendance and performance for every member at once." />
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Details">
            <KeyValue
              cols={1}
              items={[
                { label: 'Frequency', value: group.frequency },
                { label: 'Session duration', value: group.durationMinutes ? `${group.durationMinutes} minutes` : '' },
                { label: 'Location', value: group.location },
                {
                  label: 'Target skills',
                  value: group.targetSkills.length ? (
                    <span className="flex flex-wrap gap-1">
                      {group.targetSkills.map((t) => (
                        <Badge key={t} tone="blue">
                          {t}
                        </Badge>
                      ))}
                    </span>
                  ) : (
                    ''
                  ),
                },
                { label: 'Notes', value: group.notes ? <span className="whitespace-pre-line">{group.notes}</span> : '' },
              ]}
            />
          </Card>
          <Card title="Schedule">
            {group.schedule.length ? (
              <ul className="space-y-2">
                {group.schedule.map((s) => (
                  <li key={s.id} className="flex items-center justify-between rounded-md bg-surface-2 px-3 py-2 text-sm">
                    <span className="font-medium text-heading">{s.day}</span>
                    <span className="text-soft tabular-nums">
                      {formatSlotTime(s.start)}
                      {group.durationMinutes ? ` – ${formatSlotTime(slotEnd(s.start, group.durationMinutes))}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-muted">No scheduled times. Edit the group to add days and start times.</p>
            )}
          </Card>
        </div>
      </div>

      <GroupFormModal open={editOpen} group={group} onClose={() => setEditOpen(false)} />
      <GroupSessionModal open={sessionOpen} group={group} onClose={() => setSessionOpen(false)} />
    </>
  );
}
