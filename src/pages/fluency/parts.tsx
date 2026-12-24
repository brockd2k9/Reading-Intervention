import { Fragment, type ReactNode } from 'react';
import { Star } from 'lucide-react';
import { Badge, cx } from '../../components/ui';
import { DIFFICULTY_LABEL, GENRE_LABEL, GRADE_LABEL, LENGTH_LABEL, PHONICS_LABEL, TOPIC_LABEL } from '../../lib/fluency/labels';
import { ERROR_LABELS, ERROR_SHORT, fmtSeconds, insertionsAfter, wordMark } from '../../lib/fluency/scoring';
import type { TokenizedPassage } from '../../lib/fluency/wordcount';
import type { ErrorType, FluencyScore, Passage, ScoringRules, WordMark } from '../../lib/fluency/types';
import { ERROR_TYPES } from '../../lib/fluency/types';

export const FLUENCY_SECTIONS = [
  { key: 'library', label: 'Passage Library', href: '#/fluency' },
  { key: 'assess', label: 'Fluency Assessment', href: '#/fluency/assess' },
  { key: 'practice', label: 'Practice Sessions', href: '#/fluency/practice' },
  { key: 'mine', label: 'My Passages', href: '#/fluency/my-passages' },
  { key: 'progress', label: 'Student Fluency Progress', href: '#/fluency/progress' },
  { key: 'reports', label: 'Fluency Reports', href: '#/fluency/reports' },
] as const;
export type FluencySectionKey = (typeof FLUENCY_SECTIONS)[number]['key'];

/** Section links shown under the page title (the sidebar shows the same links when Fluency is open). */
export function FluencySubnav({ active }: { active: FluencySectionKey }) {
  return (
    <nav aria-label="Fluency" className="-mt-2 mb-5 flex flex-wrap gap-1 border-b border-line no-print">
      {FLUENCY_SECTIONS.map((s) => (
        <a
          key={s.key}
          href={s.href}
          aria-current={active === s.key ? 'page' : undefined}
          className={cx(
            '-mb-px border-b-2 px-3 py-2 text-[13.5px] font-medium',
            active === s.key ? 'border-primary text-primary-ink' : 'border-transparent text-muted hover:text-ink',
          )}
        >
          {s.label}
        </a>
      ))}
    </nav>
  );
}

export function PassageBadges({ p, compact }: { p: Passage; compact?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge tone="navy">{GRADE_LABEL[p.grade]}</Badge>
      <Badge tone="sage">{DIFFICULTY_LABEL[p.difficulty]}</Badge>
      <Badge>{GENRE_LABEL[p.genre]}</Badge>
      {!compact && <Badge>{TOPIC_LABEL[p.topic]}</Badge>}
      <Badge tone="blue">
        {p.wordCount} words · {LENGTH_LABEL[p.length].toLowerCase()}
      </Badge>
      {!p.builtIn && <Badge tone="amber">My passage</Badge>}
      {!compact && p.phonicsFocus.filter((f) => f !== 'general').map((f) => <Badge key={f}>{PHONICS_LABEL[f]}</Badge>)}
    </div>
  );
}

export function FavoriteStar({ on, onToggle, title }: { on: boolean; onToggle: () => void; title: string }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      aria-label={on ? `Remove ${title} from favorites` : `Add ${title} to favorites`}
      title={on ? 'Remove from favorites' : 'Add to favorites'}
      className="rounded p-1 text-muted hover:bg-surface-3 hover:text-ink"
    >
      <Star size={18} aria-hidden className={on ? 'fill-[#B7893A] text-[#B7893A]' : ''} />
    </button>
  );
}

const MARK_CLASS = {
  counted: 'bg-[#FBE5E1] text-[#8E2F22] ring-1 ring-[#E7B3AA] dark:bg-[#4A2520] dark:text-[#F5C9C1]',
  uncounted: 'bg-[#FBF0DA] text-[#7A5A1B] ring-1 ring-[#E8D2A0] dark:bg-[#43381F] dark:text-[#F0DDB0]',
  sc: 'bg-[#E4EFE6] text-[#2F5D3A] ring-1 ring-[#B9D3BE] dark:bg-[#22382A] dark:text-[#BFE0C7]',
};

export function markTone(m: WordMark, rules: ScoringRules): keyof typeof MARK_CLASS {
  if (m.selfCorrected) return rules.countSelfCorrections && rules.counted[m.type] ? 'counted' : 'sc';
  return rules.counted[m.type] ? 'counted' : 'uncounted';
}

/**
 * The passage as words. Interactive (buttons) while marking; static for viewing and printing.
 * `lastWordIndex` dims the words after the last word read and shows a ] after it.
 */
