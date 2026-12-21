import { describe, expect, it } from 'vitest';
import { applyAction, buildDetails, calculate, compare, finalizeBlockers, gradeItem, normalizeText, type ResponseInput } from '../../src/lib/importer/grading';
import { DEFAULT_RULES } from '../../src/lib/importer/recognize';
import type { ImportTemplate, TemplateQuestion } from '../../src/lib/importer/types';

const rules = { ...DEFAULT_RULES };
const q = (p: Partial<TemplateQuestion>): TemplateQuestion => ({ id: p.label ?? 'q', sectionId: 's1', label: '1', prompt: '', kind: 'short-text', points: 1, ...p });
const typed = (recognized: string | null): ResponseInput => ({ source: 'text-layer', recognized, confidence: null, blank: !recognized });
const ocr = (recognized: string | null, confidence: number, blank = false): ResponseInput => ({ source: 'ocr', recognized, confidence, blank });

describe('answer comparison', () => {
  it('multiple choice and true/false', () => {
    const mc = q({ kind: 'multiple-choice', options: ['A', 'B', 'C', 'D'], answerKey: { accepted: ['B'] } });
    expect(compare(mc, 'B')?.outcome).toBe('correct');
    expect(compare(mc, '(b)')?.outcome).toBe('correct');
    expect(compare(mc, 'C')?.outcome).toBe('incorrect');
    expect(compare(mc, 'B C')?.detail).toMatch(/More than one/);
    const tf = q({ kind: 'true-false', options: ['T', 'F'], answerKey: { accepted: ['F'] } });
    expect(compare(tf, 'False')?.outcome).toBe('correct');
    expect(compare(tf, 'true')?.outcome).toBe('incorrect');
  });

  it('spelling: case and punctuation rules, never fuzzy', () => {
    const sp = q({ kind: 'spelling', answerKey: { accepted: ['because'], caseSensitive: false, punctuation: 'ignore-trailing' } });
    expect(compare(sp, 'Because.')?.outcome).toBe('correct');
    expect(compare(sp, 'becuase')?.outcome).toBe('incorrect');
    expect(compare(sp, 'becaus')?.outcome).toBe('incorrect');
    expect(compare(sp, 'be cause')?.outcome).toBe('incorrect');
    const cs = q({ kind: 'spelling', answerKey: { accepted: ['Monday'], caseSensitive: true } });
    expect(compare(cs, 'monday')?.outcome).toBe('incorrect');
    expect(compare(cs, 'Monday')?.outcome).toBe('correct');
    const strict = q({ kind: 'spelling', answerKey: { accepted: ["can't"], punctuation: 'strict' } });
    expect(compare(strict, 'cant')?.outcome).toBe('incorrect');
    const loose = q({ kind: 'spelling', answerKey: { accepted: ["can't"], punctuation: 'ignore-all' } });
    expect(compare(loose, 'cant')?.outcome).toBe('correct');
    expect(normalizeText('  Hello,   World!  ')).toBe('hello,   world'.replace(/\s+/g, ' '));
  });

  it('accepted alternatives', () => {
    const sp = q({ kind: 'spelling', answerKey: { accepted: ['color', 'colour'] } });
    expect(compare(sp, 'colour')?.outcome).toBe('correct');
    expect(compare(sp, 'collor')?.outcome).toBe('incorrect');
  });

  it('numeric: exact, tolerance, percent tolerance and fractions', () => {
    const n = q({ kind: 'numeric', answerKey: { accepted: ['7'] } });
    expect(compare(n, '7')?.outcome).toBe('correct');
    expect(compare(n, '7.0')?.outcome).toBe('correct');
    expect(compare(n, '8')?.outcome).toBe('incorrect');
    expect(compare(n, 'seven')?.detail).toMatch(/not a number/);
    const tol = q({ kind: 'numeric', answerKey: { accepted: ['3.14'], tolerance: 0.01, toleranceType: 'absolute' } });
    expect(compare(tol, '3.15')?.outcome).toBe('correct');
    expect(compare(tol, '3.16')?.outcome).toBe('incorrect');
    const pctTol = q({ kind: 'numeric', answerKey: { accepted: ['200'], tolerance: 5, toleranceType: 'percent' } });
    expect(compare(pctTol, '209')?.outcome).toBe('correct');
    expect(compare(pctTol, '211')?.outcome).toBe('incorrect');
    const frac = q({ kind: 'numeric', answerKey: { accepted: ['1/2'] } });
    expect(compare(frac, '0.5')?.outcome).toBe('correct');
  });

  it('partial credit for several required answers', () => {
    const multi = q({ points: 3, answerKey: { accepted: ['red', 'blue', 'yellow'], requiredCount: 3 } });
    const c = compare(multi, 'red, blue and green')!;
    expect(c.outcome).toBe('partial');
    expect(c.fraction).toBeCloseTo(2 / 3);
    expect(gradeItem(multi, typed('red, blue and green'), rules).score).toBe(2);
  });

  it('never grades without a key, written responses or oral items', () => {
    expect(compare(q({}), 'anything')).toBeNull();
    expect(compare(q({ kind: 'written', answerKey: { accepted: ['x'] } }), 'x')).toBeNull();
    const g = gradeItem(q({ kind: 'short-text' }), typed('cat'), rules);
    expect(g.status).toBe('uncertain');
    expect(g.outcome).toBe('ungraded');
    expect(g.score).toBeNull();
    expect(g.reasons.join(' ')).toMatch(/No correct answer/);
  });
});

