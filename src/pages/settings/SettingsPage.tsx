import { useEffect, useState } from 'react';
import { Moon, Plus, RotateCcw, ShieldCheck, Sun, Monitor, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { useSettings, useUi } from '../../app/context';
import { navigate, withQuery } from '../../app/router';
import { Button, Card, Checkbox, Field, IconButton, Input, Notice, PageHeader, Segmented, Select, Tabs, Textarea, useFieldId } from '../../components/ui';
import { TagInput, gradeLabel } from '../../components/domain';
import { DataManagement } from './DataManagement';
import { TemplateManager, BenchmarkManager } from '../assessments/TemplateManager';
import { RATING_SCALES, DEFAULT_GRADES, DEFAULT_CONCERNS, currentAcademicYear } from '../../lib/defaults';
import type { AppSettings, DateFormat, RatingScale, ThemePref } from '../../lib/types';
import { formatDate, todayISO } from '../../lib/dates';
import { PrivacyNotice } from './PrivacyNotice';
import { ImporterSettingsPanel } from './ImporterSettings';
import { FluencySettingsPanel } from './FluencySettings';
import { PhonicsSettingsPanel } from './PhonicsSettings';

type Tab = 'general' | 'assessments' | 'fluency' | 'phonics' | 'importer' | 'reports' | 'data' | 'privacy';
const TABS: { value: Tab; label: string }[] = [
  { value: 'general', label: 'General' },
  { value: 'assessments', label: 'Assessments & scoring' },
  { value: 'fluency', label: 'Fluency' },
  { value: 'phonics', label: 'Quick Phonics' },
  { value: 'importer', label: 'Assessment Importer' },
  { value: 'reports', label: 'Reports' },
  { value: 'data', label: 'Data & backups' },
  { value: 'privacy', label: 'Privacy' },
];

export function SettingsPage({ tab: tabParam }: { tab?: string }) {
  const tab = (TABS.some((t) => t.value === tabParam) ? tabParam : 'general') as Tab;
  return (
    <>
      <PageHeader title="Settings" description="Workspace details, scoring labels, report preferences, data management and privacy." />
      <div className="mb-5">
        <Tabs label="Settings sections" value={tab} onChange={(t) => navigate(withQuery('/settings', { tab: t === 'general' ? undefined : t }), { replace: true })} tabs={TABS} />
      </div>
      {tab === 'general' && <GeneralSettings />}
      {tab === 'assessments' && (
        <div className="space-y-5">
          <ScaleSettings />
          <TemplateManager />
          <BenchmarkManager />
          <ListSettings />
        </div>
      )}
      {tab === 'fluency' && <FluencySettingsPanel />}
      {tab === 'phonics' && <PhonicsSettingsPanel />}
      {tab === 'importer' && <ImporterSettingsPanel />}
      {tab === 'reports' && <ReportSettings />}
      {tab === 'data' && <DataManagement />}
      {tab === 'privacy' && <PrivacyNotice />}
    </>
  );
}

/** Text input that saves on blur (avoids a write per keystroke). */
function SettingText({ label, k, hint, placeholder }: { label: string; k: 'teacherName' | 'organization' | 'academicYear'; hint?: string; placeholder?: string }) {
  const { settings, update } = useSettings();
  const { toast } = useUi();
  const id = useFieldId(k);
  const [v, setV] = useState(settings[k]);
  useEffect(() => setV(settings[k]), [settings, k]);
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <Input
        id={id}
        value={v}
        placeholder={placeholder}
        onChange={(e) => setV(e.target.value)}
        onBlur={async () => {
          if (v.trim() !== settings[k]) {
            await update({ [k]: v.trim() } as Partial<AppSettings>);
            toast('Setting saved');
          }
        }}
      />
    </Field>
  );
}

