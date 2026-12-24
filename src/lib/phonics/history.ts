/** Quick Phonics history and comparisons (pure functions). */
import type { Assessment } from '../types';
import { scoreSession, setName } from './scoring';
import type { AssessmentMode, SkillSetResult } from './types';

export interface ResultSummary {
  id: string;
  date: string;
  createdAt: string;
  formName: string;
  formId: string;
  mode: AssessmentMode;
  configName?: string;
  notes?: string;
  results: SkillSetResult[];
}

export function summaries(list: Assessment[]): ResultSummary[] {
  return list
    .filter((a) => a.quickPhonics)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map((a) => ({ id: a.id, date: a.date, createdAt: a.createdAt, formName: a.quickPhonics!.form.name, formId: a.quickPhonics!.form.id, mode: a.quickPhonics!.mode, configName: a.quickPhonics!.configName, notes: a.quickPhonics!.notes, results: scoreSession(a.quickPhonics!) }));
}

/** The latest result for each skill set (a set may have been assessed on different dates). */
export function latestBySet(sums: ResultSummary[]): Map<number, { r: SkillSetResult; s: ResultSummary }> {
  const m = new Map<number, { r: SkillSetResult; s: ResultSummary }>();
  for (const s of sums) for (const r of s.results) m.set(r.skillSet, { r, s });
  return m;
}

/** The result before the latest for each skill set. */
export function previousBySet(sums: ResultSummary[]): Map<number, { r: SkillSetResult; s: ResultSummary }> {
  const all = new Map<number, { r: SkillSetResult; s: ResultSummary }[]>();
  for (const s of sums) for (const r of s.results) all.set(r.skillSet, [...(all.get(r.skillSet) ?? []), { r, s }]);
  const m = new Map<number, { r: SkillSetResult; s: ResultSummary }>();
  for (const [k, v] of all) if (v.length > 1) m.set(k, v[v.length - 2]);
  return m;
}

/** History of one skill set: total and task scores on each date it was assessed. */
export function setHistory(sums: ResultSummary[], setId: number) {
  return sums.flatMap((s) => {
    const r = s.results.find((x) => x.skillSet === setId);
    return r ? [{ id: s.id, date: s.date, formName: s.formName, score: r.score, max: r.max, percent: r.percent, tasks: r.tasks, consonants: r.consonants, vowels: r.vowels }] : [];
  });
}

export interface SetChange {
  skillSet: number;
  name: string;
  before: SkillSetResult | null;
  after: SkillSetResult | null;
  change: number | null; // percentage points
}

/** Compares two results skill set by skill set. A note is needed when the forms differ. */
export function compareResults(a: ResultSummary, b: ResultSummary): { changes: SetChange[]; sameForm: boolean } {
  const ids = [...new Set([...a.results, ...b.results].map((r) => r.skillSet))].sort((x, y) => x - y);
  const changes = ids.map((id) => {
    const before = a.results.find((r) => r.skillSet === id) ?? null;
    const after = b.results.find((r) => r.skillSet === id) ?? null;
    const change = before?.percent != null && after?.percent != null ? Math.round((after.percent - before.percent) * 10) / 10 : null;
    return { skillSet: id, name: setName(id), before, after, change };
  });
  return { changes, sameForm: a.formId === b.formId };
}

/** Skill sets whose percentage went up / down from the previous result (by at least `min` points). */
export function movement(sums: ResultSummary[], min = 0.1) {
  const latest = latestBySet(sums);
  const prev = previousBySet(sums);
  const up: SetChange[] = [];
  const down: SetChange[] = [];
  for (const [id, l] of latest) {
    const p = prev.get(id);
    if (!p || l.r.percent == null || p.r.percent == null) continue;
    const change = Math.round((l.r.percent - p.r.percent) * 10) / 10;
    const c = { skillSet: id, name: setName(id), before: p.r, after: l.r, change };
    if (change >= min) up.push(c);
    else if (change <= -min) down.push(c);
  }
  return { up: up.sort((a, b) => (b.change ?? 0) - (a.change ?? 0)), down: down.sort((a, b) => (a.change ?? 0) - (b.change ?? 0)) };
}