describe('uncertainty rules', () => {
  const sp = q({ kind: 'spelling', answerKey: { accepted: ['ship'] } });

  it('typed answers are graded automatically', () => {
    expect(gradeItem(sp, typed('ship'), rules)).toMatchObject({ status: 'auto', outcome: 'correct', score: 1 });
    expect(gradeItem(sp, typed('shipp'), rules)).toMatchObject({ status: 'auto', outcome: 'incorrect', score: 0 });
  });

  it('confident handwriting matching the key is auto; mismatches and low confidence are flagged', () => {
    expect(gradeItem(sp, ocr('ship', 95), rules).status).toBe('auto');
    const low = gradeItem(sp, ocr('ship', 70), rules);
    expect(low.status).toBe('uncertain');
    expect(low.reasons.join(' ')).toMatch(/confidence is low/);
    const mismatch = gradeItem(sp, ocr('shop', 96), rules);
    expect(mismatch.status).toBe('uncertain');
    expect(mismatch.outcome).toBe('incorrect'); // proposed, not final
    expect(mismatch.reasons.join(' ')).toMatch(/misread/);
  });

  it('review-all setting flags even confident OCR', () => {
    expect(gradeItem(sp, ocr('ship', 99), { ...rules, reviewAllOcr: true }).status).toBe('uncertain');
  });

  it('blank answers: certain ones score 0 or are excluded by rule; uncertain blanks are flagged', () => {
    expect(gradeItem(sp, typed(null), rules)).toMatchObject({ outcome: 'unanswered', score: 0, status: 'auto' });
    expect(gradeItem(sp, typed(null), { ...rules, unanswered: 'exclude' })).toMatchObject({ status: 'excluded', score: null });
    expect(gradeItem(sp, ocr(null, 60, true), rules).status).toBe('uncertain');
    expect(gradeItem(sp, ocr(null, 97, true), rules).status).toBe('auto');
  });

  it('extraction flags (e.g. two marks) always need review', () => {
    const mc = q({ kind: 'multiple-choice', options: ['A', 'B', 'C'], answerKey: { accepted: ['A'] } });
    const g = gradeItem(mc, { source: 'mark-detection', recognized: 'A', confidence: 98, blank: false, flags: ['Two choices appear to be marked.'] }, rules);
    expect(g.status).toBe('uncertain');
  });
});

describe('teacher review actions', () => {
  const sp = q({ kind: 'spelling', answerKey: { accepted: ['ship'] }, points: 2 });
  it('correcting a misread answer regrades it and records the correction', () => {
    const g = gradeItem(sp, ocr('shp', 60), rules);
    const fixed = applyAction(g, { type: 'correct-response', response: 'ship' }, sp, rules);
    expect(fixed).toMatchObject({ status: 'confirmed', outcome: 'correct', score: 2, corrected: true, wasUncertain: true, recognized: 'shp', response: 'ship' });
  });
  it('accept, mark incorrect, partial, skip and manual scores', () => {
    const g = gradeItem(sp, ocr('ship', 70), rules);
    expect(applyAction(g, { type: 'accept' }, sp, rules)).toMatchObject({ status: 'confirmed', score: 2, corrected: false });
    expect(applyAction(g, { type: 'mark-incorrect' }, sp, rules)).toMatchObject({ status: 'confirmed', score: 0, corrected: true });
    expect(applyAction(g, { type: 'mark-partial', score: 1 }, sp, rules)).toMatchObject({ outcome: 'partial', score: 1 });
    expect(applyAction(g, { type: 'skip' }, sp, rules).status).toBe('excluded');
    expect(() => applyAction(g, { type: 'set-score', score: 3 }, sp, rules)).toThrow(/0 to 2/);
    expect(() => applyAction(g, { type: 'mark-partial', score: 1 }, sp, { ...rules, allowPartialCredit: false })).toThrow(/Partial credit/);
    const written = gradeItem(q({ kind: 'written', points: 4 }), typed('Because she found her dog.'), rules);
    expect(() => applyAction(written, { type: 'accept' }, undefined, rules)).toThrow();
    expect(applyAction(written, { type: 'set-score', score: 3 }, undefined, rules)).toMatchObject({ status: 'manual', outcome: 'partial', score: 3 });
  });
});

