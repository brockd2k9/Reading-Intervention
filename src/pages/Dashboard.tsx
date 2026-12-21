import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  ArrowRight,
  BookOpenCheck,
  CalendarCheck2,
  CalendarClock,
  ClipboardList,
  FileText,
  FlaskConical,
  Flag,
  History,
  ListChecks,
  Target,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { db } from '../lib/db';
import { useSettings, useUi } from '../app/context';
import { useSkillCatalog, useTemplates } from '../app/data';
import { navigate, withQuery } from '../app/router';
import { Avatar, Button, Card, EmptyState, PageHeader, SampleBadge, Segmented, Spinner, StatCard, cx } from '../components/ui';
import { ChartEmpty, SimpleBarChart, CHART_COLORS } from '../components/charts';
import { gradeLabel, SKILL_COLOR } from '../components/domain';
import { loadSampleData } from '../lib/sample';
import {
  fillPeriods,
  fullName,
  goalsNeedingUpdate,
  initials,
  latestGoalValue,
  latestSkillStatus,
  oldestFirst,
  recentActivity,
  studentsMakingProgress,
  studentsRequiringReview,
  summarizeSessions,
  upcomingItems,
  byName,
} from '../lib/insights';
import { goalPercent } from '../lib/calc';
import { monthLabel, relativeTime, shortDate, todayISO, startOfMonth } from '../lib/dates';
import { SKILL_STATUSES, SKILL_STATUS_META } from '../lib/defaults';

