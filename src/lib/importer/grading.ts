/**
 * Grading engine. Pure functions: compares responses with the teacher's answer key, applies the
 * scoring rules, and calculates section, task and overall results.
 *
 * Principles:
 * - Nothing is graded against an answer that is not in the key. No key = the teacher scores it.
 * - Written/open responses are never scored automatically, and neither is an oral item without a response.
 * - Spelling is compared exactly (after the configured case and punctuation rules); near misses are
 *   incorrect, never "close enough".
 * - Answers read by OCR or mark detection are graded automatically only when recognition confidence
 *   is at or above the configured threshold AND they match the key. A recognized answer that does
 *   not match could be a misread, so it is flagged for the teacher instead of marked wrong.
 */
import type {
  AnswerKey,
  GradedItem,
  ImportTemplate,
  ImportedDetails,
  Outcome,
  ResponseSource,
  ScoringRules,
  SectionResult,
  TaskResult,
  TemplateQuestion,
  Totals,
} from './types';
import { parseNumber } from './store';

export interface ResponseInput {
  source: ResponseSource;
  recognized: string | null;
  confidence: number | null;
  /** The answer area looks empty. */
  blank: boolean;
  /** Extra reasons from extraction (e.g. "Two choices appear to be marked"). */
  flags?: string[];
  crop?: string;
}

// ---------------------------------------------------------------- comparison

