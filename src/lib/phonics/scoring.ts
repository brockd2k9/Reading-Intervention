/**
 * Quick Phonics Assessment scoring. Pure functions, no storage.
 *
 * Task scores are always kept separately; a skill set's combined score is the sum of its tasks,
 * shown alongside (never instead of) the task scores.
 */
import { PHONICS_SKILL_SETS } from '../importer/skillSets';
import type {
  ErrorCategory,
  ItemMark,
  ItemResponse,
  PhonicsForm,
  PhonicsSessionData,
  PhonicsTask,
  SkillSetResult,
  TaskResult,
} from './types';

export const ALL_SETS = PHONICS_SKILL_SETS.map((s) => s.id);

export function setName(id: number): string {
  return PHONICS_SKILL_SETS.find((s) => s.id === id)?.name ?? `Skill set ${id}`;
}

export function pct(score: number, max: number): number | null {
  if (!(max > 0) || !Number.isFinite(score)) return null;
  return Math.round((score / max) * 1000) / 10;
}

export function pointsPerItem(t: PhonicsTask): number {
  return t.scoring.method === 'parts' ? Math.max(1, Math.floor(t.scoring.pointsPerItem)) : 1;
}

export function taskMax(t: PhonicsTask): number {
  return t.items.length * pointsPerItem(t);
}

/** Points for one response under the task's scoring method. Unscored items earn nothing. */
export function itemPoints(t: PhonicsTask, r: ItemResponse | undefined): number {
  if (!r || !r.mark) return 0;
  const max = pointsPerItem(t);
  if (r.mark === 'incorrect' || r.mark === 'not-attempted') return 0;
  if (t.scoring.method === 'parts') {
    if (r.mark === 'partial') {
      const p = Number(r.points);
      return Number.isFinite(p) ? Math.max(0, Math.min(max - 1, Math.round(p))) : 0;
    }
    return max; // correct or self-corrected
  }
  return r.mark === 'partial' ? 0 : 1;
}

/** Normalizes a mark chosen on a part-credit level: full points = correct, 0 = incorrect. */
export function responseForPoints(t: PhonicsTask, itemId: string, points: number, prev?: ItemResponse): ItemResponse {
  const max = pointsPerItem(t);
  const p = Math.max(0, Math.min(max, Math.round(points)));
  const mark: ItemMark = p >= max ? (prev?.mark === 'self-corrected' ? 'self-corrected' : 'correct') : p <= 0 ? 'incorrect' : 'partial';
  return { ...prev, itemId, mark, points: p, errorCategory: mark === 'correct' || mark === 'self-corrected' ? undefined : prev?.errorCategory ?? t.defaultError };
}

const EMPTY_COUNTS = (): Record<ItemMark, number> => ({ correct: 0, incorrect: 0, 'not-attempted': 0, 'self-corrected': 0, partial: 0 });

export function scoreTask(t: PhonicsTask, responses: Record<string, ItemResponse>, stopped = false): TaskResult {
  const counts = EMPTY_COUNTS();
  let score = 0;
  let unscored = 0;
  for (const it of t.items) {
    const r = responses[it.id];
    if (!r?.mark) {
      if (stopped) counts['not-attempted']++;
      else unscored++;
      continue;
    }
    counts[r.mark]++;
    score += itemPoints(t, r);
  }
  const max = taskMax(t);
  return { taskId: t.id, skillSet: t.skillSet, label: t.label, title: t.title, score, max, percent: pct(score, max), counts, unscored };
}

export function tasksFor(form: PhonicsForm, setId: number): PhonicsTask[] {
  return form.tasks.filter((t) => t.skillSet === setId);
}

