import { describe, expect, it } from 'vitest';
import { FORM_A } from '../../src/lib/phonics/forms';
import {
  ALL_SETS,
  bandFor,
  errorPatterns,
  finalizeProblems,
  itemPoints,
  levelsFor,
  missedPatterns,
  overall,
  resultValues,
  responseForPoints,
  scoreSession,
  scoreSet,
  validLevels,
} from '../../src/lib/phonics/scoring';
import { suggestFocus } from '../../src/lib/phonics/recommend';
import { BUILT_IN_PASSAGES } from '../../src/lib/fluency/passages';
import { fromBuiltIn } from '../../src/lib/fluency/library';
import type { ItemMark, ItemResponse, PhonicsTask } from '../../src/lib/phonics/types';

const task = (id: string) => FORM_A.tasks.find((t) => t.id === id)!;
/** Marks the first `n` items of a task with `mark` and the rest correct. */
function mark(responses: Record<string, ItemResponse>, t: PhonicsTask, wrong: number, m: ItemMark = 'incorrect') {
  t.items.forEach((it, i) => (responses[it.id] = { itemId: it.id, mark: i < wrong ? m : 'correct' }));
}
function allCorrect() {
  const r: Record<string, ItemResponse> = {};
  for (const t of FORM_A.tasks) mark(r, t, 0);
  return r;
}

describe('every skill set and task scores correctly', () => {
  it('full marks on all 13 skill sets and all 20 tasks', () => {
    const res = scoreSession({ form: FORM_A, skillSets: ALL_SETS, responses: allCorrect() });
    expect(res.every((r) => r.score === r.max && r.complete && r.percent === 100)).toBe(true);
    expect(res.flatMap((r) => r.tasks).map((t) => `${t.taskId}:${t.score}/${t.max}`)).toEqual([
      's1a:26/26', 's2a:26/26', 's3a:10/10', 's3b:20/20', 's4a:10/10', 's4b:10/10', 's5a:10/10', 's5b:10/10', 's6a:10/10', 's6b:10/10',
      's7a:10/10', 's7b:10/10', 's8a:10/10', 's8b:10/10', 's9a:10/10', 's9b:10/10', 's10a:10/10', 's11a:10/10', 's12a:10/10', 's13a:10/10',
    ]);
    expect(overall(res)).toMatchObject({ score: 242, max: 242, percent: 100, setsComplete: 13, setsTotal: 13 });
  });

  it('each task score drops by exactly its missed items', () => {
    const responses = allCorrect();
    FORM_A.tasks.forEach((t, i) => mark(responses, t, (i % 4) + 1));
    const tasks = scoreSession({ form: FORM_A, skillSets: ALL_SETS, responses }).flatMap((r) => r.tasks);
    FORM_A.tasks.forEach((t, i) => {
      const per = t.scoring.method === 'parts' ? t.scoring.pointsPerItem : 1;
      expect(tasks[i].score).toBe((t.items.length - ((i % 4) + 1)) * per);
      expect(tasks[i].counts.incorrect).toBe((i % 4) + 1);
    });
  });

  it('letter names /26', () => {
    const r: Record<string, ItemResponse> = {};
    mark(r, task('s1a'), 5);
    expect(scoreSet(FORM_A, 1, r)).toMatchObject({ score: 21, max: 26, percent: 80.8 });
  });

  it('letter sounds /26 with consonant /21 and vowel /5 subtotals', () => {
    const t = task('s2a');
    const r: Record<string, ItemResponse> = {};
    mark(r, t, 0);
    for (const it of t.items.filter((i) => i.group === 'vowel').slice(0, 2)) r[it.id] = { itemId: it.id, mark: 'incorrect' };
    for (const it of t.items.filter((i) => i.group === 'consonant').slice(0, 3)) r[it.id] = { itemId: it.id, mark: 'not-attempted' };
    const s = scoreSet(FORM_A, 2, r);
    expect(s).toMatchObject({ score: 21, max: 26 });
    expect(s.consonants).toEqual({ score: 18, max: 21 });
    expect(s.vowels).toEqual({ score: 3, max: 5 });
    expect(resultValues([s])).toMatchObject({ ss2: { correct: 21, total: 26 }, ss2Consonants: { correct: 18, total: 21 }, ss2Vowels: { correct: 3, total: 5 } });
  });

  it('skill set 3 keeps Task A /10 and Task B /20 apart, with a combined /30', () => {
    const r: Record<string, ItemResponse> = {};
    mark(r, task('s3a'), 2);
    const b = task('s3b');
    mark(r, b, 0);
    r[b.items[0].id] = responseForPoints(b, b.items[0].id, 1);
    r[b.items[1].id] = responseForPoints(b, b.items[1].id, 0);
    r[b.items[2].id] = responseForPoints(b, b.items[2].id, 1);
    const s = scoreSet(FORM_A, 3, r);
    expect(s.tasks.map((t) => [t.label, t.score, t.max])).toEqual([
      ['A', 8, 10],
      ['B', 16, 20],
    ]);
    expect([s.score, s.max]).toEqual([24, 30]);
    expect(resultValues([s])).toMatchObject({ ss3: { correct: 24, total: 30 }, ss3a: { correct: 8, total: 10 }, ss3b: { correct: 16, total: 20 } });
  });
});

