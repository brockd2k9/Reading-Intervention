import { useEffect, useRef, type ReactNode } from 'react';
import { Loader2, X } from 'lucide-react';
import { Badge, Button, ProgressBar, cx, type Tone } from '../../components/ui';
import type { Certainty, ReviewStatus, PageBox, Outcome } from '../../lib/importer/types';
import type { Job } from './session';

export interface Highlight {
  id: string;
  box: PageBox;
  tone: 'blue' | 'amber' | 'red' | 'sage' | 'navy';
  label?: string;
}

const HL: Record<Highlight['tone'], string> = {
  blue: 'border-blue bg-blue/10',
  amber: 'border-amber bg-amber/15',
  red: 'border-danger bg-danger/10',
  sage: 'border-sage bg-sage/10',
  navy: 'border-primary bg-primary/10',
};

/** A page image with highlighted areas. Clicking an area calls onSelect. */
export function PagePreview({
  src,
  width,
  height,
  page,
  highlights,
  selected,
  onSelect,
  label,
}: {
  src: string;
  width: number;
  height: number;
  page: number;
  highlights: Highlight[];
  selected?: string | null;
  onSelect?: (id: string) => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!selected || !ref.current) return;
    const el = ref.current.querySelector<HTMLElement>(`[data-hl="${CSS.escape(selected)}"]`);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selected]);
  return (
    <div ref={ref} className="relative overflow-hidden rounded-md border border-line bg-white shadow-sm" style={{ aspectRatio: `${width} / ${height}` }}>
      <img src={src} alt={label} className="absolute inset-0 h-full w-full select-none" draggable={false} />
      {highlights
        .filter((h) => h.box.page === page)
        .map((h) => (
          <button
            key={h.id}
            type="button"
            data-hl={h.id}
            title={h.label}
            aria-label={h.label ?? 'Highlighted area'}
            onClick={() => onSelect?.(h.id)}
            className={cx('absolute rounded-[2px] border-2 transition-shadow', HL[h.tone], selected === h.id && 'ring-4 ring-primary/40')}
            style={{ left: `${h.box.x * 100}%`, top: `${h.box.y * 100}%`, width: `${Math.max(0.6, h.box.w * 100)}%`, height: `${Math.max(0.6, h.box.h * 100)}%` }}
          />
        ))}
    </div>
  );
}

export function CertaintyBadge({ certainty }: { certainty?: Certainty }) {
  if (!certainty || certainty === 'high') return null;
  return <Badge tone={certainty === 'low' ? 'red' : 'amber'}>{certainty === 'low' ? 'Check this' : 'Please confirm'}</Badge>;
}

export const STATUS_LABEL: Record<ReviewStatus, string> = {
  auto: 'Automatically graded',
  confirmed: 'Teacher-confirmed',
  manual: 'Manually graded',
  uncertain: 'Needs review',
  excluded: 'Skipped',
};
const STATUS_TONE: Record<ReviewStatus, Tone> = { auto: 'blue', confirmed: 'sage', manual: 'navy', uncertain: 'amber', excluded: 'neutral' };
export function StatusBadge({ status }: { status: ReviewStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

export const OUTCOME_LABEL: Record<Outcome, string> = { correct: 'Correct', incorrect: 'Incorrect', partial: 'Partly correct', unanswered: 'Unanswered', ungraded: 'Not scored' };

export function JobPanel({ job, onCancel, title }: { job: Job; onCancel: () => void; title: ReactNode }) {
  const p = job.progress;
  const pct = Math.round((p?.fraction ?? 0) * 100);
  return (
    <div className="rounded-md border border-line bg-surface p-5" role="status" aria-live="polite">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-semibold text-heading">
            <Loader2 size={16} className="animate-spin text-primary" aria-hidden /> {title}
          </p>
          <p className="mt-1 text-[13px] text-muted">{p?.message ?? 'Opening the document'}</p>
          {p && p.pages > 0 && <p className="mt-0.5 text-[12.5px] text-muted">Page {Math.max(1, p.page)} of {p.pages}</p>}
        </div>
        <Button size="sm" icon={X} onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <div className="mt-4">
        <ProgressBar value={pct} label={`${pct}% complete`} />
      </div>
      <p className="mt-3 text-[12.5px] text-muted">Everything is processed in this browser. Nothing is uploaded. Scanned pages take a few seconds each.</p>
    </div>
  );
}

export function formatBytes(n: number) {
  return n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

export function ConfidenceText({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted">Exact (typed)</span>;
  return (
    <span className={value >= 90 ? 'text-sage-ink' : value >= 70 ? 'text-amber-ink' : 'text-danger-ink'} title="An estimate from the recognition engine, not proof that the reading is right.">
      Estimate {value}%
    </span>
  );
}