export function scoreSet(form: PhonicsForm, setId: number, responses: Record<string, ItemResponse>, stopped = false): SkillSetResult {
  const tasks = tasksFor(form, setId).map((t) => scoreTask(t, responses, stopped));
  const score = tasks.reduce((n, t) => n + t.score, 0);
  const max = tasks.reduce((n, t) => n + t.max, 0);
  const res: SkillSetResult = {
    skillSet: setId,
    name: setName(setId),
    score,
    max,
    percent: pct(score, max),
    tasks,
    complete: tasks.every((t) => t.unscored === 0),
    stopped,
  };
  // Consonant and vowel subtotals, from items tagged with a group (Skill Set 2 in the built-in forms).
  const grouped = tasksFor(form, setId).flatMap((t) => t.items.filter((i) => i.group).map((i) => ({ t, i })));
  if (grouped.length) {
    const sub = (g: 'consonant' | 'vowel') => {
      const list = grouped.filter((x) => x.i.group === g);
      return { score: list.reduce((n, x) => n + itemPoints(x.t, responses[x.i.id]), 0), max: list.reduce((n, x) => n + pointsPerItem(x.t), 0) };
    };
    res.consonants = sub('consonant');
    res.vowels = sub('vowel');
  }
  return res;
}

export function scoreSession(s: Pick<PhonicsSessionData, 'form' | 'skillSets' | 'responses' | 'stoppedSets'>): SkillSetResult[] {
  const stopped = new Set(s.stoppedSets ?? []);
  return s.skillSets.map((id) => scoreSet(s.form, id, s.responses, stopped.has(id)));
}

export interface Overall {
  score: number;
  max: number;
  percent: number | null;
  setsComplete: number;
  setsTotal: number;
  itemsScored: number;
  itemsTotal: number;
}
export function overall(results: SkillSetResult[]): Overall {
  const score = results.reduce((n, r) => n + r.score, 0);
  const max = results.reduce((n, r) => n + r.max, 0);
  const itemsTotal = results.reduce((n, r) => n + r.tasks.reduce((m, t) => m + Object.values(t.counts).reduce((a, b) => a + b, 0) + t.unscored, 0), 0);
  const unscored = results.reduce((n, r) => n + r.tasks.reduce((m, t) => m + t.unscored, 0), 0);
  return { score, max, percent: pct(score, max), setsComplete: results.filter((r) => r.complete).length, setsTotal: results.length, itemsScored: itemsTotal - unscored, itemsTotal };
}