export function normalizeText(s: string, key: Pick<AnswerKey, 'caseSensitive' | 'punctuation'> = {}): string {
  let t = s.normalize('NFC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
  const rule = key.punctuation ?? 'ignore-trailing';
  if (rule === 'ignore-all') t = t.replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
  else if (rule === 'ignore-trailing') t = t.replace(/^["'(]+|[.,!?;:"')]+$/g, '').trim();
  if (!key.caseSensitive) t = t.toLowerCase();
  return t;
}

function choiceLetters(s: string): string[] {
  const t = s.toUpperCase().replace(/\bTRUE\b/g, 'T').replace(/\bFALSE\b/g, 'F');
  return [...new Set(t.match(/\b[A-HTF]\b/g) ?? [])];
}

export interface Comparison {
  outcome: Exclude<Outcome, 'ungraded' | 'unanswered'>;
  fraction: number; // share of points earned
  detail: string;
}

/** Compares a response with the key. Returns null when the question cannot be compared automatically. */
export function compare(q: TemplateQuestion, response: string): Comparison | null {
  const key = q.answerKey;
  if (!key || !key.accepted.length) return null;
  if (q.kind === 'written' || q.kind === 'item') return null;
  if (q.kind === 'multiple-choice' || q.kind === 'true-false') {
    const given = choiceLetters(response);
    if (!given.length) return { outcome: 'incorrect', fraction: 0, detail: 'No choice could be read.' };
    if (given.length > 1) return { outcome: 'incorrect', fraction: 0, detail: `More than one choice given (${given.join(', ')}).` };
    const ok = key.accepted.map((a) => a.toUpperCase()).includes(given[0]);
    return { outcome: ok ? 'correct' : 'incorrect', fraction: ok ? 1 : 0, detail: ok ? `Chose ${given[0]}.` : `Chose ${given[0]}; correct: ${key.accepted.join(' or ')}.` };
  }
  if (q.kind === 'numeric') {
    const v = parseNumber(response);
    if (!Number.isFinite(v)) return { outcome: 'incorrect', fraction: 0, detail: `"${response}" is not a number.` };
    const tol = key.tolerance ?? 0;
    for (const a of key.accepted) {
      const e = parseNumber(a);
      if (!Number.isFinite(e)) continue;
      const allowed = key.toleranceType === 'percent' ? Math.abs(e) * (tol / 100) : tol;
      if (Math.abs(v - e) <= allowed + 1e-9) return { outcome: 'correct', fraction: 1, detail: tol ? `Within ${tol}${key.toleranceType === 'percent' ? '%' : ''} of ${a}.` : `Equals ${a}.` };
    }
    return { outcome: 'incorrect', fraction: 0, detail: `Expected ${key.accepted.join(' or ')}${tol ? ` (±${tol}${key.toleranceType === 'percent' ? '%' : ''})` : ''}.` };
  }
  // short-text and spelling
  if (key.requiredCount && key.requiredCount > 1) {
    const parts = response
      .split(/\s*(?:,|;|\band\b|\n)\s*/i)
      .map((p) => normalizeText(p, key))
      .filter(Boolean);
    const accepted = new Set(key.accepted.map((a) => normalizeText(a, key)));
    const hits = new Set(parts.filter((p) => accepted.has(p)));
    const n = Math.min(hits.size, key.requiredCount);
    const fraction = n / key.requiredCount;
    return { outcome: n === key.requiredCount ? 'correct' : n > 0 ? 'partial' : 'incorrect', fraction, detail: `${n} of ${key.requiredCount} required answers given.` };
  }
  const r = normalizeText(response, key);
  const hit = key.accepted.find((a) => normalizeText(a, key) === r);
  if (hit !== undefined) return { outcome: 'correct', fraction: 1, detail: `Matches "${hit}".` };
  return { outcome: 'incorrect', fraction: 0, detail: `Does not match ${key.accepted.map((a) => `"${a}"`).join(' or ')}${q.kind === 'spelling' ? ' (spelling must match exactly)' : ''}.` };
}

// ---------------------------------------------------------------- one item

const isRecognized = (s: ResponseSource) => s === 'ocr' || s === 'mark-detection';
const roundScore = (n: number) => Math.round(n * 100) / 100;

function snapshot(q: TemplateQuestion) {
  return {
    questionId: q.id,
    label: q.label,
    prompt: q.prompt,
    kind: q.kind,
    sectionId: q.sectionId,
    taskId: q.taskId,
    points: q.points,
    expected: q.answerKey?.accepted ?? [],
  };
}

export function gradeItem(q: TemplateQuestion, input: ResponseInput, rules: ScoringRules): GradedItem {
  const base = {
    ...snapshot(q),
    source: input.source,
    recognized: input.recognized,
    confidence: input.confidence,
    response: input.recognized,
    blank: input.blank,
    corrected: false,
    crop: input.crop,
  };
  const reasons: string[] = [...(input.flags ?? [])];
  const recognized = isRecognized(input.source);
  const confident = !recognized || (input.confidence !== null && input.confidence >= rules.autoAcceptConfidence);
  const trusted = confident && !(recognized && rules.reviewAllOcr) && !(input.flags?.length);

  // Oral or observed items are always scored by the teacher.
  if (q.kind === 'item') {
    return { ...base, outcome: 'ungraded', score: null, status: 'uncertain', wasUncertain: true, reasons: [...reasons, 'Oral or observed item: mark it correct or incorrect.'] };
  }
  // Nothing found at all and no document data: teacher enters it.
  if (input.source === 'none') {
    return { ...base, outcome: 'ungraded', score: null, status: 'uncertain', wasUncertain: true, reasons: [...reasons, 'No answer was read from the document. Enter the answer or score it.'] };
  }

  // Something is there but could not be read: the teacher reads it.
  if (!input.blank && !input.recognized?.trim()) {
    return { ...base, response: null, outcome: 'ungraded', score: null, status: 'uncertain', wasUncertain: true, reasons: reasons.length ? reasons : ['An answer appears to be written here, but it could not be read. Enter what the student wrote.'] };
  }
  // Blank answer
  if (input.blank) {
    if (!trusted) {
      return {
        ...base,
        response: null,
        outcome: 'unanswered',
        score: 0,
        status: 'uncertain',
        wasUncertain: true,
        reasons: [...reasons, recognized ? `The answer area looks empty, but this is not certain${input.confidence !== null ? ` (estimate ${input.confidence}%)` : ''}. Check the image.` : 'Check this unanswered item.'],
      };
    }
    if (rules.unanswered === 'exclude') {
      return { ...base, response: null, outcome: 'unanswered', score: null, status: 'excluded', wasUncertain: false, reasons: [...reasons, 'Unanswered; not counted (scoring rule).'] };
    }
    return { ...base, response: null, outcome: 'unanswered', score: 0, status: 'auto', wasUncertain: false, reasons: [...reasons, 'Unanswered; scored 0.'] };
  }

  const cmp = compare(q, input.recognized ?? "");
  if (!cmp) {
    const why = q.kind === 'written' ? 'Written response: score it yourself (with the rubric, if one is set).' : 'No correct answer in the template: score it yourself.';
    return { ...base, outcome: 'ungraded', score: null, status: 'uncertain', wasUncertain: true, reasons: [...reasons, why] };
  }
  const score = roundScore(cmp.fraction * q.points);
  if (!recognized) {
    if (cmp.outcome === 'partial' && !rules.allowPartialCredit) {
      return { ...base, outcome: 'partial', score, status: 'uncertain', wasUncertain: true, reasons: [...reasons, cmp.detail, 'Partial credit is turned off: decide the score.'] };
    }
    return { ...base, outcome: cmp.outcome, score, status: input.flags?.length ? 'uncertain' : 'auto', wasUncertain: !!input.flags?.length, reasons: [...reasons, cmp.detail] };
  }
  // Recognized from an image
  if (trusted && cmp.outcome === 'correct') {
    return { ...base, outcome: 'correct', score, status: 'auto', wasUncertain: false, reasons: [...reasons, cmp.detail, `Read with an estimated ${input.confidence}% confidence.`] };
  }
  const why: string[] = [cmp.detail];
  if (!confident) why.push(`Recognition confidence is low (estimate ${input.confidence ?? '?'}%). Check what the student wrote.`);
  else if (cmp.outcome !== 'correct') why.push('The answer was read from handwriting or a scan and does not match the key. It may have been misread: check it.');
  else if (rules.reviewAllOcr) why.push('Your settings ask to review every answer read from a scan.');
  return { ...base, outcome: cmp.outcome, score, status: 'uncertain', wasUncertain: true, reasons: [...reasons, ...why] };
}

// ---------------------------------------------------------------- teacher actions

export type ReviewAction =
  | { type: 'accept' }
  | { type: 'correct-response'; response: string }
  | { type: 'mark-correct' }
  | { type: 'mark-incorrect' }
  | { type: 'mark-partial'; score: number }
  | { type: 'set-score'; score: number }
  | { type: 'mark-unanswered' }
  | { type: 'skip' }
  | { type: 'note'; note: string };

/** Applies a teacher decision. Returns a new item; never changes the original. */
export function applyAction(item: GradedItem, action: ReviewAction, q: TemplateQuestion | undefined, rules: ScoringRules): GradedItem {
  const done = (patch: Partial<GradedItem>, status: GradedItem['status'] = 'confirmed'): GradedItem => ({ ...item, ...patch, status });
  const clamp = (n: number) => Math.max(0, Math.min(item.points, roundScore(n)));
  switch (action.type) {
    case 'note':
      return { ...item, note: action.note.trim() || undefined };
    case 'accept': {
      if (item.score === null) throw new Error('This item has no proposed score. Choose a score instead.');
      return done({});
    }
    case 'correct-response': {
      const response = action.response.trim();
      const changed = response !== (item.recognized ?? '').trim();
      if (!response) return done({ response: null, blank: true, outcome: 'unanswered', score: rules.unanswered === 'exclude' ? null : 0, corrected: changed || item.corrected }, rules.unanswered === 'exclude' ? 'excluded' : 'confirmed');
      const cmp = q ? compare(q, response) : null;
      if (!cmp) return done({ response, blank: false, outcome: 'ungraded', score: null, corrected: changed || item.corrected }, 'uncertain');
      return done({ response, blank: false, outcome: cmp.outcome, score: clamp(cmp.fraction * item.points), corrected: changed || item.corrected, reasons: [...item.reasons, `Teacher entered "${response}": ${cmp.detail}`] });
    }
    case 'mark-correct':
      return done({ outcome: 'correct', score: item.points, corrected: item.corrected || item.outcome !== 'correct' }, item.score === null ? 'manual' : 'confirmed');
    case 'mark-incorrect':
      return done({ outcome: 'incorrect', score: 0, corrected: item.corrected || item.outcome !== 'incorrect' }, item.score === null ? 'manual' : 'confirmed');
    case 'mark-unanswered':
      return done({ outcome: 'unanswered', blank: true, response: null, score: 0, corrected: item.corrected || item.outcome !== 'unanswered' }, 'confirmed');
    case 'mark-partial':
    case 'set-score': {
      if (!Number.isFinite(action.score)) throw new Error('Enter a number.');
      if (action.score < 0 || action.score > item.points) throw new Error(`Enter a score from 0 to ${item.points}.`);
      if (!rules.allowPartialCredit && action.score !== 0 && action.score !== item.points) throw new Error('Partial credit is turned off in the scoring rules.');
      const s = clamp(action.score);
      const outcome: Outcome = s === item.points ? 'correct' : s === 0 ? 'incorrect' : 'partial';
      return done({ outcome, score: s, corrected: item.corrected || s !== item.score }, item.score === null ? 'manual' : 'confirmed');
    }
    case 'skip':
      return done({ score: null }, 'excluded');
  }
}

// ---------------------------------------------------------------- totals

const pct = (score: number, max: number, decimals: number) => (max > 0 ? Math.round((score / max) * 100 * 10 ** decimals) / 10 ** decimals : null);

export function calculate(items: GradedItem[], template: Pick<ImportTemplate, 'sections'>, rules: ScoringRules): { sections: SectionResult[]; tasks: TaskResult[]; totals: Totals } {
  const counted = (i: GradedItem) => i.status !== 'excluded';
  const tally = (list: GradedItem[]) => {
    const c = list.filter(counted);
    return {
      score: roundScore(c.reduce((a, i) => a + (i.score ?? 0), 0)),
      max: roundScore(c.reduce((a, i) => a + i.points, 0)),
      correct: c.filter((i) => i.outcome === 'correct').length,
      incorrect: c.filter((i) => i.outcome === 'incorrect').length,
      partial: c.filter((i) => i.outcome === 'partial').length,
      unanswered: c.filter((i) => i.outcome === 'unanswered').length,
      excluded: list.length - c.length,
      ungraded: c.filter((i) => i.score === null).length,
      partialCredit: roundScore(c.filter((i) => i.outcome === 'partial').reduce((a, i) => a + (i.score ?? 0), 0)),
    };
  };
  const sections: SectionResult[] = template.sections.map((s) => {
    const t = tally(items.filter((i) => i.sectionId === s.id));
    return { sectionId: s.id, name: s.name, skillSet: s.skillSet, category: s.category, score: t.score, max: t.max, percent: pct(t.score, t.max, rules.percentDecimals), correct: t.correct, incorrect: t.incorrect, partial: t.partial, unanswered: t.unanswered, excluded: t.excluded };
  });
  const tasks: TaskResult[] = template.sections.flatMap((s) =>
    s.tasks.map((k) => {
      const t = tally(items.filter((i) => i.taskId === k.id));
      return { taskId: k.id, sectionId: s.id, name: k.name, score: t.score, max: t.max, percent: pct(t.score, t.max, rules.percentDecimals) };
    }),
  ).filter((t) => t.max > 0);
  const all = tally(items);
  const totals: Totals = { ...all, percent: pct(all.score, all.max, rules.percentDecimals) };
  return { sections, tasks, totals };
}

export function reviewCounts(items: GradedItem[]): ImportedDetails['review'] {
  return {
    auto: items.filter((i) => i.status === 'auto').length,
    confirmed: items.filter((i) => i.status === 'confirmed').length,
    manual: items.filter((i) => i.status === 'manual').length,
    corrected: items.filter((i) => i.corrected).length,
    uncertainResolved: items.filter((i) => i.wasUncertain && i.status !== 'uncertain').length,
    excluded: items.filter((i) => i.status === 'excluded').length,
  };
}

/** Why the assessment cannot be finalized yet (empty = ready). */
export function finalizeBlockers(items: GradedItem[]): string[] {
  const out: string[] = [];
  const unc = items.filter((i) => i.status === 'uncertain');
  if (unc.length) out.push(`${unc.length} answer${unc.length === 1 ? ' needs' : 's need'} your review (${unc.slice(0, 6).map((i) => i.label).join(', ')}${unc.length > 6 ? '…' : ''}).`);
  const unscored = items.filter((i) => i.status !== 'excluded' && i.status !== 'uncertain' && i.score === null);
  if (unscored.length) out.push(`${unscored.length} answer${unscored.length === 1 ? ' has' : 's have'} no score.`);
  if (items.length && items.every((i) => i.status === 'excluded')) out.push('Every question was skipped, so there is nothing to score.');
  return out;
}

export function buildDetails(args: {
  template: ImportTemplate;
  items: GradedItem[];
  sourceKind: ImportedDetails['sourceKind'];
  sourceFileName?: string;
  sourceDocumentId?: string;
  documentScore?: ImportedDetails['documentScore'];
  comments?: string;
  keepCrops?: boolean;
}): ImportedDetails {
  const { template, items } = args;
  const calc = calculate(items, template, template.rules);
  return {
    importTemplateId: template.id,
    templateName: template.name,
    templateType: template.type,
    form: template.form,
    sourceFileName: args.sourceFileName,
    sourceKind: args.sourceKind,
    sourceDocumentId: args.sourceDocumentId,
    items: args.keepCrops ? items : items.map(({ crop: _c, ...rest }) => (void _c, rest)),
    ...calc,
    review: reviewCounts(items),
    documentScore: args.documentScore,
    comments: args.comments?.trim() || undefined,
    rules: template.rules,
    gradedAt: new Date().toISOString(),
  };
}
