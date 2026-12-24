import { APP_VERSION } from '../../lib/backup';
import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CalendarCheck2,
  ChartNoAxesCombined,
  ClipboardList,
  FileText,
  FlaskConical,
  HardDriveDownload,
  ListChecks,
  ShieldCheck,
  Target,
  Users,
  WifiOff,
} from 'lucide-react';
import { useSettings, useUi } from '../../app/context';
import { navigate } from '../../app/router';
import { Button, Field, Input, Select, cx, useFieldId } from '../../components/ui';
import { gradeLabel } from '../../components/domain';
import { loadSampleData, isSampleLoaded } from '../../lib/sample';
import { currentAcademicYear } from '../../lib/defaults';

const FEATURES = [
  { icon: Users, title: 'Students', text: 'Profiles with reading concerns, target skills and a complete history.' },
  { icon: ClipboardList, title: 'Assessments', text: 'Phonics, fluency, comprehension, general reading and your own custom assessments.' },
  { icon: ListChecks, title: 'Skill Tracker', text: 'Track phonics skills from Not introduced to Mastered, with dated history.' },
  { icon: Target, title: 'Intervention plans', text: 'Goals, strategies, monitoring methods and goal progress.' },
  { icon: CalendarCheck2, title: 'Sessions and groups', text: 'Log a session in under a minute; manage groups and weekly schedules.' },
  { icon: ChartNoAxesCombined, title: 'Progress and reports', text: 'Baseline vs. recent results, graphs and printable reports.' },
];

