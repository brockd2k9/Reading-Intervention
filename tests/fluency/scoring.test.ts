import { describe, expect, it } from 'vitest';
import { calculateFluency } from '../../src/lib/calc';
import { DEFAULT_RULES, RULE_PRESETS, fmtSeconds, gradeComprehension, normalizeRules, scoreReading, setMark, wordMark } from '../../src/lib/fluency/scoring';
import { ReadingTimer, validDuration } from '../../src/lib/fluency/timer';
import type { WordMark } from '../../src/lib/fluency/types';

const m = (wordIndex: number, type: WordMark['type'], selfCorrected = false): WordMark => ({ wordIndex, type, selfCorrected });

describe('words attempted versus passage length', () => {
  it('counts words up to the last word reached, not the whole passage', () => {
    const s = scoreReading({ totalWords: 180, lastWordIndex: 89, marks: [], elapsedSeconds: 60 });
    expect(s.totalWords).toBe(180);
    expect(s.wordsAttempted).toBe(90);
    expect(s.finishedPassage).toBe(false);
  });

  it('never counts more attempted words than the passage has', () => {
    const s = scoreReading({ totalWords: 50, lastWordIndex: 80, marks: [], elapsedSeconds: 40 });
    expect(s.wordsAttempted).toBe(50);
    expect(s.finishedPassage).toBe(true);
  });
});

describe('WCPM and accuracy', () => {
  it('standard 60-second reading: WCPM = words attempted - errors', () => {
    const s = scoreReading({ totalWords: 200, lastWordIndex: 99, marks: [m(3, 'substitution'), m(10, 'omission'), m(40, 'mispronunciation'), m(41, 'hesitation'), m(77, 'teacher-supplied')], elapsedSeconds: 60, plannedSeconds: 60 });
    expect(s.wordsAttempted).toBe(100);
    expect(s.countedErrors).toBe(5);
    expect(s.wordsCorrect).toBe(95);
    expect(s.wcpm).toBe(95);
    expect(s.accuracy).toBe(95);
  });

  it('uses actual elapsed time for custom durations and early finishes', () => {
    // 90 seconds: 120 attempted, 6 errors -> 114 / 1.5 = 76
    const a = scoreReading({ totalWords: 300, lastWordIndex: 119, marks: [0, 1, 2, 3, 4, 5].map((i) => m(i * 10, 'substitution')), elapsedSeconds: 90, plannedSeconds: 90 });
    expect(a.wcpm).toBe(76);
    expect(a.accuracy).toBe(95);
    // finished a 60-word passage in 45 s with 2 errors -> 58 / 0.75 = 77.3
    const b = scoreReading({ totalWords: 60, lastWordIndex: 59, marks: [m(5, 'omission'), m(9, 'substitution')], elapsedSeconds: 45, plannedSeconds: 60 });
    expect(b.wcpm).toBe(77.3);
    expect(b.finishedPassage).toBe(true);
    expect(b.warnings.join(' ')).not.toMatch(/stopped before/);
    // 30 seconds: 40 attempted, 1 error -> 78 WCPM
    expect(scoreReading({ totalWords: 100, lastWordIndex: 39, marks: [m(1, 'omission')], elapsedSeconds: 30 }).wcpm).toBe(78);
    // 120 seconds: 150 attempted, 10 errors -> 70
    expect(scoreReading({ totalWords: 300, lastWordIndex: 149, marks: Array.from({ length: 10 }, (_, i) => m(i, 'substitution')), elapsedSeconds: 120 }).wcpm).toBe(70);
  });

  it('matches the 1.0 fluency calculator exactly', () => {
    for (const [attempted, errors, secs] of [
      [50, 4, 60],
      [100, 10, 90],
      [87, 5, 75],
      [33, 0, 47.3],
    ]) {
      const s = scoreReading({ totalWords: 400, lastWordIndex: attempted - 1, marks: Array.from({ length: errors }, (_, i) => m(i, 'substitution')), elapsedSeconds: secs });
      const c = calculateFluency({ seconds: secs, wordsAttempted: attempted, errors });
      expect(s.wcpm).toBe(c.wcpm);
      expect(s.accuracy).toBe(c.accuracy);
    }
  });

  it('warns when a reading stopped before the time was up without finishing', () => {
    const s = scoreReading({ totalWords: 200, lastWordIndex: 30, marks: [], elapsedSeconds: 20, plannedSeconds: 60 });
    expect(s.wcpm).toBe(93);
    expect(s.warnings.join(' ')).toMatch(/stopped before the time was up/);
  });
});

