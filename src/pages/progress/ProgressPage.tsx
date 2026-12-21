import { useEffect, useMemo, useState } from 'react';
import { ChartNoAxesCombined, FileText, Users } from 'lucide-react';
import { useStudents, useSkillCatalog } from '../../app/data';
import { navigate, withQuery } from '../../app/router';
import { Button, Card, EmptyState, Field, Input, PageHeader, Select, Spinner, useFieldId } from '../../components/ui';
import { NatureTag, StudentSelect, gradeLabel, InterventionBadge } from '../../components/domain';
import { FluencySection, GoalsSection, RatingSection, ScoreSection, SkillsSection, useStudentData } from './sections';
import { addDays, todayISO } from '../../lib/dates';
import { fullName } from '../../lib/insights';
import { useSettings } from '../../app/context';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

type Preset = 'all' | '30' | '90' | '180' | 'custom';

export function ProgressPage({ query }: { query: URLSearchParams }) {
  const students = useStudents();
  const studentId = query.get('student') ?? '';
  const from = query.get('from') ?? '';
  const to = query.get('to') ?? '';

  useEffect(() => {
    if (!studentId && students && students.length) navigate(withQuery('/progress', { student: students[0].id }), { replace: true });
  }, [studentId, students]);

  const setQ = (patch: Record<string, string | undefined>) =>
    navigate(withQuery('/progress', { student: studentId, from, to, ...patch }), { replace: true });

  if (!students) return <Spinner />;
  return (
    <>
      <PageHeader
        title="Progress monitoring"
        crumbs={[{ label: 'Students', href: '#/students' }, { label: 'Progress monitoring' }]}
        description="Baseline, most recent and historical results for one student, drawn only from the records you have entered."
        actions={
          studentId && (
            <Button icon={FileText} onClick={() => navigate(withQuery('/reports', { type: 'student', student: studentId, from, to }))}>
              Create report
            </Button>
          )
        }
      />
      {students.length === 0 ? (
        <div className="card">
          <EmptyState icon={Users} title="No students yet" action={<Button variant="primary" onClick={() => navigate('/students?new=1')}>Add a student</Button>}>
            Progress monitoring appears once you add students and record assessments.
          </EmptyState>
        </div>
      ) : (
        <ProgressBody studentId={studentId} from={from} to={to} setQ={setQ} />
      )}
    </>
  );
}

function ProgressBody({ studentId, from, to, setQ }: { studentId: string; from: string; to: string; setQ: (p: Record<string, string | undefined>) => void }) {
  const all = useStudents(true);
  const data = useStudentData(studentId || undefined);
  const { categories, skills } = useSkillCatalog();
  const { fmt } = useSettings();
  const ids = { student: useFieldId('ps'), preset: useFieldId('pp'), from: useFieldId('pf'), to: useFieldId('pt') };
  const [preset, setPreset] = useState<Preset>(from || to ? 'custom' : 'all');

  const applyPreset = (p: Preset) => {
    setPreset(p);
    if (p === 'all') setQ({ from: undefined, to: undefined });
    else if (p !== 'custom') setQ({ from: addDays(todayISO(), -Number(p)), to: undefined });
  };

  const hasCustom = useMemo(() => data?.assessments.some((a) => a.category === 'custom'), [data]);

  return (
    <div className="space-y-5">
      <div className="card flex flex-wrap items-end gap-4 px-5 py-4">
        <Field label="Student" htmlFor={ids.student} className="w-full sm:w-72">
          <StudentSelect id={ids.student} students={(all ?? []).filter((s) => s.status === 'active' || s.id === studentId)} value={studentId} onChange={(id) => setQ({ student: id })} includeBlank={false} />
        </Field>
        <Field label="Date range" htmlFor={ids.preset} className="w-44">
          <Select id={ids.preset} value={preset} onChange={(e) => applyPreset(e.target.value as Preset)}>
            <option value="all">All dates</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="180">Last 6 months</option>
            <option value="custom">Custom range</option>
          </Select>
        </Field>
        {preset === 'custom' && (
          <>
            <Field label="From" htmlFor={ids.from} className="w-40">
              <Input id={ids.from} type="date" value={from} onChange={(e) => setQ({ from: e.target.value || undefined })} />
            </Field>
            <Field label="To" htmlFor={ids.to} className="w-40">
              <Input id={ids.to} type="date" value={to} min={from || undefined} onChange={(e) => setQ({ to: e.target.value || undefined })} />
            </Field>
          </>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2 text-[12px] text-muted">
          <NatureTag nature="measured" /> counted results
          <NatureTag nature="rated" /> educator ratings
          <NatureTag nature="observation" /> notes
        </div>
      </div>

      {data === undefined ? (
        <Spinner />
      ) : data === null ? (
        <div className="card">
          <EmptyState icon={ChartNoAxesCombined} title="Choose a student">
            Select a student to see their progress.
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="card flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
            <div>
              <a href={`#/students/${data.student.id}`} className="text-base font-semibold text-heading hover:underline">
                {fullName(data.student)}
              </a>
              <p className="text-[13px] text-muted">
                {gradeLabel(data.student.grade)}
                {data.student.readingLevel ? ` · Reading level ${data.student.readingLevel}` : ''}
              </p>
            </div>
            <InterventionBadge status={data.student.interventionStatus} />
            <p className="text-[13px] text-soft">
              {plural(data.assessments.length, 'assessment')} · {plural(data.sessions.filter((s) => s.attendance !== 'absent').length, 'session')} · {plural(data.plans.length, 'plan')}
            </p>
            <p className="ml-auto text-[12.5px] text-muted">
              {from || to ? `Showing ${from ? fmt(from) : 'earliest'} to ${to ? fmt(to) : 'today'}` : 'Showing all dates'}
            </p>
          </div>
          {data.assessments.length === 0 && data.plans.length === 0 && data.skillRecords.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={ChartNoAxesCombined}
                title="Not enough information yet"
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button variant="primary" onClick={() => navigate(withQuery('/assessments/new', { student: data.student.id }))}>
                      Record an assessment
                    </Button>
                    <Button onClick={() => navigate(withQuery('/skills', { student: data.student.id }))}>Update skills</Button>
                  </div>
                }
              >
                Progress appears here after you record assessments, skill statuses or goal progress for {data.student.firstName}. Nothing is estimated or filled in automatically.
              </EmptyState>
            </div>
          ) : (
            <div className="grid gap-5 xl:grid-cols-2">
              <Card className="xl:col-span-2">
                <GoalsSection data={data} />
              </Card>
              <Card className="xl:col-span-2">
                <FluencySection data={data} from={from || undefined} to={to || undefined} />
              </Card>
              <Card>
                <ScoreSection data={data} categories={['phonics']} title="Phonics results" from={from || undefined} to={to || undefined} />
              </Card>
              <Card>
                <SkillsSection data={data} categories={categories} skills={skills} from={from || undefined} to={to || undefined} />
              </Card>
              <Card className="xl:col-span-2">
                <RatingSection data={data} categories={['comprehension']} title="Comprehension ratings" from={from || undefined} to={to || undefined} />
              </Card>
              <Card>
                <ScoreSection data={data} categories={['general', 'spelling', 'comprehension', ...(hasCustom ? ['custom'] : [])]} title="Spelling, sight words and other scored results" from={from || undefined} to={to || undefined} />
              </Card>
              <Card>
                <RatingSection data={data} categories={['general', 'fluency', 'custom']} title="Other ratings" from={from || undefined} to={to || undefined} />
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
