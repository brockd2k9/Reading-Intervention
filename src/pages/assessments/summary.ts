import type { Assessment, AssessmentTemplate, RatingScale } from '../../lib/types';
import { formLabel } from '../../lib/importer/store';
import { formatDuration, isScore, scorePercent, wordsPerMinute } from '../../lib/calc';

export interface SummaryItem {
  id: string;
  label: string;
  value: string;
  nature: 'measured' | 'rated' | 'observation';
  numeric: number | null;
}

/** Flatten an assessment's results into labelled display items. Blank fields are skipped. */
export function assessmentSummaryItems(
  a: Assessment,
  t: AssessmentTemplate | undefined,
  scale: (id: string) => RatingScale,
): SummaryItem[] {
  const out: SummaryItem[] = [];
  if (a.category === 'fluency' && a.fluency) {
    const f = a.fluency;
    if (f.passage) out.push({ id: 'passage', label: 'Passage', value: f.passage + (f.passageLevel ? ` (${f.passageLevel})` : ''), nature: 'observation', numeric: null });
    out.push({ id: 'wcpm', label: 'Words correct per minute', value: f.wcpm === null ? 'Not calculable' : String(f.wcpm), nature: 'measured', numeric: f.wcpm });
    out.push({ id: 'accuracy', label: 'Accuracy', value: f.accuracy === null ? 'Not calculable' : `${f.accuracy}%`, nature: 'measured', numeric: f.accuracy });
    const wpm = wordsPerMinute(f.wordsAttempted, f.seconds);
    if (wpm !== null) out.push({ id: 'wpm', label: 'Words attempted per minute', value: String(wpm), nature: 'measured', numeric: wpm });
    if (f.seconds !== null) out.push({ id: 'seconds', label: 'Reading time', value: formatDuration(f.seconds), nature: 'measured', numeric: f.seconds });
    if (f.wordsAttempted !== null) out.push({ id: 'wordsAttempted', label: 'Words attempted', value: String(f.wordsAttempted), nature: 'measured', numeric: f.wordsAttempted });
    if (f.errors !== null) out.push({ id: 'errors', label: 'Errors', value: String(f.errors), nature: 'measured', numeric: f.errors });
  }
  for (const field of t?.fields ?? []) {
    const v = a.values?.[field.id];
    if (v === null || v === undefined || v === '') continue;
    if (field.kind === 'score') {
      if (!isScore(v) || v.correct === null || v.total === null) continue;
      const p = scorePercent(v);
      out.push({ id: field.id, label: field.label, value: `${v.correct} / ${v.total}${p !== null ? ` (${p}%)` : ''}`, nature: 'measured', numeric: p });
    } else if (field.kind === 'number') {
      if (typeof v !== 'number') continue;
      out.push({ id: field.id, label: field.label, value: `${v}${field.unit ? ` ${field.unit}` : ''}`, nature: 'measured', numeric: v });
    } else if (field.kind === 'rating') {
      if (typeof v !== 'number') continue;
      const labels = scale(field.scaleId ?? 'general').labels;
      out.push({ id: field.id, label: field.label, value: labels[v] ?? `Level ${v + 1}`, nature: 'rated', numeric: v + 1 });
    } else {
      if (typeof v !== 'string' || !v.trim()) continue;
      out.push({ id: field.id, label: field.label, value: v, nature: 'observation', numeric: null });
    }
  }
  return out;
}

/** One-line summary for tables and reports. */
export function assessmentHeadline(a: Assessment, t: AssessmentTemplate | undefined, scale: (id: string) => RatingScale): string {
  if (a.imported) {
    const x = a.imported.totals;
    return `${x.score}/${x.max}${x.percent !== null ? ` (${x.percent}%)` : ''}${a.imported.form ? ` · ${formLabel(a.imported.form)}` : ''}`;
  }
  if (a.category === 'fluency' && a.fluency) {
    const f = a.fluency;
    const parts: string[] = [];
    if (f.wcpm !== null) parts.push(`${f.wcpm} WCPM`);
    if (f.accuracy !== null) parts.push(`${f.accuracy}% accuracy`);
    return parts.join(' · ') || 'Fluency check (incomplete)';
  }
  const items = assessmentSummaryItems(a, t, scale).filter((i) => i.nature !== 'observation' || i.value.length < 40);
  if (!items.length) return 'No results entered';
  const short = items.slice(0, 3).map((i) => {
    if (i.nature === 'measured' && a.values?.[i.id] && isScore(a.values[i.id])) {
      const s = a.values[i.id] as { correct: number; total: number };
      return `${i.label} ${s.correct}/${s.total}`;
    }
    return `${i.label}: ${i.value}`;
  });
  return short.join(' · ') + (items.length > 3 ? ` · +${items.length - 3} more` : '');
}