function GeneralSettings() {
  const { settings, update } = useSettings();
  const ids = { grade: useFieldId('g'), date: useFieldId('d') };
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Workspace" description="Shown in the sidebar and, if you choose, on reports.">
        <div className="space-y-4">
          <SettingText label="Teacher name" k="teacherName" placeholder="e.g. Ms. Rivera" />
          <SettingText label="School or organization" k="organization" hint="Optional" />
          <SettingText label="Academic year" k="academicYear" placeholder={currentAcademicYear()} />
          <Field label="Default grade for new students" htmlFor={ids.grade}>
            <Select id={ids.grade} value={settings.defaultGrade} onChange={(e) => update({ defaultGrade: e.target.value })}>
              {settings.grades.map((g) => (
                <option key={g} value={g}>
                  {gradeLabel(g)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>
      <div className="space-y-5">
        <Card title="Appearance">
          <p className="label">Theme</p>
          <Segmented<ThemePref>
            label="Theme"
            value={settings.theme}
            onChange={(theme) => update({ theme })}
            options={[
              { value: 'light', label: <span className="inline-flex items-center gap-1.5"><Sun size={14} aria-hidden /> Light</span> },
              { value: 'dark', label: <span className="inline-flex items-center gap-1.5"><Moon size={14} aria-hidden /> Dark</span> },
              { value: 'system', label: <span className="inline-flex items-center gap-1.5"><Monitor size={14} aria-hidden /> Match computer</span> },
            ]}
          />
          <p className="mt-2 text-[12.5px] text-muted">Printed reports always use a light layout.</p>
          <Field label="Date format" htmlFor={ids.date} className="mt-4">
            <Select id={ids.date} value={settings.dateFormat} onChange={(e) => update({ dateFormat: e.target.value as DateFormat })}>
              {(['MMM D, YYYY', 'MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD'] as DateFormat[]).map((f) => (
                <option key={f} value={f}>
                  {formatDate(todayISO(), f)} ({f})
                </option>
              ))}
            </Select>
          </Field>
        </Card>
        <Card title="Reminders">
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberSetting label="Flag goals without progress after (days)" k="goalUpdateDays" min={3} max={120} />
            <NumberSetting label="Remind me to back up every (days)" k="backupReminderDays" min={1} max={60} />
          </div>
        </Card>
        <Card title="Introduction">
          <p className="text-[13px] text-soft">See the welcome tour again, including the option to load sample data.</p>
          <Button className="mt-3" icon={RotateCcw} onClick={() => update({ onboardingComplete: false })}>
            Show welcome tour
          </Button>
        </Card>
      </div>
    </div>
  );
}

function NumberSetting({ label, k, min, max }: { label: string; k: 'goalUpdateDays' | 'backupReminderDays'; min: number; max: number }) {
  const { settings, update } = useSettings();
  const id = useFieldId(k);
  const [v, setV] = useState(String(settings[k]));
  useEffect(() => setV(String(settings[k])), [settings, k]);
  const n = Number(v);
  const valid = Number.isInteger(n) && n >= min && n <= max;
  return (
    <Field label={label} htmlFor={id} error={valid ? null : `Enter a whole number from ${min} to ${max}.`}>
      <Input
        id={id}
        type="number"
        min={min}
        max={max}
        value={v}
        aria-invalid={!valid || undefined}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => valid && n !== settings[k] && update({ [k]: n } as Partial<AppSettings>)}
      />
    </Field>
  );
}

function ScaleSettings() {
  const { settings, update } = useSettings();
  const { toast } = useUi();
  const [drafts, setDrafts] = useState<RatingScale[]>(settings.ratingScales);
  useEffect(() => setDrafts(settings.ratingScales), [settings.ratingScales]);
  const dirty = JSON.stringify(drafts) !== JSON.stringify(settings.ratingScales);
  const invalid = drafts.some((s) => s.labels.length < 2 || s.labels.some((l) => !l.trim()));

  const setLabel = (si: number, li: number, v: string) =>
    setDrafts((d) => d.map((s, i) => (i === si ? { ...s, labels: s.labels.map((l, j) => (j === li ? v : l)) } : s)));

  return (
    <Card
      title="Rating scale labels"
      description="Customize the wording used for ratings. Labels are ordered from lowest to highest. Changing labels updates how existing ratings are displayed; the stored level is kept."
      actions={
        <>
          <Button size="sm" variant="ghost" onClick={() => setDrafts(RATING_SCALES.map((s) => ({ ...s, labels: [...s.labels] })))}>
            Restore defaults
          </Button>
          <Button
            size="sm"
            variant="primary"
            disabled={!dirty || invalid}
            onClick={async () => {
              await update({ ratingScales: drafts.map((s) => ({ ...s, labels: s.labels.map((l) => l.trim()) })) });
              toast('Rating labels saved');
            }}
          >
            Save labels
          </Button>
        </>
      }
    >
      <div className="grid gap-5 md:grid-cols-2">
        {drafts.map((s, si) => (
          <fieldset key={s.id} className="rounded-md border border-line p-4">
            <legend className="px-1 text-[13px] font-semibold text-heading">{s.name}</legend>
            <ol className="space-y-2">
              {s.labels.map((l, li) => (
                <li key={li} className="flex items-center gap-2">
                  <span className="w-5 text-right text-[12px] text-muted tabular-nums">{li + 1}</span>
                  <Input aria-label={`${s.name} level ${li + 1}`} value={l} onChange={(e) => setLabel(si, li, e.target.value)} aria-invalid={!l.trim() || undefined} />
                  <IconButton
                    icon={Trash2}
                    label={`Remove level ${li + 1}`}
                    disabled={s.labels.length <= 2}
                    onClick={() => setDrafts((d) => d.map((x, i) => (i === si ? { ...x, labels: x.labels.filter((_, j) => j !== li) } : x)))}
                  />
                </li>
              ))}
            </ol>
            <Button
              size="sm"
              variant="ghost"
              icon={Plus}
              className="mt-2"
              disabled={s.labels.length >= 7}
              onClick={() => setDrafts((d) => d.map((x, i) => (i === si ? { ...x, labels: [...x.labels, ''] } : x)))}
            >
              Add level
            </Button>
          </fieldset>
        ))}
      </div>
      {invalid && <p className="mt-3 text-[13px] text-danger">Every scale needs at least two levels, and no level can be blank.</p>}
      <p className="mt-3 text-[12.5px] text-muted">Removing a level from a scale that has already been used can leave older ratings without a label. Rename levels instead where possible.</p>
    </Card>
  );
}

function ListSettings() {
  const { settings, update } = useSettings();
  const { toast } = useUi();
  const ids = { grades: useFieldId('gr'), concerns: useFieldId('co') };
  const move = (i: number, dir: -1 | 1) => {
    const g = [...settings.grades];
    const j = i + dir;
    if (j < 0 || j >= g.length) return;
    [g[i], g[j]] = [g[j], g[i]];
    update({ grades: g });
  };
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Grade levels" description="The grade choices offered when adding students.">
        <ul className="mb-3 divide-y divide-line rounded-md border border-line">
          {settings.grades.map((g, i) => (
            <li key={g} className="flex items-center gap-2 px-3 py-1.5 text-[13.5px]">
              <span className="flex-1">{gradeLabel(g)}</span>
              <IconButton icon={ArrowUp} label={`Move ${g} up`} disabled={i === 0} onClick={() => move(i, -1)} />
              <IconButton icon={ArrowDown} label={`Move ${g} down`} disabled={i === settings.grades.length - 1} onClick={() => move(i, 1)} />
              <IconButton icon={Trash2} label={`Remove ${g}`} disabled={settings.grades.length <= 1} onClick={() => update({ grades: settings.grades.filter((x) => x !== g) })} />
            </li>
          ))}
        </ul>
        <AddGrade onAdd={(g) => update({ grades: [...settings.grades, g] })} existing={settings.grades} id={ids.grades} />
        <Button size="sm" variant="ghost" className="mt-2" onClick={() => update({ grades: DEFAULT_GRADES }).then(() => toast('Grade list restored'))}>
          Restore default grades
        </Button>
      </Card>
      <Card title="Reading concern options" description="Suggestions offered for a student's primary reading concerns.">
        <Field label="Concern options" htmlFor={ids.concerns}>
          <TagInput id={ids.concerns} value={settings.concernOptions} onChange={(v) => update({ concernOptions: v })} />
        </Field>
        <Button size="sm" variant="ghost" className="mt-2" onClick={() => update({ concernOptions: DEFAULT_CONCERNS }).then(() => toast('Concern options restored'))}>
          Restore defaults
        </Button>
      </Card>
    </div>
  );
}

function AddGrade({ onAdd, existing, id }: { onAdd: (g: string) => void; existing: string[]; id: string }) {
  const [v, setV] = useState('');
  const t = v.trim();
  const dup = existing.some((g) => g.toLowerCase() === t.toLowerCase());
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!t || dup) return;
        onAdd(t);
        setV('');
      }}
    >
      <Input id={id} aria-label="New grade level" placeholder="Add a grade level, e.g. Year 2" value={v} onChange={(e) => setV(e.target.value)} />
      <Button type="submit" icon={Plus} disabled={!t || dup}>
        Add
      </Button>
    </form>
  );
}