/** Reasons the assessment cannot be finished yet (empty when it can). */
export function finalizeProblems(s: Pick<PhonicsSessionData, 'form' | 'skillSets' | 'responses' | 'stoppedSets' | 'studentId' | 'date'>): string[] {
  const out: string[] = [];
  if (!s.studentId) out.push('Choose a student.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date ?? '')) out.push('Enter the assessment date.');
  if (!s.skillSets.length) out.push('Include at least one skill set.');
  for (const r of scoreSession(s)) {
    const n = r.tasks.reduce((m, t) => m + t.unscored, 0);
    if (n) out.push(`Skill Set ${r.skillSet} (${r.name}): ${n} item${n === 1 ? '' : 's'} not scored yet. Score them, or use "Stop this skill set" to count the rest as not attempted.`);
  }
  return out;
}

// ---------- Teacher-set levels ----------

export interface Levels {
  strong: number | null;
  developing: number | null;
}
export type Band = 'strong' | 'developing' | 'needs' | 'not-assessed' | 'unclassified';

export function levelsFor(settings: { strong: number | null; developing: number | null; perSet?: Record<string, Partial<Levels>> }, setId: number): Levels {
  const o = settings.perSet?.[String(setId)];
  const strong = o?.strong ?? settings.strong ?? null;
  const developing = o?.developing ?? settings.developing ?? null;
  return { strong, developing };
}

/** Classifies a percentage with the teacher's own levels. With no levels set, nothing is labelled. */
export function bandFor(percent: number | null | undefined, levels: Levels): Band {
  if (percent === null || percent === undefined) return 'not-assessed';
  if (levels.strong === null && levels.developing === null) return 'unclassified';
  if (levels.strong !== null && percent >= levels.strong) return 'strong';
  if (levels.developing !== null && percent >= levels.developing) return 'developing';
  if (levels.strong !== null && levels.developing === null) return 'developing'; // only a "strong" level: below it is "developing"
  return 'needs';
}

export function validLevels(l: Levels): string | null {
  for (const v of [l.strong, l.developing]) if (v !== null && (!Number.isFinite(v) || v < 0 || v > 100)) return 'Levels must be percentages from 0 to 100.';
  if (l.strong !== null && l.developing !== null && l.developing >= l.strong) return 'The "developing" level must be lower than the "strong" level.';
  return null;
}

// ---------- Error analysis ----------

export interface ErrorPattern {
  category: ErrorCategory;
  count: number;
  /** Items in this category, e.g. "ship → sip". */
  examples: { itemId: string; display: string; response?: string; skillSet: number; taskId: string }[];
}
export interface MissedPattern {
  skillSet: number;
  pattern: string;
  missed: number;
  total: number;
}

/** Items marked incorrect, partial or not attempted. */
export function missedItems(s: Pick<PhonicsSessionData, 'form' | 'skillSets' | 'responses' | 'stoppedSets'>) {
  const included = new Set(s.skillSets);
  const out: { task: PhonicsTask; itemId: string; display: string; pattern?: string; r: ItemResponse }[] = [];
  for (const t of s.form.tasks) {
    if (!included.has(t.skillSet)) continue;
    for (const it of t.items) {
      const r = s.responses[it.id];
      if (r && (r.mark === 'incorrect' || r.mark === 'partial' || r.mark === 'not-attempted')) out.push({ task: t, itemId: it.id, display: it.display, pattern: it.pattern, r });
    }
  }
  return out;
}

/** Error categories the teacher recorded (not-attempted items are not errors). */
export function errorPatterns(s: Pick<PhonicsSessionData, 'form' | 'skillSets' | 'responses' | 'stoppedSets'>): ErrorPattern[] {
  const map = new Map<ErrorCategory, ErrorPattern>();
  for (const m of missedItems(s)) {
    if (m.r.mark === 'not-attempted') continue;
    const cat = m.r.errorCategory ?? m.task.defaultError;
    const e = map.get(cat) ?? { category: cat, count: 0, examples: [] };
    e.count++;
    e.examples.push({ itemId: m.itemId, display: m.display, response: m.r.response, skillSet: m.task.skillSet, taskId: m.task.id });
    map.set(cat, e);
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

/** Per skill set, which tagged patterns (e.g. "ai", "sh") had items read incorrectly. */
export function missedPatterns(s: Pick<PhonicsSessionData, 'form' | 'skillSets' | 'responses' | 'stoppedSets'>): MissedPattern[] {
  const included = new Set(s.skillSets);
  const map = new Map<string, MissedPattern>();
  for (const t of s.form.tasks) {
    if (!included.has(t.skillSet)) continue;
    for (const it of t.items) {
      if (!it.pattern || it.pattern === 'mixed') continue;
      const key = `${t.skillSet}|${it.pattern}`;
      const e = map.get(key) ?? { skillSet: t.skillSet, pattern: it.pattern, missed: 0, total: 0 };
      const r = s.responses[it.id];
      if (r?.mark) {
        e.total++;
        if (itemPoints(t, r) < pointsPerItem(t)) e.missed++;
      }
      map.set(key, e);
    }
  }
  return [...map.values()].filter((m) => m.missed > 0).sort((a, b) => a.skillSet - b.skillSet || b.missed - a.missed);
}

// ---------- Values for the generic assessment history (1.0 views, charts and CSVs) ----------

export const QPA_TEMPLATE_ID = 'tpl-quick-phonics';

/** Field values: one score per skill set, per task (when a set has more than one), and the Skill Set 2 subtotals. */
export function resultValues(results: SkillSetResult[]): Record<string, { correct: number; total: number }> {
  const v: Record<string, { correct: number; total: number }> = {};
  for (const r of results) {
    v[`ss${r.skillSet}`] = { correct: r.score, total: r.max };
    if (r.tasks.length > 1) for (const t of r.tasks) v[`ss${r.skillSet}${t.label.toLowerCase()}`] = { correct: t.score, total: t.max };
    if (r.consonants) v.ss2Consonants = { correct: r.consonants.score, total: r.consonants.max };
    if (r.vowels) v.ss2Vowels = { correct: r.vowels.score, total: r.vowels.max };
  }
  return v;
}