describe('zero-word and incomplete readings never divide by zero', () => {
  it('no words read', () => {
    const s = scoreReading({ totalWords: 100, lastWordIndex: -1, marks: [m(0, 'omission')], elapsedSeconds: 60 });
    expect(s.wordsAttempted).toBe(0);
    expect(s.wcpm).toBe(0);
    expect(s.accuracy).toBeNull();
    expect(s.ignoredMarks).toBe(1);
    expect(s.warnings.join(' ')).toMatch(/No words were marked/);
  });

  it('no time recorded', () => {
    const s = scoreReading({ totalWords: 100, lastWordIndex: 9, marks: [], elapsedSeconds: 0 });
    expect(s.wcpm).toBeNull();
    expect(s.accuracy).toBe(100);
  });

  it('bad inputs are safe', () => {
    const s = scoreReading({ totalWords: NaN, lastWordIndex: NaN, marks: [], elapsedSeconds: -5 });
    expect(s).toMatchObject({ wordsAttempted: 0, wcpm: null, accuracy: null });
    for (const v of [s.wcpm, s.accuracy, s.wordsCorrect]) if (v !== null) expect(Number.isFinite(v)).toBe(true);
  });

  it('errors are capped at words attempted', () => {
    const s = scoreReading({ totalWords: 10, lastWordIndex: 1, marks: [m(0, 'substitution'), m(1, 'omission'), m(1, 'insertion')], elapsedSeconds: 10, rules: RULE_PRESETS[1] });
    expect(s.countedErrors).toBe(2);
    expect(s.wordsCorrect).toBe(0);
    expect(s.accuracy).toBe(0);
  });
});

describe('error counting and self-corrections', () => {
  const marks = [m(0, 'substitution'), m(1, 'omission'), m(2, 'insertion'), m(3, 'repetition'), m(4, 'mispronunciation', true), m(5, 'hesitation'), m(6, 'teacher-supplied')];

  it('default rules: insertions and repetitions recorded but not counted; self-corrections not errors', () => {
    const s = scoreReading({ totalWords: 20, lastWordIndex: 19, marks, elapsedSeconds: 60 });
    expect(s.countedErrors).toBe(4);
    expect(s.uncountedMarks).toBe(2);
    expect(s.selfCorrections).toBe(1);
    expect(s.wordsCorrect).toBe(16);
    expect(s.byType.mispronunciation).toBe(0); // self-corrected, recorded separately
    expect(s.byType.insertion).toBe(1);
  });

  it('configurable rules for other protocols', () => {
    expect(scoreReading({ totalWords: 20, lastWordIndex: 19, marks, elapsedSeconds: 60, rules: RULE_PRESETS[1] }).countedErrors).toBe(5);
    expect(scoreReading({ totalWords: 20, lastWordIndex: 19, marks, elapsedSeconds: 60, rules: RULE_PRESETS[2] }).countedErrors).toBe(6);
    const strict = normalizeRules({ name: 'SC counted', counted: { ...DEFAULT_RULES.counted }, countSelfCorrections: true });
    expect(scoreReading({ totalWords: 20, lastWordIndex: 19, marks, elapsedSeconds: 60, rules: strict }).countedErrors).toBe(5);
    const noHes = normalizeRules({ counted: { ...DEFAULT_RULES.counted, hesitation: false } });
    expect(scoreReading({ totalWords: 20, lastWordIndex: 19, marks, elapsedSeconds: 60, rules: noHes }).countedErrors).toBe(3);
  });

  it('marks after the last word read are ignored', () => {
    const s = scoreReading({ totalWords: 20, lastWordIndex: 2, marks, elapsedSeconds: 60 });
    expect(s.wordsAttempted).toBe(3);
    expect(s.countedErrors).toBe(2);
    expect(s.ignoredMarks).toBe(4);
  });

  it('one mark per word, insertions kept separately, undo by clearing', () => {
    let list: WordMark[] = [];
    list = setMark(list, m(4, 'substitution'), 4);
    list = setMark(list, m(4, 'omission'), 4);
    expect(list).toHaveLength(1);
    expect(wordMark(list, 4)?.type).toBe('omission');
    list = setMark(list, m(4, 'insertion'), 4, true);
    expect(list).toHaveLength(2);
    list = setMark(list, null, 4);
    expect(list).toEqual([m(4, 'insertion')]);
  });
});