function ReportSettings() {
  const { settings, update } = useSettings();
  const r = settings.report;
  const set = (patch: Partial<AppSettings['report']>) => update({ report: { ...r, ...patch } });
  const id = useFieldId('foot');
  const [foot, setFoot] = useState(r.footerNote);
  useEffect(() => setFoot(r.footerNote), [r.footerNote]);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Report contents" description="Default options for printed reports. You can still change options for each report.">
        <div className="space-y-3">
          <Checkbox checked={r.includeTeacher} onChange={(v) => set({ includeTeacher: v })} label="Show teacher name" description={settings.teacherName || 'Set your name under General.'} />
          <Checkbox checked={r.includeOrganization} onChange={(v) => set({ includeOrganization: v })} label="Show school or organization" description={settings.organization || 'Set an organization under General.'} />
          <Checkbox checked={r.includeCharts} onChange={(v) => set({ includeCharts: v })} label="Include progress graphs" />
          <Checkbox checked={r.includeNotes} onChange={(v) => set({ includeNotes: v })} label="Include teacher notes and observations" />
        </div>
      </Card>
      <Card title="Footer note" description="Optional text printed at the end of every report, such as a confidentiality statement.">
        <Field label="Footer note" htmlFor={id}>
          <Textarea id={id} value={foot} rows={4} onChange={(e) => setFoot(e.target.value)} onBlur={() => foot !== r.footerNote && set({ footerNote: foot })} placeholder="e.g. Confidential: for educational planning purposes." />
        </Field>
      </Card>
      <div className="lg:col-span-2">
        <Notice tone="blue" icon={ShieldCheck}>
          Reports are printed with your browser. To save a PDF, choose "Save as PDF" as the printer in the print dialog. Reports use US Letter paper with page numbers.
        </Notice>
      </div>
    </div>
  );
}
