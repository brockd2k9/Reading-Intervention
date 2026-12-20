import { describe, expect, it } from 'vitest';
import { calculateFluency, formatDuration, goalDirection, goalPercent, parseDuration, round, scorePercent, validateScore, wordsPerMinute, average } from '../src/lib/calc';

describe('calculateFluency', () => {
  it('computes WCPM and accuracy for a one-minute read', () => {
    // 50 attempted, 4 errors, 60 s -> 46 WCPM, 92% accuracy
    expect(calculateFluency({ seconds: 60, wordsAttempted: 50, errors: 4 })).toEqual({ wcpm: 46, accuracy: 92, wordsCorrect: 46, errors: [] });
  });
  it('scales by reading time', () => {
    // 100 attempted, 10 errors in 90 s -> 90 / 1.5 = 60 WCPM, 90% accuracy
    const r = calculateFluency({ seconds: 90, wordsAttempted: 100, errors: 10 });
    expect(r.wcpm).toBe(60);
    expect(r.accuracy).toBe(90);
  });
  it('rounds to one decimal', () => {
    // 87 attempted, 5 errors, 75 s -> 82 / 1.25 = 65.6 ; accuracy 82/87 = 94.2528 -> 94.3
    const r = calculateFluency({ seconds: 75, wordsAttempted: 87, errors: 5 });
    expect(r.wcpm).toBe(65.6);
    expect(r.accuracy).toBe(94.3);
  });
  it('handles zero words attempted without dividing by zero', () => {
    const r = calculateFluency({ seconds: 60, wordsAttempted: 0, errors: 0 });
    expect(r.wcpm).toBe(0);
    expect(r.accuracy).toBeNull();
    expect(r.errors).toEqual([]);
  });
  it('rejects zero, negative and missing time', () => {
    expect(calculateFluency({ seconds: 0, wordsAttempted: 10, errors: 0 }).wcpm).toBeNull();
    expect(calculateFluency({ seconds: -5, wordsAttempted: 10, errors: 0 }).errors.length).toBeGreaterThan(0);
    expect(calculateFluency({ seconds: null, wordsAttempted: 10, errors: 0 }).errors).toContain('Enter the reading time.');
  });
  it('rejects errors greater than words attempted, negatives, fractions and NaN', () => {
    expect(calculateFluency({ seconds: 60, wordsAttempted: 10, errors: 11 }).errors).toContain('Errors cannot be more than words attempted.');
    expect(calculateFluency({ seconds: 60, wordsAttempted: -1, errors: 0 }).wcpm).toBeNull();
    expect(calculateFluency({ seconds: 60, wordsAttempted: 10.5, errors: 0 }).wcpm).toBeNull();
    expect(calculateFluency({ seconds: 60, wordsAttempted: NaN, errors: 0 }).wcpm).toBeNull();
    expect(calculateFluency({ seconds: 60, wordsAttempted: 10, errors: undefined }).wcpm).toBeNull();
  });
  it('all errors gives 0 WCPM and 0% accuracy', () => {
    const r = calculateFluency({ seconds: 60, wordsAttempted: 12, errors: 12 });
    expect(r.wcpm).toBe(0);
    expect(r.accuracy).toBe(0);
  });
});

describe('helpers', () => {
  it('wordsPerMinute', () => {
    expect(wordsPerMinute(50, 60)).toBe(50);
    expect(wordsPerMinute(45, 30)).toBe(90);
    expect(wordsPerMinute(45, 0)).toBeNull();
  });
  it('parseDuration / formatDuration', () => {
    expect(parseDuration('1:30')).toBe(90);
    expect(parseDuration('0:59')).toBe(59);
    expect(parseDuration('75')).toBe(75);
    expect(parseDuration('1:75')).toBeNull();
    expect(parseDuration('abc')).toBeNull();
    expect(parseDuration('')).toBeNull();
    expect(formatDuration(90)).toBe('1:30');
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(null)).toBe('');
  });
  it('round avoids floating point errors', () => {
    expect(round(1.005, 2)).toBe(1.01);
    expect(round(65.55, 1)).toBe(65.6);
  });
  it('scorePercent and validateScore', () => {
    expect(scorePercent({ correct: 18, total: 26 })).toBe(69.2);
    expect(scorePercent({ correct: 5, total: 0 })).toBeNull();
    expect(scorePercent({ correct: 6, total: 5 })).toBeNull();
    expect(scorePercent({ correct: null, total: 10 })).toBeNull();
    expect(validateScore({ correct: null, total: null })).toBeNull();
    expect(validateScore({ correct: 6, total: 5 })).toMatch(/cannot be more/);
    expect(validateScore({ correct: 3, total: null })).toMatch(/both/);
    expect(validateScore({ correct: 0, total: 0 })).toMatch(/greater than zero/);
  });
  it('goal direction and percent', () => {
    expect(goalDirection(20, 45, 30)).toBe('toward');
    expect(goalDirection(20, 45, 15)).toBe('away');
    expect(goalDirection(10, 2, 5)).toBe('toward'); // decreasing goal, e.g. errors
    expect(goalDirection(20, 45, 20)).toBe('flat');
    expect(goalDirection(20, 45, null)).toBe('unknown');
    expect(goalPercent(20, 45, 32.5)).toBe(50);
    expect(goalPercent(20, 45, 60)).toBe(100);
    expect(goalPercent(20, 45, 10)).toBe(0);
    expect(goalPercent(20, 20, 30)).toBeNull();
  });
  it('average ignores missing values', () => {
    expect(average([10, null, 20, undefined])).toBe(15);
    expect(average([])).toBeNull();
  });
});
