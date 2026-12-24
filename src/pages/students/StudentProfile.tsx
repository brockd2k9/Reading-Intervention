import { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  CalendarCheck2,
  ChartNoAxesCombined,
  ClipboardList,
  FileText,
  ListChecks,
  Pencil,
  SpellCheck2,
  Target,
  UserX,
} from 'lucide-react';
import { useSettings, useUi } from '../../app/context';
import { navigate, withQuery } from '../../app/router';
import { useSkillCatalog } from '../../app/data';
import { Avatar, Badge, Button, Card, EmptyState, KeyValue, PageHeader, SampleBadge, Spinner, Tabs } from '../../components/ui';
import { InterventionBadge, gradeLabel } from '../../components/domain';
import { StudentFormModal } from './StudentForm';
import { archiveStudent, restoreStudent } from '../../lib/repo';
import { ageFromDOB } from '../../lib/dates';
import { fullName, initials, newestFirst, upcomingItems } from '../../lib/insights';
import { FluencySection, GoalsSection, RatingSection, ScoreSection, SkillsSection, useStudentData } from '../progress/sections';
import { AssessmentList } from '../assessments/AssessmentList';
import { SkillSummary } from '../skills/SkillSummary';
import { PlanCard } from '../plans/PlanCard';
import { SessionList } from '../sessions/SessionList';
import { SessionFormModal } from '../sessions/SessionForm';
import { StudentFluencyTab } from '../fluency/FluencyProgress';
import { StudentPhonicsTab } from '../phonics/Progress';

type Tab = 'overview' | 'assessments' | 'skills' | 'plans' | 'sessions' | 'fluency' | 'phonics' | 'progress';