describe('item scoring rules', () => {
  it('part credit: levels map to marks; values are clamped', () => {
    const b = task('s3b');
    const id = b.items[0].id;
    expect(responseForPoints(b, id, 2).mark).toBe('correct');
    expect(responseForPoints(b, id, 1)).toMatchObject({ mark: 'partial', points: 1, errorCategory: 'short-vowel' });
    expect(responseForPoints(b, id, 0).mark).toBe('incorrect');
    expect(itemPoints(b, { itemId: id, mark: 'partial', points: 7 })).toBe(1);
    expect(itemPoints(b, { itemId: id, mark: 'self-corrected' })).toBe(2);
    expect(itemPoints(b, { itemId: id, mark: 'partial', points: Number.NaN })).toBe(0);
  });

  it('one-point items: correct and self-corrected earn 1; incorrect, not attempted and unscored earn 0', () => {
    const t = task('s4a');
    const id = t.items[0].id;
    expect(itemPoints(t, { itemId: id, mark: 'correct' })).toBe(1);
    expect(itemPoints(t, { itemId: id, mark: 'self-corrected' })).toBe(1);
    expect(itemPoints(t, { itemId: id, mark: 'incorrect' })).toBe(0);
    expect(itemPoints(t, { itemId: id, mark: 'not-attempted' })).toBe(0);
    expect(itemPoints(t, undefined)).toBe(0);
    expect(itemPoints(t, { itemId: id, mark: null })).toBe(0);
  });

  it('unattempted and unscored items: unscored blocks finishing; stopping counts the rest as not attempted', () => {
    const r: Record<string, ItemResponse> = {};
    const t = task('s5a');
    t.items.slice(0, 4).forEach((it) => (r[it.id] = { itemId: it.id, mark: 'correct' }));
    const session = { studentId: 's', date: '2027-01-05', form: FORM_A, skillSets: [5], responses: r, stoppedSets: [] as number[] };
    const open = scoreSet(FORM_A, 5, r);
    expect(open).toMatchObject({ score: 4, complete: false });
    expect(open.tasks[0].unscored).toBe(6);
    expect(finalizeProblems(session).join(' ')).toMatch(/Skill Set 5 .* 16 items not scored/);
    const stopped = scoreSession({ ...session, stoppedSets: [5] })[0];
    expect(stopped).toMatchObject({ score: 4, max: 20, complete: true, stopped: true });
    expect(stopped.tasks[1].counts['not-attempted']).toBe(10);
    expect(finalizeProblems({ ...session, stoppedSets: [5] })).toEqual([]);
  });

  it('finishing needs a student, a date and a skill set', () => {
    expect(finalizeProblems({ studentId: '', date: '', form: FORM_A, skillSets: [], responses: {} })).toEqual(['Choose a student.', 'Enter the assessment date.', 'Include at least one skill set.']);
  });

  it('skill sets not included are not scored or counted', () => {
    const res = scoreSession({ form: FORM_A, skillSets: [1, 13], responses: allCorrect() });
    expect(res.map((r) => r.skillSet)).toEqual([1, 13]);
    expect(overall(res)).toMatchObject({ score: 36, max: 36 });
  });
});