describe('timer', () => {
  it('counts actual elapsed time with pause and stops at the planned time', () => {
    let now = 0;
    const t = new ReadingTimer(60, () => now);
    t.start();
    now = 20_000;
    expect(t.elapsed()).toBe(20);
    t.pause();
    now = 50_000; // paused time does not count
    expect(t.elapsed()).toBe(20);
    t.start();
    now = 89_000; // 20 s + 39 s since resuming
    expect(t.remaining()).toBe(1);
    expect(t.tick()).toBe(false);
    now = 91_500; // late tick (busy tab): still exactly 60
    expect(t.tick()).toBe(true);
    expect(t.timeUp).toBe(true);
    expect(t.elapsed()).toBe(60);
    expect(t.state).toBe('finished');
  });

  it('finishing early keeps the real elapsed time', () => {
    let now = 1000;
    const t = new ReadingTimer(90, () => now);
    t.start();
    now = 48_300;
    expect(t.finish()).toBeCloseTo(47.3, 5);
    now = 99_000;
    expect(t.elapsed()).toBeCloseTo(47.3, 5);
    expect(t.timeUp).toBe(false);
  });

  it('custom durations', () => {
    expect(validDuration(45)).toBe(true);
    expect(validDuration(5)).toBe(false);
    expect(validDuration(601)).toBe(false);
    let now = 0;
    const t = new ReadingTimer(45, () => now);
    t.start();
    now = 45_000;
    expect(t.tick()).toBe(true);
    expect(t.elapsed()).toBe(45);
  });

  it('formats times', () => {
    expect(fmtSeconds(65)).toBe('1:05');
    expect(fmtSeconds(47.3)).toBe('0:47.3');
    expect(fmtSeconds(120)).toBe('2:00');
  });
});

describe('comprehension questions', () => {
  const qs = [
    { id: 'q1', kind: 'mc' as const, prompt: 'p', options: ['Red', 'Blue', 'Green'], answer: 'Blue' },
    { id: 'q2', kind: 'tf' as const, prompt: 'p', answer: 'false' },
    { id: 'q3', kind: 'short' as const, prompt: 'p', answer: 'model' },
    { id: 'q4', kind: 'open' as const, prompt: 'p' },
  ];
  it('auto-grades objective questions and leaves written answers for the teacher', () => {
    const r = gradeComprehension(qs, [
      { questionId: 'q1', response: 'blue', score: null, auto: false },
      { questionId: 'q2', response: 'true', score: null, auto: false },
      { questionId: 'q3', response: 'something', score: null, auto: false },
    ]);
    expect(r.responses.map((x) => x.score)).toEqual([1, 0, null, null]);
    expect(r.scored).toBe(2);
    expect(r.correct).toBe(1);
    expect(r.unscored).toBe(1);
  });
  it('keeps a teacher override and teacher scores, including partial credit', () => {
    const r = gradeComprehension(qs, [
      { questionId: 'q1', response: 'Red', score: 1, auto: false },
      { questionId: 'q3', response: 'something', score: 0.5, auto: false },
    ]);
    expect(r.responses[0].score).toBe(1);
    expect(r.correct).toBe(1.5);
  });
});