export function PassageWords({
  tokens,
  fontSize,
  marks = [],
  rules,
  lastWordIndex,
  onWord,
  numbers,
  selected,
  className,
}: {
  tokens: TokenizedPassage;
  fontSize: number;
  marks?: WordMark[];
  rules?: ScoringRules;
  lastWordIndex?: number | null;
  onWord?: (index: number, el: HTMLElement) => void;
  numbers?: boolean;
  selected?: number | null;
  className?: string;
}) {
  let lineCount = 0;
  return (
    <div className={cx('passage-text space-y-[0.9em] leading-[1.75]', className)} style={{ fontSize }}>
      {tokens.paragraphs.map((para, pi) => (
        <p key={pi}>
          {para.map((t, ti) => {
            if (t.kind === 'space') return <Fragment key={ti}> </Fragment>;
            if (t.kind === 'punct') return <span key={ti}>{t.text}</span>;
            const i = t.index!;
            const m = rules ? wordMark(marks, i) : undefined;
            const ins = rules ? insertionsAfter(marks, i) : undefined;
            const after = lastWordIndex !== null && lastWordIndex !== undefined && i > lastWordIndex;
            const tone = m && rules ? MARK_CLASS[markTone(m, rules)] : '';
            const label = `${t.text}${m ? `, ${m.selfCorrected ? 'self-corrected ' : ''}${ERROR_LABELS[m.type].toLowerCase()}` : ''}${ins ? ', insertion after' : ''}${lastWordIndex === i ? ', last word read' : ''}`;
            const inner = (
              <>
                {numbers && <sup className="mr-0.5 text-[0.5em] text-muted select-none">{i + 1}</sup>}
                {t.text}
                {m && (
                  <sup className="ml-0.5 text-[0.5em] font-bold select-none" aria-hidden>
                    {m.selfCorrected ? 'SC' : ERROR_SHORT[m.type]}
                  </sup>
                )}
              </>
            );
            const cls = cx('rounded-[4px] px-[2px]', tone, after && 'opacity-40', selected === i && 'outline-2 outline-offset-1 outline-primary');
            lineCount++;
            return (
              <Fragment key={ti}>
                {onWord ? (
                  <button type="button" data-word={i} aria-label={label} className={cx(cls, 'cursor-pointer hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-primary')} onClick={(e) => onWord(i, e.currentTarget)}>
                    {inner}
                  </button>
                ) : (
                  <span className={cls} data-word={i}>
                    {inner}
                  </span>
                )}
                {ins && rules && (
                  <span className={cx('mx-0.5 rounded px-1 text-[0.55em] font-bold align-super', MARK_CLASS[markTone(ins, rules)])} aria-hidden title="Insertion">
                    ^{ins.said ? ` ${ins.said}` : ''}
                  </span>
                )}
                {lastWordIndex === i && (
                  <span className="ml-0.5 font-bold text-primary" aria-hidden title="Last word read">
                    ]
                  </span>
                )}
              </Fragment>
            );
          })}
        </p>
      ))}
      <span className="sr-only">{lineCount} words</span>
    </div>
  );
}

export function ScoreStats({ score, compact }: { score: FluencyScore; compact?: boolean }) {
  const items: [string, ReactNode, string?][] = [
    ['WCPM', score.wcpm ?? 'Not available', 'Words correct per minute'],
    ['Accuracy', score.accuracy === null ? 'Not available' : `${score.accuracy}%`],
    ['Words attempted', `${score.wordsAttempted}`, `of ${score.totalWords} in the passage`],
    ['Errors counted', `${score.countedErrors}`],
    ['Self-corrections', `${score.selfCorrections}`, 'Not counted as errors'],
    ['Words correct', `${score.wordsCorrect}`],
    ['Reading time', score.elapsedSeconds ? fmtSeconds(score.elapsedSeconds) : 'Not recorded'],
  ];
  return (
    <dl className={cx('grid gap-3', compact ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7')} data-testid="score-stats">
      {items.map(([k, v, hint]) => (
        <div key={k} className="rounded-md border border-line bg-surface px-3 py-2.5">
          <dt className="text-[12px] text-muted">{k}</dt>
          <dd className="text-[20px] font-semibold text-heading tabular-nums" data-stat={k}>
            {v}
          </dd>
          {hint && <dd className="text-[11.5px] text-muted">{hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** Counts by error type with simple bars (no animation, prints cleanly). */
export function ErrorBreakdown({ score, rules }: { score: FluencyScore; rules: ScoringRules }) {
  const max = Math.max(1, ...ERROR_TYPES.map((t) => score.byType[t]), score.selfCorrections);
  const rows: { label: string; n: number; tone: keyof typeof MARK_CLASS; note: string }[] = [
    ...ERROR_TYPES.map((t: ErrorType) => ({ label: ERROR_LABELS[t], n: score.byType[t], tone: (rules.counted[t] ? 'counted' : 'uncounted') as keyof typeof MARK_CLASS, note: rules.counted[t] ? 'counted' : 'recorded, not counted' })),
    { label: 'Self-corrections', n: score.selfCorrections, tone: 'sc', note: rules.countSelfCorrections ? 'counted' : 'not counted' },
  ];
  return (
    <table className="w-full text-[13px]" data-testid="error-breakdown">
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <th scope="row" className="w-44 py-1 pr-3 text-left font-normal text-soft">
              {r.label}
            </th>
            <td className="py-1">
              <div className="flex items-center gap-2">
                <span className={cx('inline-block h-3 rounded-sm', MARK_CLASS[r.tone])} style={{ width: `${(r.n / max) * 100}%`, minWidth: r.n ? 6 : 0, maxWidth: '70%' }} />
                <span className="tabular-nums font-medium text-ink">{r.n}</span>
                <span className="text-[11.5px] text-muted">{r.note}</span>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function MarkLegend() {
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
      <span>
        <span className={cx('rounded px-1', MARK_CLASS.counted)}>S</span> counted error
      </span>
      <span>
        <span className={cx('rounded px-1', MARK_CLASS.uncounted)}>R</span> recorded, not counted
      </span>
      <span>
        <span className={cx('rounded px-1', MARK_CLASS.sc)}>SC</span> self-corrected
      </span>
      <span>
        <span className="font-bold text-primary">]</span> last word read
      </span>
    </p>
  );
}