export function Onboarding() {
  const { settings, update } = useSettings();
  const { toast } = useUi();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(settings.teacherName);
  const [org, setOrg] = useState(settings.organization);
  const [year, setYear] = useState(settings.academicYear || currentAcademicYear());
  const [grade, setGrade] = useState(settings.defaultGrade);
  const [busy, setBusy] = useState(false);
  const ids = { name: useFieldId('n'), org: useFieldId('o'), year: useFieldId('y'), grade: useFieldId('g') };

  const saveDetails = () => update({ teacherName: name.trim(), organization: org.trim(), academicYear: year.trim(), defaultGrade: grade });

  const finish = async (withSample: boolean) => {
    setBusy(true);
    await saveDetails();
    if (withSample && !(await isSampleLoaded())) {
      const n = await loadSampleData();
      toast(`Sample data loaded (${n} fictional records). Remove it anytime in Settings.`);
    }
    await update({ onboardingComplete: true });
    navigate('/dashboard', { replace: true });
  };

  const skip = async () => {
    await update({ onboardingComplete: true });
    navigate('/dashboard', { replace: true });
  };

  const steps = ['Welcome', 'Your details', 'Privacy and backups', 'Get started'];

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4 sm:p-8">
      <div className="card w-full max-w-3xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface-2 text-primary">
              <BookOpenCheck size={19} aria-hidden />
            </span>
            <div className="leading-tight">
              <p className="font-semibold text-heading">Reading Intervention Manager</p>
              <p className="text-[12px] text-muted">Version {APP_VERSION}</p>
            </div>
          </div>
          <button type="button" onClick={skip} className="text-[13px] font-medium text-muted hover:text-ink hover:underline">
            Skip introduction
          </button>
        </div>

        <ol className="flex gap-1 px-6 pt-5" aria-label="Introduction steps">
          {steps.map((s, i) => (
            <li key={s} className="flex-1" aria-current={i === step ? 'step' : undefined}>
              <div className={cx('h-1 rounded-full', i <= step ? 'bg-primary' : 'bg-surface-3')} />
              <p className={cx('mt-1.5 hidden text-[11.5px] sm:block', i === step ? 'font-medium text-heading' : 'text-muted')}>{s}</p>
            </li>
          ))}
        </ol>

        <div className="min-h-[360px] px-6 py-6">
          {step === 0 && (
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-heading">Welcome</h1>
              <p className="mt-2 max-w-2xl text-[14.5px] text-soft">
                Reading Intervention Manager keeps your reading intervention records organized in one place: students, assessments, skills, plans, sessions, groups and reports. It runs entirely on this computer.
              </p>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {FEATURES.map((f) => (
                  <div key={f.title} className="flex gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-soft text-blue-ink">
                      <f.icon size={16} aria-hidden />
                    </span>
                    <div>
                      <p className="text-[14px] font-medium text-heading">{f.title}</p>
                      <p className="text-[13px] text-muted">{f.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 1 && (
            <div>
              <h1 className="text-xl font-semibold text-heading">Your details</h1>
              <p className="mt-1 text-[13.5px] text-muted">Used in the sidebar and on reports. Everything here is optional and can be changed later in Settings.</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field label="Your name" htmlFor={ids.name}>
                  <Input id={ids.name} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ms. Rivera" />
                </Field>
                <Field label="School or organization" htmlFor={ids.org}>
                  <Input id={ids.org} value={org} onChange={(e) => setOrg(e.target.value)} />
                </Field>
                <Field label="Academic year" htmlFor={ids.year}>
                  <Input id={ids.year} value={year} onChange={(e) => setYear(e.target.value)} />
                </Field>
                <Field label="Grade you work with most" htmlFor={ids.grade}>
                  <Select id={ids.grade} value={grade} onChange={(e) => setGrade(e.target.value)}>
                    {settings.grades.map((g) => (
                      <option key={g} value={g}>
                        {gradeLabel(g)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h1 className="text-xl font-semibold text-heading">Privacy and backups</h1>
              <div className="mt-5 space-y-4">
                {[
                  { icon: WifiOff, title: 'Works offline, stores data locally', text: 'Records are saved automatically in this browser on this computer. Nothing is sent over the internet, and there is no account.' },
                  { icon: HardDriveDownload, title: 'Download backups regularly', text: 'Records can be erased if browser data is cleared. Use Settings > Data & backups to download a backup file at least weekly. The app reminds you.' },
                  { icon: ShieldCheck, title: 'Follow your school\'s policies', text: 'Check your school or district\'s rules for student data and software before entering student information. Enter only what you need; a first name and grade are enough.' },
                  { icon: FileText, title: 'Use the same browser', text: 'Open the application in the same browser (Google Chrome or Microsoft Edge) each time to see your records. Records do not move between browsers or computers except through backup files.' },
                ].map((it) => (
                  <div key={it.title} className="flex gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-sage-soft text-sage-ink">
                      <it.icon size={16} aria-hidden />
                    </span>
                    <div>
                      <p className="text-[14px] font-medium text-heading">{it.title}</p>
                      <p className="text-[13.5px] text-soft">{it.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h1 className="text-xl font-semibold text-heading">How would you like to start?</h1>
              <p className="mt-1 text-[13.5px] text-muted">You can load or remove sample data later in Settings.</p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <button type="button" disabled={busy} onClick={() => finish(false)} className="card flex flex-col items-start p-5 text-left transition-colors hover:border-primary hover:bg-surface-2 disabled:opacity-60">
                  <Users size={20} className="text-blue-ink" aria-hidden />
                  <p className="mt-3 font-semibold text-heading">Start with my own students</p>
                  <p className="mt-1 text-[13px] text-muted">Begin with an empty workspace and add your first student.</p>
                </button>
                <button type="button" disabled={busy} onClick={() => finish(true)} className="card flex flex-col items-start p-5 text-left transition-colors hover:border-primary hover:bg-surface-2 disabled:opacity-60">
                  <FlaskConical size={20} className="text-amber-ink" aria-hidden />
                  <p className="mt-3 font-semibold text-heading">Explore with sample data</p>
                  <p className="mt-1 text-[13px] text-muted">Load five fictional students with assessments, plans and sessions. Sample records are clearly labeled and easy to remove.</p>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-line bg-surface-2 px-6 py-3">
          <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
            Back
          </Button>
          {step < 3 && (
            <Button
              variant="primary"
              iconRight={ArrowRight}
              onClick={async () => {
                if (step === 1) await saveDetails();
                setStep((s) => s + 1);
              }}
            >
              Continue
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
