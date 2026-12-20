// Pure calculation helpers. Kept free of storage/UI dependencies so they can
// be unit tested with known expected results.

import type { FieldValue, ScoreValue } from './types';

export interface FluencyInput {
  seconds: number | null | undefined;
  wordsAttempted: number | null | undefined;
  errors: number | null | undefined;
}

export interface FluencyCalc {
  wcpm: number | null;
  accuracy: number | null;
  wordsCorrect: number | null;
  errors: string[]; // validation problems, empty when valid
}

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Round to a fixed number of decimals without floating point surprises (e.g. 1.005). */
export function round(n: number, decimals = 1): number {
  const f = 10 ** decimals;
  return Math.round((n + Number.EPSILON) * f) / f;
}

/**
 * Words correct per minute = (words attempted - errors) / (seconds / 60)
 * Accuracy = words correct / words attempted * 100
 * Returns nulls (never NaN/Infinity) when inputs are missing or invalid.
 */
export function calculateFluency(input: FluencyInput): FluencyCalc {
  const errors: string[] = [];
  const { seconds, wordsAttempted, errors: errs } = input;

  if (!isNum(seconds)) errors.push('Enter the reading time.');
  else if (seconds <= 0) errors.push('Reading time must be greater than zero.');
  else if (seconds > 3600) errors.push('Reading time looks too long (over 60 minutes).');

  if (!isNum(wordsAttempted)) errors.push('Enter the number of words attempted.');
  else if (wordsAttempted < 0) errors.push('Words attempted cannot be negative.');
  else if (!Number.isInteger(wordsAttempted)) errors.push('Words attempted must be a whole number.');

  if (!isNum(errs)) errors.push('Enter the number of errors (use 0 for none).');
  else if (errs < 0) errors.push('Errors cannot be negative.');
  else if (!Number.isInteger(errs)) errors.push('Errors must be a whole number.');

  if (isNum(wordsAttempted) && isNum(errs) && errs > wordsAttempted) {
    errors.push('Errors cannot be more than words attempted.');
  }

  if (errors.length) return { wcpm: null, accuracy: null, wordsCorrect: null, errors };

  const wa = wordsAttempted as number;
  const er = errs as number;
  const secs = seconds as number;
  const wordsCorrect = wa - er;
  const wcpm = round(wordsCorrect / (secs / 60), 1);
  const accuracy = wa === 0 ? null : round((wordsCorrect / wa) * 100, 1);
  return { wcpm, accuracy, wordsCorrect, errors: [] };
}

/** Words attempted per minute. */
export function wordsPerMinute(wordsAttempted: number | null, seconds: number | null): number | null {
  if (!isNum(wordsAttempted) || !isNum(seconds) || seconds <= 0 || wordsAttempted < 0) return null;
  return round(wordsAttempted / (seconds / 60), 1);
}

/** Parse "m:ss", "mm:ss" or plain seconds into seconds. Returns null when invalid. */
export function parseDuration(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const m = /^(\d{1,3}):([0-5]?\d)$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  return null;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!isNum(seconds) || seconds < 0) return '';
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds - m * 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function isScore(v: FieldValue | undefined): v is ScoreValue {
  return !!v && typeof v === 'object' && 'correct' in v;
}

/** Percentage for a score field; null when either part missing or total is 0. */
export function scorePercent(v: FieldValue | undefined): number | null {
  if (!isScore(v)) return null;
  const { correct, total } = v;
  if (!isNum(correct) || !isNum(total) || total <= 0 || correct < 0 || correct > total) return null;
  return round((correct / total) * 100, 1);
}

export function validateScore(v: ScoreValue): string | null {
  const { correct, total } = v;
  if (correct === null && total === null) return null;
  if (!isNum(correct) || !isNum(total)) return 'Enter both items correct and items given.';
  if (correct < 0 || total < 0) return 'Values cannot be negative.';
  if (total === 0) return 'Items given must be greater than zero.';
  if (correct > total) return 'Items correct cannot be more than items given.';
  return null;
}

/** Whether the latest goal value moved in the direction of the target relative to baseline. */
export function goalDirection(
  baseline: number | null,
  target: number | null,
  latest: number | null,
): 'toward' | 'away' | 'flat' | 'unknown' {
  if (!isNum(baseline) || !isNum(target) || !isNum(latest)) return 'unknown';
  if (target === baseline) return latest === baseline ? 'flat' : 'unknown';
  const wantUp = target > baseline;
  if (latest === baseline) return 'flat';
  return (latest > baseline) === wantUp ? 'toward' : 'away';
}

/** Percent of the distance from baseline to target achieved (clamped 0..100). */
export function goalPercent(baseline: number | null, target: number | null, latest: number | null): number | null {
  if (!isNum(baseline) || !isNum(target) || !isNum(latest) || target === baseline) return null;
  const p = ((latest - baseline) / (target - baseline)) * 100;
  return Math.max(0, Math.min(100, round(p, 0)));
}

export function average(nums: (number | null | undefined)[]): number | null {
  const v = nums.filter(isNum);
  if (!v.length) return null;
  return round(v.reduce((a, b) => a + b, 0) / v.length, 1);
}