export function Dashboard() {
  const { settings, fmt } = useSettings();
  const { toast } = useUi();
  const templates = useTemplates();
  const { skills, skillName } = useSkillCatalog();
  const today = todayISO();
  const data = useLiveQuery(async () => {
    const [students, assessments, plans, sessions, skillRecords] = await Promise.all([
      db.students.toArray(),
      db.assessments.toArray(),
      db.plans.toArray(),
      db.sessions.toArray(),
      db.skillRecords.toArray(),
    ]);
    return { students, assessments, plans, sessions, skillRecords };
  }, []);
  const [activityRange, setActivityRange] = useState<'week' | 'month'>('week');

  const derived = useMemo(() => {
    if (!data) return null;
    const active = data.students.filter((s) => s.status === 'active').sort(byName);
    const activeIds = new Set(active.map((s) => s.id));
    const skillLatest = latestSkillStatus(data.skillRecords);
    const review = studentsRequiringReview(data.students, data.plans, skillLatest, today);
    const reviewStudents = new Set(review.map((r) => r.studentId));
    const progressing = studentsMakingProgress(data.plans, activeIds);
    const staleGoals = goalsNeedingUpdate(data.plans, today, settings.goalUpdateDays, activeIds);
    const staleStudents = new Set(staleGoals.map((g) => g.plan.studentId));
    const activePlans = data.plans.filter((p) => p.status === 'active' && activeIds.has(p.studentId));
    const upcoming = upcomingItems(data.students, data.plans, today, 30);
    const presentSessions = data.sessions.filter((s) => s.attendance !== 'absent');
    const templateName = (id: string) => templates.find((t) => t.id === id)?.name ?? 'Assessment';
    const activity = recentActivity({ ...data, templateName, skillName }, 8);
    return { active, activeIds, skillLatest, review, reviewStudents, progressing, staleGoals, staleStudents, activePlans, upcoming, presentSessions, activity };
  }, [data, today, settings.goalUpdateDays, templates, skillName]);

  if (!data || !derived) return <Spinner />;
  const byId = new Map(data.students.map((s) => [s.id, s]));
  const name = (id: string) => fullName(byId.get(id));
  const greeting = settings.teacherName ? `Welcome back, ${settings.teacherName}` : 'Dashboard';

  if (data.students.length === 0) {
    return (
      <>
        <PageHeader title={greeting} description="An overview of your reading intervention work will appear here." />
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2" title="Getting started">
            <ol className="space-y-4">
              {[
                { icon: UserPlus, title: 'Add your students', text: 'Only a first name and grade are needed.', href: '#/students?new=1', cta: 'Add student' },
                { icon: ClipboardList, title: 'Record a baseline assessment', text: 'Phonics, fluency, comprehension or your own custom assessment.', href: '#/assessments/new', cta: 'Record assessment' },
                { icon: Target, title: 'Create an intervention plan', text: 'Set goals, strategies and how you will monitor progress.', href: '#/plans/new', cta: 'Create plan' },
                { icon: CalendarCheck2, title: 'Log sessions as you teach', text: 'A session takes under a minute to record.', href: '#/sessions?new=1', cta: 'Log session' },
              ].map((s, i) => (
                <li key={s.title} className="flex items-start gap-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sage-soft text-[13px] font-semibold text-sage-ink">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-heading">{s.title}</p>
                    <p className="text-[13px] text-muted">{s.text}</p>
                  </div>
                  <a href={s.href} className="text-[13px] font-medium whitespace-nowrap text-blue-ink hover:underline">
                    {s.cta}
                  </a>
                </li>
              ))}
            </ol>
          </Card>
          <Card title="Explore with sample data">
            <p className="text-[13.5px] text-soft">Load five fictional students with assessments, plans, sessions and groups to see how everything fits together. Sample records are clearly labeled and can be removed in one step.</p>
            <Button
              className="mt-4"
              variant="primary"
              icon={FlaskConical}
              onClick={async () => {
                const n = await loadSampleData();
                toast(`Sample data loaded (${n} fictional records)`);
              }}
            >
              Load sample data
            </Button>
          </Card>
        </div>
      </>
    );
  }

  // ---------- Charts data ----------
  const weekly = fillPeriods(summarizeSessions(data.sessions, 'week'), 'week', today, 10);
  const monthly = fillPeriods(summarizeSessions(data.sessions, 'month'), 'month', today, 6);
  const activitySeries = activityRange === 'week' ? weekly : monthly;

  const assessByMonth = fillPeriods([], 'month', today, 6).map((m) => {
    const row: Record<string, unknown> = { period: m.period };
    for (const cat of ['phonics', 'spelling', 'fluency', 'comprehension', 'general', 'custom']) {
      row[cat] = data.assessments.filter((a) => a.category === cat && startOfMonth(a.date) === m.period).length;
    }
    return row;
  });
  const usedCats = (['phonics', 'spelling', 'fluency', 'comprehension', 'general', 'custom'] as const).filter((c) => assessByMonth.some((r) => (r[c] as number) > 0));
  const catLabel = { phonics: 'Phonics', spelling: 'Spelling', fluency: 'Fluency', comprehension: 'Comprehension', general: 'General', custom: 'Custom' };

  const fluencyRows = derived.active
    .map((s) => {
      const fl = oldestFirst(data.assessments.filter((a) => a.studentId === s.id && a.category === 'fluency' && a.fluency?.wcpm != null));
      if (fl.length < 1) return null;
      return {
        name: s.firstName + (s.lastName ? ` ${s.lastName[0]}.` : ''),
        baseline: fl[0].fluency!.wcpm,
        recent: fl.length > 1 ? fl[fl.length - 1].fluency!.wcpm : null,
      };
    })
    .filter(Boolean) as { name: string; baseline: number; recent: number | null }[];

  const skillRows = derived.active
    .map((s) => {
      const row: Record<string, unknown> = { name: s.firstName + (s.lastName ? ` ${s.lastName[0]}.` : '') };
      let any = 0;
      for (const st of SKILL_STATUSES) {
        if (st === 'not-introduced') continue;
        const n = skills.filter((k) => derived.skillLatest.get(`${s.id}|${k.id}`)?.status === st).length;
        row[st] = n;
        any += n;
      }
      return any ? row : null;
    })
    .filter(Boolean) as Record<string, unknown>[];

  // Student overview rows
  const overview = derived.active.map((s) => {
    const fl = oldestFirst(data.assessments.filter((a) => a.studentId === s.id && a.category === 'fluency' && a.fluency?.wcpm != null));
    const goals = data.plans.filter((p) => p.studentId === s.id && p.status === 'active').flatMap((p) => p.goals.filter((g) => g.status === 'in-progress'));
    const pcts = goals.map((g) => goalPercent(g.baseline, g.target, latestGoalValue(g))).filter((x): x is number => x !== null);
    const mastered = skills.filter((k) => derived.skillLatest.get(`${s.id}|${k.id}`)?.status === 'mastered').length;
    const tracked = skills.filter((k) => derived.skillLatest.has(`${s.id}|${k.id}`)).length;
    const lastSession = data.sessions.filter((x) => x.studentId === s.id && x.attendance !== 'absent').sort((a, b) => b.date.localeCompare(a.date))[0];
    return {
      s,
      wcpmFirst: fl[0]?.fluency!.wcpm ?? null,
      wcpmLast: fl.length > 1 ? fl[fl.length - 1].fluency!.wcpm : null,
      goalPct: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
      goalCount: goals.length,
      mastered,
      tracked,
      lastSession: lastSession?.date,
    };
  });

  const thisMonth = startOfMonth(today);
  const sessionsThisMonth = derived.presentSessions.filter((s) => startOfMonth(s.date) === thisMonth).length;

  return (
    <>
      <PageHeader
        title={greeting}
        description={`${new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}${settings.academicYear ? ` · Academic year ${settings.academicYear}` : ''}`}
        actions={
          <Button icon={FileText} onClick={() => navigate('/reports')}>
            Reports
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Active students" value={derived.active.length} icon={Users} href="#/students" hint={data.students.length > derived.active.length ? `${data.students.length - derived.active.length} archived` : 'All students active'} />
        <StatCard label="Active intervention plans" value={derived.activePlans.length} icon={Target} href="#/plans?status=active" hint={`${data.plans.filter((p) => p.status === 'planned').length} planned`} />
        <StatCard label="Assessments completed" value={data.assessments.length} icon={ClipboardList} href="#/assessments" hint={`${data.assessments.filter((a) => startOfMonth(a.date) === thisMonth).length} this month`} />
        <StatCard label="Sessions recorded" value={derived.presentSessions.length} icon={CalendarCheck2} href="#/sessions" hint={`${sessionsThisMonth} this month`} />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <StatCard label="Students requiring review" value={derived.reviewStudents.size} icon={AlertCircle} tone={derived.reviewStudents.size ? 'amber' : 'neutral'} hint="Overdue plan reviews, skills marked Needs review, or assessments past due" />
        <StatCard label="Students making progress" value={derived.progressing.size} icon={TrendingUp} tone="sage" hint="Latest recorded goal value is closer to the target than the baseline, or a goal is met" />
        <StatCard label="Goals needing an update" value={derived.staleGoals.length} icon={Flag} tone={derived.staleGoals.length ? 'blue' : 'neutral'} hint={`${derived.staleStudents.size} ${derived.staleStudents.size === 1 ? "student" : "students"} · no progress recorded in ${settings.goalUpdateDays} days`} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card title="Quick actions" className="lg:col-span-1">
          <div className="grid gap-2">
            {[
              { icon: UserPlus, label: 'Add student', href: '#/students?new=1' },
              { icon: ClipboardList, label: 'Record assessment', href: '#/assessments/new' },
              { icon: CalendarCheck2, label: 'Log intervention session', href: '#/sessions?new=1' },
              { icon: Target, label: 'Create intervention plan', href: '#/plans/new' },
              { icon: ListChecks, label: 'Update phonics skills', href: '#/skills' },
              { icon: FileText, label: 'Generate report', href: '#/reports' },
            ].map((a) => (
              <a key={a.label} href={a.href} className="group flex items-center gap-3 rounded-md border border-line px-3 py-2.5 text-[13.5px] font-medium text-heading transition-colors hover:border-line-strong hover:bg-surface-2">
                <a.icon size={16} className="text-sage-ink" aria-hidden />
                {a.label}
                <ArrowRight size={14} className="ml-auto text-muted opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
              </a>
            ))}
          </div>
        </Card>

        <Card title="Needs attention" className="lg:col-span-2" bodyClassName="p-0">
          {derived.review.length === 0 && derived.staleGoals.length === 0 ? (
            <EmptyState compact icon={BookOpenCheck} title="Nothing needs attention right now">
              Overdue plan reviews, skills marked "Needs review", past-due assessments and goals without recent progress will appear here.
            </EmptyState>
          ) : (
            <ul className="max-h-[310px] divide-y divide-line overflow-y-auto scroll-thin">
              {derived.review.map((r, i) => (
                <li key={'r' + i}>
                  <a href={r.kind === 'skill-review' ? `#/skills?student=${r.studentId}` : r.kind === 'plan-review' ? `#/plans?student=${r.studentId}` : `#/students/${r.studentId}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2">
                    <AlertCircle size={16} className="shrink-0 text-amber" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium text-heading">{name(r.studentId)}</span>
                      <span className="block truncate text-[13px] text-muted">{r.reason}</span>
                    </span>
                    {r.date && <span className="text-[12.5px] whitespace-nowrap text-muted">{fmt(r.date)}</span>}
                  </a>
                </li>
              ))}
              {derived.staleGoals.map((g) => (
                <li key={g.goal.id}>
                  <a href={`#/plans/${g.plan.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2">
                    <Flag size={16} className="shrink-0 text-blue" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium text-heading">{name(g.plan.studentId)}</span>
                      <span className="block truncate text-[13px] text-muted">Goal needs an update: {g.goal.description}</span>
                    </span>
                    <span className="text-[12.5px] whitespace-nowrap text-muted">{g.lastUpdate ? `Last ${fmt(g.lastUpdate)}` : 'No progress yet'}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card title="Student reading progress" description="Words correct per minute: first and most recent fluency assessment for each active student">
          {fluencyRows.length ? (
            <SimpleBarChart
              data={fluencyRows}
              xKey="name"
              series={[
                { key: 'baseline', label: 'First recorded', color: '#A9BFD6' },
                { key: 'recent', label: 'Most recent', color: CHART_COLORS[0] },
              ]}
              height={250}
            />
          ) : (
            <ChartEmpty height={250}>Record fluency assessments to compare first and most recent results.</ChartEmpty>
          )}
        </Card>
        <Card
          title="Intervention activity"
          description={activityRange === 'week' ? 'Sessions logged per week (last 10 weeks)' : 'Sessions logged per month (last 6 months)'}
          actions={<Segmented size="sm" label="Activity period" value={activityRange} onChange={setActivityRange} options={[{ value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' }]} />}
        >
          {activitySeries.some((p) => p.sessions) ? (
            <SimpleBarChart
              data={activitySeries as unknown as Record<string, unknown>[]}
              xKey="period"
              xFormatter={(v) => (activityRange === 'week' ? shortDate(v) : monthLabel(v).slice(0, 3))}
              series={[{ key: 'sessions', label: 'Sessions', color: CHART_COLORS[1] }]}
              height={250}
            />
          ) : (
            <ChartEmpty height={250}>Session activity will appear here once you log sessions.</ChartEmpty>
          )}
        </Card>
        <Card title="Assessment trends" description="Assessments recorded per month, by category">
          {usedCats.length ? (
            <SimpleBarChart
              data={assessByMonth}
              xKey="period"
              xFormatter={(v) => monthLabel(v).slice(0, 3)}
              stacked
              series={usedCats.map((c, i) => ({ key: c, label: catLabel[c], color: CHART_COLORS[i] }))}
              height={250}
            />
          ) : (
            <ChartEmpty height={250}>No assessments in the last six months.</ChartEmpty>
          )}
        </Card>
        <Card title="Skill development" description="Current phonics skill statuses for each active student (as set by you)">
          {skillRows.length ? (
            <SimpleBarChart
              data={skillRows}
              xKey="name"
              layout="vertical"
              stacked
              yWidth={90}
              series={SKILL_STATUSES.filter((s) => s !== 'not-introduced').map((st) => ({ key: st, label: SKILL_STATUS_META[st].label, color: SKILL_COLOR[st] }))}
              height={Math.max(180, skillRows.length * 34 + 60)}
            />
          ) : (
            <ChartEmpty height={250}>Update skills in the Skill Tracker to see skill development.</ChartEmpty>
          )}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card
          title="Student progress overview"
          className="lg:col-span-2"
          bodyClassName="p-0"
          actions={
            <Button size="sm" variant="ghost" onClick={() => navigate('/progress')}>
              Progress monitoring
            </Button>
          }
        >
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Student</th>
                  <th className="text-right">WCPM first / recent</th>
                  <th>Goal progress</th>
                  <th className="text-right">Skills mastered</th>
                  <th className="hidden sm:table-cell">Last session</th>
                </tr>
              </thead>
              <tbody>
                {overview.map((o) => (
                  <tr key={o.s.id} className="row-link cursor-pointer" onClick={() => navigate(withQuery('/progress', { student: o.s.id }))}>
                    <td>
                      <a href={withQuery('#/progress', { student: o.s.id })} className="flex items-center gap-2.5 font-medium text-heading hover:underline" onClick={(e) => e.stopPropagation()}>
                        <Avatar text={initials(o.s)} sample={o.s.isSample} />
                        <span>
                          {fullName(o.s)}
                          <span className="block text-[12px] font-normal text-muted">{gradeLabel(o.s.grade)}</span>
                        </span>
                        {o.s.isSample && <SampleBadge />}
                      </a>
                    </td>
                    <td className="text-right whitespace-nowrap tabular-nums">
                      {o.wcpmFirst === null ? <span className="text-muted">—</span> : o.wcpmLast === null ? `${o.wcpmFirst}` : `${o.wcpmFirst} / ${o.wcpmLast}`}
                    </td>
                    <td className="min-w-[140px]">
                      {o.goalPct === null ? (
                        <span className="text-[13px] text-muted">{o.goalCount ? 'No values yet' : 'No active goals'}</span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                            <div className="h-full rounded-full bg-sage" style={{ width: `${o.goalPct}%` }} />
                          </div>
                          <span className="w-9 text-right text-[12px] text-soft tabular-nums">{o.goalPct}%</span>
                        </div>
                      )}
                    </td>
                    <td className="text-right tabular-nums">{o.tracked ? `${o.mastered} / ${o.tracked}` : <span className="text-muted">—</span>}</td>
                    <td className="hidden whitespace-nowrap text-soft sm:table-cell">{o.lastSession ? fmt(o.lastSession) : <span className="text-muted">None</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line px-5 py-2.5 text-[12px] text-muted">Goal progress is the average share of the distance from baseline to target across active goals, using recorded values only.</p>
        </Card>

        <div className="space-y-5">
          <Card title="Upcoming" description="Assessments, plan reviews and goal dates in the next 30 days" bodyClassName="p-0">
            {derived.upcoming.length ? (
              <ul className="divide-y divide-line">
                {derived.upcoming.slice(0, 8).map((u, i) => (
                  <li key={i} className="flex items-start gap-3 px-5 py-2.5">
                    <CalendarClock size={15} className="mt-0.5 shrink-0 text-blue" aria-hidden />
                    <span className="min-w-0 flex-1 text-[13px]">
                      <a href={`#/students/${u.studentId}`} className="font-medium text-heading hover:underline">
                        {name(u.studentId)}
                      </a>
                      <span className="block truncate text-muted">{u.label}</span>
                    </span>
                    <span className="text-[12.5px] whitespace-nowrap text-soft">{fmt(u.date)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-4 text-[13px] text-muted">Nothing scheduled. Set "Next assessment due" on a student, or a review date on a plan.</p>
            )}
          </Card>
          <Card title="Recent activity" bodyClassName="p-0">
            <ul className="divide-y divide-line">
              {derived.activity.map((a, i) => (
                <li key={i}>
                  <a href={a.link} className="flex items-start gap-3 px-5 py-2.5 hover:bg-surface-2">
                    <History size={15} className={cx('mt-0.5 shrink-0 text-muted')} aria-hidden />
                    <span className="min-w-0 flex-1 text-[13px] text-ink">{a.text}</span>
                    <span className="text-[12px] whitespace-nowrap text-muted">{relativeTime(a.at)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