describe('calculation', () => {
  const template = {
    sections: [
      { id: 's1', name: 'Part 1', tasks: [{ id: 't1', name: 'Task 1' }] },
      { id: 's2', name: 'Part 2', tasks: [] },
    ],
  } as unknown as ImportTemplate;
  const qs = [
    q({ id: 'a', label: '1', sectionId: 's1', taskId: 't1', kind: 'spelling', answerKey: { accepted: ['cat'] } }),
    q({ id: 'b', label: '2', sectionId: 's1', taskId: 't1', kind: 'spelling', answerKey: { accepted: ['dog'] } }),
    q({ id: 'c', label: '3', sectionId: 's1', points: 2, kind: 'written' }),
    q({ id: 'd', label: '4', sectionId: 's2', kind: 'numeric', answerKey: { accepted: ['10'] } }),
    q({ id: 'e', label: '5', sectionId: 's2', kind: 'numeric', answerKey: { accepted: ['12'] } }),
  ];
  it('totals, sections, tasks, partial credit and exclusions', () => {
    let items = [gradeItem(qs[0], typed('cat'), rules), gradeItem(qs[1], typed('dgo'), rules), gradeItem(qs[2], typed('It was fun.'), rules), gradeItem(qs[3], typed('10'), rules), gradeItem(qs[4], typed(null), rules)];
    expect(finalizeBlockers(items)).toHaveLength(1); // written answer needs a score
    items[2] = applyAction(items[2], { type: 'set-score', score: 1 }, qs[2], rules);
    expect(finalizeBlockers(items)).toEqual([]);
    const r = calculate(items, template, rules);
    expect(r.totals).toMatchObject({ score: 3, max: 6, percent: 50, correct: 2, incorrect: 1, partial: 1, unanswered: 1, excluded: 0, partialCredit: 1 });
    expect(r.sections.map((s) => [s.score, s.max, s.percent])).toEqual([
      [2, 4, 50],
      [1, 2, 50],
    ]);
    expect(r.tasks).toEqual([{ taskId: 't1', sectionId: 's1', name: 'Task 1', score: 1, max: 2, percent: 50 }]);
    // Skipping an item removes it from the maximum
    items[4] = applyAction(items[4], { type: 'skip' }, qs[4], rules);
    const r2 = calculate(items, template, rules);
    expect(r2.totals).toMatchObject({ score: 3, max: 5, percent: 60, excluded: 1 });
  });
  it('percent rounding and empty sections', () => {
    const items = [gradeItem(qs[0], typed('cat'), rules), gradeItem(qs[1], typed('dog'), rules), gradeItem(qs[3], typed('9'), rules)];
    const r = calculate(items, template, { ...rules, percentDecimals: 0 });
    expect(r.totals.percent).toBe(67);
    const none = calculate([], template, rules);
    expect(none.totals.percent).toBeNull();
    expect(none.sections[0].percent).toBeNull();
  });
  it('details keep the question snapshot and drop crops by default', () => {
    const tpl = { ...template, id: 'tpl', name: 'Quiz', type: 'spelling', form: 'Form A', rules } as ImportTemplate;
    const items = [{ ...gradeItem(qs[0], typed('cat'), rules), crop: 'data:image/png;base64,xx' }];
    const d = buildDetails({ template: tpl, items, sourceKind: 'text' });
    expect(d.items[0].crop).toBeUndefined();
    expect(d.items[0].expected).toEqual(['cat']);
    expect(d.form).toBe('Form A');
    expect(d.review.auto).toBe(1);
  });
});
