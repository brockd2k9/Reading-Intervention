import type { PassageGrade, PassageLength } from './types';

/** Word-count range expected for built-in passages of each grade (checked by tests). */
export const GRADE_WORD_RANGE: Record<PassageGrade, [number, number]> = {
  K: [25, 70],
  '1': [40, 110],
  '2': [100, 200],
  '3': [150, 260],
  '4': [200, 320],
  '5': [240, 360],
  '6': [260, 400],
};

/** Short / medium / long are relative to the grade: up to the first number is short, up to the second medium. */
export const LENGTH_BANDS: Record<PassageGrade, [number, number]> = {
  K: [40, 55],
  '1': [65, 85],
  '2': [130, 165],
  '3': [185, 225],
  '4': [240, 280],
  '5': [280, 320],
  '6': [300, 345],
};

export function lengthClass(grade: PassageGrade, words: number): PassageLength {
  const [s, m] = LENGTH_BANDS[grade];
  return words <= s ? 'short' : words <= m ? 'medium' : 'long';
}