describe('teacher-set levels', () => {
  it('nothing is labelled until the teacher sets levels', () => {
    expect(bandFor(40, { strong: null, developing: null })).toBe('unclassified');
    expect(bandFor(null, { strong: 80, developing: 50 })).toBe('not-assessed');
  });
  it('uses the teacher levels, with per-skill-set overrides', () => {
    const settings = { strong: 80, developing: 50, perSet: { '2': { strong: 90 } } };
    expect(bandFor(85, levelsFor(settings, 1))).toBe('strong');
    expect(bandFor(85, levelsFor(settings, 2))).toBe('developing');
    expect(bandFor(49.9, levelsFor(settings, 1))).toBe('needs');
    expect(bandFor(70, { strong: 75, developing: null })).toBe('developing');
  });
  it('validates levels', () => {
    expect(validLevels({ strong: 50, developing: 80 })).toMatch(/lower/);
    expect(validLevels({ strong: 120, developing: null })).toMatch(/0 to 100/);
    expect(validLevels({ strong: 80, developing: 50 })).toBeNull();
  });
});

describe('error analysis and suggestions', () => {
  const responses = allCorrect();
  const s3a = task('s3a');
  responses[s3a.items[4].id] = { itemId: s3a.items[4].id, mark: 'incorrect', errorCategory: 'short-vowel', response: 'led' };
  responses[s3a.items[8].id] = { itemId: s3a.items[8].id, mark: 'incorrect', errorCategory: 'short-vowel', response: 'hat' };
  const s9 = task('s9a');
  responses[s9.items[0].id] = { itemId: s9.items[0].id, mark: 'incorrect', errorCategory: 'vowel-team' };
  responses[s9.items[2].id] = { itemId: s9.items[2].id, mark: 'incorrect' }; // no category chosen: task default
  responses[s9.items[3].id] = { itemId: s9.items[3].id, mark: 'not-attempted' };
  const session = { form: FORM_A, skillSets: ALL_SETS, responses };

  it('counts error categories and lists examples; not attempted is not an error', () => {
    const e = errorPatterns(session);
    expect(e.map((x) => [x.category, x.count])).toEqual([
      ['short-vowel', 2],
      ['vowel-team', 2],
    ]);
    expect(e[0].examples.map((x) => `${x.display}→${x.response}`)).toEqual(['lid→led', 'hot→hat']);
  });

  it('identifies the patterns with missed items', () => {
    const m = missedPatterns(session);
    expect(m.filter((x) => x.skillSet === 9).map((x) => x.pattern)).toEqual(['ai', 'ee', 'ea']);
    expect(m.find((x) => x.skillSet === 3 && x.pattern === 'short-i')).toMatchObject({ missed: 1, total: 6 });
  });

  it('suggestions explain why and point to library passages; never generated for strong results', () => {
    const passages = BUILT_IN_PASSAGES.map(fromBuiltIn);
    const results = scoreSession(session);
    const withLevels = suggestFocus({ results, levels: () => ({ strong: 95, developing: 60 }), errors: errorPatterns(session), missed: missedPatterns(session), studentGrade: '2', passages });
    expect(withLevels.map((s) => s.skillSet)).toEqual([9, 3]);
    expect(withLevels[0].reasons[0]).toMatch(/17\/20 \(85%\), below your "strong" level of 95%/);
    expect(withLevels[0].reasons.join(' ')).toMatch(/Patterns with missed items: ai \(1 of 2\)/);
    expect(withLevels[1].steps.join(' ')).toMatch(/short-vowel instruction/);
    expect(withLevels[1].passages.length).toBeGreaterThan(0);
    expect(withLevels[1].passages.every((p) => p.phonicsFocus.includes('short-vowels'))).toBe(true);
    const none = suggestFocus({ results: scoreSession({ form: FORM_A, skillSets: ALL_SETS, responses: allCorrect() }), levels: () => ({ strong: 90, developing: 60 }), errors: [], missed: [], passages });
    expect(none).toEqual([]);
    const noLevels = suggestFocus({ results, levels: () => ({ strong: null, developing: null }), errors: [], missed: [], passages });
    expect(noLevels[0].band).toBe('unclassified');
    expect(noLevels[0].reasons[0]).toMatch(/lowest results/);
  });
});
