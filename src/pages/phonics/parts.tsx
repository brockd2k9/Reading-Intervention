import { useMemo, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge, cx } from '../../components/ui';
import { useSettings } from '../../app/context';
import { db } from '../../lib/db';
import { BUILT_IN_CONFIGS, BUILT_IN_FORMS } from '../../lib/phonics/forms';
import { BAND_META } from '../../lib/phonics/labels';
import { bandFor, levelsFor, type Band, type Levels } from '../../lib/phonics/scoring';
import type { PhonicsConfig, PhonicsForm, PhonicsItem, PhonicsTask, SkillSetResult } from '../../lib/phonics/types';
import { summaries } from '../../lib/phonics/history';

export const PHONICS_SECTIONS = [
  { key: 'new', label: 'New Assessment', href: '#/phonics' },
  { key: 'history', label: 'Assessment History', href: '#/phonics/history' },
  { key: 'progress', label: 'Student Phonics Progress', href: '#/phonics/progress' },
  { key: 'results', label: 'Assessment Results', href: '#/phonics/results' },
  { key: 'items', label: 'Item Library', href: '#/phonics/items' },
  { key: 'custom', label: 'Custom Assessments', href: '#/phonics/custom' },
  { key: 'print', label: 'Printable Forms', href: '#/phonics/print' },
] as const;
export type PhonicsSectionKey = (typeof PHONICS_SECTIONS)[number]['key'];

export function PhonicsSubnav({ active }: { active: PhonicsSectionKey | null }) {
  return (
    <nav aria-label="Quick Phonics Assessment" className="-mt-2 mb-5 flex flex-wrap gap-1 border-b border-line no-print">
      {PHONICS_SECTIONS.map((s) => (
        <a
          key={s.key}
          href={s.href}
          aria-current={active === s.key ? 'page' : undefined}
          className={cx('-mb-px border-b-2 px-3 py-2 text-[13.5px] font-medium', active === s.key ? 'border-primary text-primary-ink' : 'border-transparent text-muted hover:text-ink')}
        >
          {s.label}
        </a>
      ))}
    </nav>
  );
}

export const CRUMB = { label: 'Quick Phonics Assessment', href: '#/phonics' };

/** Teacher-set levels from settings. */
export function useLevels(): { levelsFor: (setId: number) => Levels; anySet: boolean } {
  const { settings } = useSettings();
  return useMemo(() => {
    const p = settings.phonics;
    const fn = (id: number) => levelsFor({ strong: p.strong, developing: p.developing, perSet: p.perSet as Record<string, Partial<Levels>> }, id);
    const anySet = p.strong !== null || p.developing !== null || Object.values(p.perSet ?? {}).some((o) => o?.strong != null || o?.developing != null);
    return { levelsFor: fn, anySet };
  }, [settings.phonics]);
}

export const BAND_TONE_CLASS: Record<Band, string> = {
  strong: 'bg-[#4F7A5A]',
  developing: 'bg-[#B7893A]',
  needs: 'bg-[#B5584A]',
  'not-assessed': 'bg-[#C9CED3]',
  unclassified: 'bg-[#3F6386]',
};

export function BandBadge({ band }: { band: Band }) {
  const m = BAND_META[band];
  const tone = m.tone === 'green' ? 'sage' : m.tone === 'red' ? 'red' : m.tone === 'gray' ? 'neutral' : m.tone;
  return (
    <Badge tone={tone as 'sage'} title={m.label}>
      {m.short}
    </Badge>
  );
}

/** Horizontal bar for a percentage, coloured by the teacher's level (text always says the band too). */
export function PercentBar({ percent, band, label }: { percent: number | null; band: Band; label: string }) {
  return (
    <div className="flex items-center gap-2" aria-label={label}>
      <div className="h-2.5 w-full min-w-[80px] overflow-hidden rounded-full bg-surface-3">
        {percent !== null && <div className={cx('h-full rounded-full', BAND_TONE_CLASS[band])} style={{ width: `${Math.max(2, Math.min(100, percent))}%` }} />}
      </div>
      <span className="w-12 shrink-0 text-right text-[12.5px] tabular-nums text-soft">{percent === null ? '—' : `${percent}%`}</span>
    </div>
  );
}

export function taskScoreText(r: SkillSetResult): string {
  return r.tasks.map((t) => `${t.label} ${t.score}/${t.max}`).join(' · ');
}

export function useForms(): PhonicsForm[] {
  const custom = useLiveQuery(() => db.phonicsForms.toArray(), []) ?? [];
  return useMemo(() => [...BUILT_IN_FORMS, ...custom.sort((a, b) => a.name.localeCompare(b.name))], [custom]);
}
export function useConfigs(): PhonicsConfig[] {
  const custom = useLiveQuery(() => db.phonicsConfigs.toArray(), []) ?? [];
  return useMemo(() => [...BUILT_IN_CONFIGS, ...custom.sort((a, b) => a.name.localeCompare(b.name))], [custom]);
}

/** Quick Phonics results for a student (oldest first) and their summaries. */
export function useStudentResults(studentId: string | undefined) {
  const list = useLiveQuery(async () => (studentId ? (await db.assessments.where('studentId').equals(studentId).toArray()).filter((a) => a.quickPhonics) : []), [studentId]);
  return useMemo(() => {
    const sorted = (list ?? []).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
    return { loading: list === undefined, list: sorted, sums: summaries(sorted) };
  }, [list]);
}

export { bandFor };

/** The material for one item as the student sees it. Never shows answers or scores. */
export function StudentItem({ task, item, index, size }: { task: PhonicsTask; item: PhonicsItem; index: number; size: number }) {
  if (task.kind === 'spelling') {
    return (
      <div className="flex flex-col items-center gap-3" style={{ fontSize: size * 0.5 }}>
        <span className="font-semibold">Word {index + 1}</span>
        <span className="block h-1 w-[6em] rounded bg-current opacity-30" />
      </div>
    );
  }
  return (
    <span className="qpa-item font-semibold tracking-wide" style={{ fontSize: size }}>
      {item.display}
    </span>
  );
}

/** A whole task as the student sees it: a grid of letters or a list of words. */
export function StudentList({ task, size, highlight }: { task: PhonicsTask; size: number; highlight?: number }) {
  const letters = task.kind === 'letter' || task.kind === 'sound';
  const fs = letters ? size * 0.6 : size * 0.45;
  return (
    <ol className={cx('grid w-full max-w-6xl gap-x-10 gap-y-4', letters ? 'grid-cols-[repeat(auto-fill,minmax(1.8em,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(7em,1fr))]')} style={{ fontSize: fs }}>
      {task.items.map((it, i) => (
        <li key={it.id} className={cx('qpa-item rounded px-2 py-1 text-center font-semibold', highlight === i && 'bg-[#F0EBDD] ring-2 ring-[#D8CDAF]')}>
          {task.kind === 'spelling' ? `${i + 1}. ________` : it.display}
        </li>
      ))}
    </ol>
  );
}

export function Muted({ children }: { children: ReactNode }) {
  return <span className="text-[12.5px] text-muted">{children}</span>;
}
