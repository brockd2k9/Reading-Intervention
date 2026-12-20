import { useId, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import type { InterventionStatus, PlanStatus, SkillStatus, Student } from '../lib/types';
import { INTERVENTION_STATUS_LABELS, PLAN_STATUS_LABELS, SKILL_STATUS_META } from '../lib/defaults';
import { fullName } from '../lib/insights';
import { Badge, Select, cx, type Tone } from './ui';

export const SKILL_TONE: Record<SkillStatus, Tone> = {
  'not-introduced': 'neutral',
  introduced: 'blue',
  developing: 'amber',
  practicing: 'blue',
  mastered: 'sage',
  'needs-review': 'red',
};

/** Solid colors used in charts and progress strips for skill statuses. */
export const SKILL_COLOR: Record<SkillStatus, string> = {
  'not-introduced': '#D5DBD7',
  introduced: '#A9BFD6',
  developing: '#D9B877',
  practicing: '#6C8FB3',
  mastered: '#78947E',
  'needs-review': '#C27A72',
};

export function SkillStatusBadge({ status }: { status: SkillStatus }) {
  return <Badge tone={SKILL_TONE[status]}>{SKILL_STATUS_META[status].label}</Badge>;
}

const PLAN_TONE: Record<PlanStatus, Tone> = {
  planned: 'blue',
  active: 'sage',
  'on-hold': 'amber',
  completed: 'neutral',
  discontinued: 'neutral',
};

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  return <Badge tone={PLAN_TONE[status]}>{PLAN_STATUS_LABELS[status]}</Badge>;
}

const INTERVENTION_TONE: Record<InterventionStatus, Tone> = {
  'not-started': 'neutral',
  monitoring: 'blue',
  'tier-2': 'sage',
  'tier-3': 'amber',
  paused: 'neutral',
  exited: 'neutral',
};

export function InterventionBadge({ status }: { status: InterventionStatus }) {
  return <Badge tone={INTERVENTION_TONE[status]}>{INTERVENTION_STATUS_LABELS[status]}</Badge>;
}

export function gradeLabel(g: string | undefined) {
  if (!g) return '—';
  if (/^\d+$/.test(g)) return `Grade ${g}`;
  if (g === 'K') return 'Kindergarten';
  return g;
}

export function StudentSelect({
  students,
  value,
  onChange,
  id,
  includeBlank = true,
  blankLabel = 'Select a student',
  invalid,
}: {
  students: Student[];
  value: string;
  onChange: (id: string) => void;
  id?: string;
  includeBlank?: boolean;
  blankLabel?: string;
  invalid?: boolean;
}) {
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid || undefined}>
      {includeBlank && <option value="">{blankLabel}</option>}
      {students.map((s) => (
        <option key={s.id} value={s.id}>
          {fullName(s)}
          {s.grade ? ` (${gradeLabel(s.grade)})` : ''}
          {s.isSample ? ' - Sample' : ''}
          {s.status === 'archived' ? ' - Archived' : ''}
        </option>
      ))}
    </Select>
  );
}

/** Free-text tag entry with suggestions. Enter or comma adds a tag. */
export function TagInput({
  value,
  onChange,
  suggestions = [],
  placeholder = 'Type and press Enter',
  id,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  id?: string;
}) {
  const [text, setText] = useState('');
  const listId = useId();
  const add = (raw: string) => {
    const t = raw.trim().replace(/,$/, '').trim();
    if (!t) return;
    if (!value.some((v) => v.toLowerCase() === t.toLowerCase())) onChange([...value, t]);
    setText('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(text);
    } else if (e.key === 'Backspace' && !text && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  const remaining = suggestions.filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()));
  return (
    <div>
      <div className="input flex min-h-[38px] flex-wrap items-center gap-1.5 py-1.5 focus-within:border-blue focus-within:ring-2 focus-within:ring-blue/25">
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded bg-surface-3 py-0.5 pr-1 pl-2 text-[12.5px] text-ink">
            {v}
            <button type="button" aria-label={`Remove ${v}`} className="rounded p-0.5 text-muted hover:bg-line hover:text-ink" onClick={() => onChange(value.filter((x) => x !== v))}>
              <X size={12} />
            </button>
          </span>
        ))}
        <input
          id={id}
          list={listId}
          value={text}
          onChange={(e) => {
            const v = e.target.value;
            // Selecting a datalist option inserts the full value: add it immediately.
            if (suggestions.includes(v)) add(v);
            else setText(v);
          }}
          onKeyDown={onKey}
          onBlur={() => add(text)}
          placeholder={value.length ? '' : placeholder}
          className="min-w-[8rem] flex-1 bg-transparent py-0.5 text-sm outline-none"
        />
        <datalist id={listId}>
          {remaining.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>
      {remaining.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {remaining.slice(0, 10).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              className="rounded border border-dashed border-line-strong px-1.5 py-0.5 text-[12px] text-soft hover:border-blue hover:text-blue-ink"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function NumberInput({
  value,
  onChange,
  id,
  min = 0,
  step,
  placeholder,
  invalid,
  className,
  ariaLabel,
}: {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  id?: string;
  min?: number;
  step?: number | 'any';
  placeholder?: string;
  invalid?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      min={min}
      step={step ?? 'any'}
      aria-label={ariaLabel}
      aria-invalid={invalid || undefined}
      className={cx('input tabular-nums', className)}
      placeholder={placeholder}
      value={value === null || value === undefined || Number.isNaN(value) ? '' : value}
      onChange={(e) => {
        const raw = e.target.value;
        if (raw === '') return onChange(null);
        const n = Number(raw);
        onChange(Number.isFinite(n) ? n : null);
      }}
      onWheel={(e) => (e.target as HTMLInputElement).blur()}
    />
  );
}

/** Small label explaining the nature of a value: measured vs teacher-rated vs observation. */
export function NatureTag({ nature }: { nature: 'measured' | 'rated' | 'observation' }) {
  const map = {
    measured: { label: 'Measured', cls: 'border-blue/40 text-blue-ink' },
    rated: { label: 'Teacher rating', cls: 'border-amber/50 text-amber-ink' },
    observation: { label: 'Observation', cls: 'border-line-strong text-soft' },
  }[nature];
  return <span className={cx('inline-flex rounded border px-1.5 py-px text-[10.5px] font-semibold tracking-wide uppercase', map.cls)}>{map.label}</span>;
}