export function StudentProfile({ id, tab: tabParam }: { id: string; tab?: string }) {
  const data = useStudentData(id);
  const { fmt } = useSettings();
  const { toast } = useUi();
  const { categories, skills } = useSkillCatalog();
  const [editOpen, setEditOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const tab = (['overview', 'assessments', 'skills', 'plans', 'sessions', 'fluency', 'phonics', 'progress'].includes(tabParam ?? '') ? tabParam : 'overview') as Tab;
  const setTab = (t: Tab) => navigate(withQuery(`/students/${id}`, { tab: t === 'overview' ? undefined : t }), { replace: true });

  if (data === undefined) return <Spinner />;
  if (data === null)
    return (
      <div className="card">
        <EmptyState icon={UserX} title="Student not found" action={<Button onClick={() => navigate('/students')}>Back to students</Button>}>
          This student may have been permanently deleted.
        </EmptyState>
      </div>
    );

  const s = data.student;
  const age = ageFromDOB(s.dateOfBirth);
  const activePlans = data.plans.filter((p) => p.status === 'active' || p.status === 'planned');
  const presentSessions = data.sessions.filter((x) => x.attendance !== 'absent');
  const minutes = presentSessions.reduce((n, x) => n + (x.durationMinutes ?? 0), 0);
  const lastAssessment = newestFirst(data.assessments)[0];
  const upcoming = upcomingItems([s], data.plans, new Date().toISOString().slice(0, 10), 60);

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Students', href: '#/students' }, { label: fullName(s) }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <Avatar text={initials(s)} sample={s.isSample} />
            {fullName(s)}
            {s.isSample && <SampleBadge />}
            {s.status === 'archived' && <Badge>Archived</Badge>}
          </span>
        }
        description={
          <>
            {gradeLabel(s.grade)}
            {s.studentCode ? ` · ID ${s.studentCode}` : ''}
            {s.readingLevel ? ` · Reading level ${s.readingLevel}` : ''}
          </>
        }
        actions={
          <>
            <Button icon={Pencil} onClick={() => setEditOpen(true)}>
              Edit
            </Button>
            {s.status === 'active' ? (
              <Button
                icon={Archive}
                onClick={async () => {
                  await archiveStudent(s.id);
                  toast(`${fullName(s)} was archived`, 'success', { label: 'Undo', run: () => restoreStudent(s.id) });
                }}
              >
                Archive
              </Button>
            ) : (
              <Button
                icon={ArchiveRestore}
                onClick={async () => {
                  await restoreStudent(s.id);
                  toast(`${fullName(s)} was restored`);
                }}
              >
                Restore
              </Button>
            )}
            <Button icon={FileText} onClick={() => navigate(withQuery('/reports', { type: 'student', student: s.id }))}>
              Report
            </Button>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <QuickAction icon={ClipboardList} label="Record assessment" href={withQuery('#/assessments/new', { student: s.id })} />
        <QuickAction icon={SpellCheck2} label="Quick phonics assessment" href={withQuery('#/phonics', { student: s.id })} />
        <QuickAction icon={CalendarCheck2} label="Log session" onClick={() => setLogOpen(true)} />
        <QuickAction icon={ListChecks} label="Update skills" href={withQuery('#/skills', { student: s.id })} />
        <QuickAction icon={Target} label="New plan" href={withQuery('#/plans/new', { student: s.id })} />
      </div>

      <div className="mb-5">
        <Tabs
          label="Student sections"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'overview', label: 'Overview' },
            { value: 'assessments', label: 'Assessments', count: data.assessments.length },
            { value: 'skills', label: 'Skills' },
            { value: 'plans', label: 'Plans', count: data.plans.length },
            { value: 'sessions', label: 'Sessions', count: presentSessions.length },
            { value: 'fluency', label: 'Fluency' },
            { value: 'phonics', label: 'Phonics Assessment' },
            { value: 'progress', label: 'Progress' },
          ]}
        />
      </div>

      {tab === 'overview' && (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            <Card title="Student information">
              <KeyValue
                items={[
                  { label: 'Grade', value: gradeLabel(s.grade) },
                  { label: 'Intervention status', value: <InterventionBadge status={s.interventionStatus} /> },
                  { label: 'Date of birth', value: s.dateOfBirth ? `${fmt(s.dateOfBirth)}${age !== null ? ` (age ${age})` : ''}` : '' },
                  { label: 'Date added', value: fmt(s.dateAdded) },
                  { label: 'Current reading level', value: s.readingLevel },
                  { label: 'Next assessment due', value: s.nextAssessmentDate ? fmt(s.nextAssessmentDate) : '' },
                  {
                    label: 'Primary reading concerns',
                    value: s.concerns.length ? (
                      <span className="flex flex-wrap gap-1">
                        {s.concerns.map((c) => (
                          <Badge key={c}>{c}</Badge>
                        ))}
                      </span>
                    ) : (
                      ''
                    ),
                  },
                  {
                    label: 'Target skills',
                    value: s.targetSkills.length ? (
                      <span className="flex flex-wrap gap-1">
                        {s.targetSkills.map((c) => (
                          <Badge key={c} tone="blue">
                            {c}
                          </Badge>
                        ))}
                      </span>
                    ) : (
                      ''
                    ),
                  },
                ]}
              />
              {s.notes && (
                <div className="mt-5 border-t border-line pt-4">
                  <p className="text-[12px] font-medium tracking-wide text-muted uppercase">Teacher notes</p>
                  <p className="mt-1 text-sm whitespace-pre-line text-ink">{s.notes}</p>
                </div>
              )}
            </Card>
            <Card
              title="Active and planned interventions"
              actions={
                <Button size="sm" variant="ghost" onClick={() => navigate(withQuery('/plans/new', { student: s.id }))}>
                  New plan
                </Button>
              }
            >
              {activePlans.length ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {activePlans.map((p) => (
                    <PlanCard key={p.id} plan={p} />
                  ))}
                </div>
              ) : (
                <EmptyState compact icon={Target} title="No active plans">
                  Create an intervention plan to set goals and record progress.
                </EmptyState>
              )}
            </Card>
            <Card
              title="Recent sessions"
              actions={
                <Button size="sm" variant="ghost" onClick={() => setTab('sessions')}>
                  View all
                </Button>
              }
            >
              <SessionList sessions={newestFirst(data.sessions).slice(0, 5)} showStudent={false} emptyText="No sessions logged yet." />
            </Card>
          </div>
          <div className="space-y-5">
            <Card title="At a glance">
              <dl className="grid grid-cols-2 gap-3">
                <Glance label="Assessments" value={data.assessments.length} />
                <Glance label="Last assessed" value={lastAssessment ? fmt(lastAssessment.date) : 'Not yet'} small />
                <Glance label="Sessions" value={presentSessions.length} />
                <Glance label="Intervention time" value={minutes >= 60 ? `${Math.round((minutes / 60) * 10) / 10} h` : `${minutes} min`} />
              </dl>
            </Card>
            <Card title="Skill mastery">
              <SkillSummary studentId={s.id} />
            </Card>
            <Card title="Upcoming">
              {upcoming.length ? (
                <ul className="space-y-2.5">
                  {upcoming.map((u, i) => (
                    <li key={i} className="flex items-start gap-3 text-[13px]">
                      <span className="w-20 shrink-0 font-medium text-heading">{fmt(u.date)}</span>
                      <span className="text-soft">{u.label}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-muted">No upcoming assessments, reviews or goal dates in the next 60 days.</p>
              )}
            </Card>
          </div>
        </div>
      )}

      {tab === 'assessments' && (
        <Card
          title="Assessment history"
          description="Every assessment is kept. New results never replace earlier ones."
          actions={
            <>
              <Button size="sm" onClick={() => navigate(withQuery('/assessments', { student: s.id, compare: '1' }))}>
                Compare dates
              </Button>
              <Button size="sm" variant="primary" onClick={() => navigate(withQuery('/assessments/new', { student: s.id }))}>
                Record assessment
              </Button>
            </>
          }
          bodyClassName="p-0"
        >
          <AssessmentList assessments={data.assessments} showStudent={false} emptyText="No assessments recorded yet." />
        </Card>
      )}

      {tab === 'skills' && (
        <Card
          title="Phonics skills"
          actions={
            <Button size="sm" variant="primary" onClick={() => navigate(withQuery('/skills', { student: s.id }))}>
              Open skill tracker
            </Button>
          }
        >
          <SkillsSection data={data} categories={categories} skills={skills} detailed />
        </Card>
      )}

      {tab === 'plans' && (
        <Card
          title="Intervention plans"
          actions={
            <Button size="sm" variant="primary" onClick={() => navigate(withQuery('/plans/new', { student: s.id }))}>
              New plan
            </Button>
          }
        >
          {data.plans.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {[...data.plans]
                .sort((a, b) => b.startDate.localeCompare(a.startDate))
                .map((p) => (
                  <PlanCard key={p.id} plan={p} />
                ))}
            </div>
          ) : (
            <EmptyState compact icon={Target} title="No plans yet">
              Plans hold goals, strategies and progress monitoring details for {s.firstName}.
            </EmptyState>
          )}
        </Card>
      )}

      {tab === 'sessions' && (
        <Card
          title="Session history"
          actions={
            <Button size="sm" variant="primary" onClick={() => setLogOpen(true)}>
              Log session
            </Button>
          }
        >
          <SessionList sessions={data.sessions} showStudent={false} emptyText="No sessions logged yet." />
        </Card>
      )}

      {tab === 'fluency' && <StudentFluencyTab studentId={s.id} />}
      {tab === 'phonics' && <StudentPhonicsTab studentId={s.id} />}

      {tab === 'progress' && (
        <div className="space-y-5">
          <div className="flex justify-end">
            <Button icon={ChartNoAxesCombined} onClick={() => navigate(withQuery('/progress', { student: s.id }))}>
              Open full progress monitoring
            </Button>
          </div>
          <Card>
            <GoalsSection data={data} />
          </Card>
          <Card>
            <FluencySection data={data} />
          </Card>
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <ScoreSection data={data} categories={['phonics']} title="Phonics results" />
            </Card>
            <Card>
              <RatingSection data={data} categories={['comprehension']} title="Comprehension ratings" />
            </Card>
          </div>
        </div>
      )}

      <StudentFormModal open={editOpen} onClose={() => setEditOpen(false)} student={s} />
      <SessionFormModal open={logOpen} onClose={() => setLogOpen(false)} defaults={{ studentId: s.id }} />
    </>
  );
}

function QuickAction({ icon: Icon, label, href, onClick }: { icon: typeof Target; label: string; href?: string; onClick?: () => void }) {
  const cls = 'card flex items-center gap-3 px-4 py-3 text-[13.5px] font-medium text-heading transition-colors hover:border-line-strong hover:bg-surface-2 no-print';
  const body = (
    <>
      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-sage-soft text-sage-ink">
        <Icon size={16} aria-hidden />
      </span>
      {label}
    </>
  );
  return href ? (
    <a href={href} className={cls}>
      {body}
    </a>
  ) : (
    <button type="button" onClick={onClick} className={cls + ' text-left'}>
      {body}
    </button>
  );
}

function Glance({ label, value, small }: { label: string; value: React.ReactNode; small?: boolean }) {
  return (
    <div className="rounded-md bg-surface-2 px-3 py-2.5">
      <dt className="text-[11.5px] font-medium tracking-wide text-muted uppercase">{label}</dt>
      <dd className={small ? 'mt-1 text-sm font-semibold text-heading' : 'mt-0.5 text-xl font-semibold text-heading tabular-nums'}>{value}</dd>
    </div>
  );
}
