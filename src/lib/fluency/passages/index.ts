/**
 * The built-in Fluency Passage Library: 100 original passages written for Reading Intervention
 * Manager. They are not standardized, norm-referenced or equated for difficulty.
 */
import type { BuiltInPassage, PassageSource } from '../types';
import { WORD_COUNTS } from './counts';
import { GRADE_K1 } from './grade-k1';
import { GRADE_2 } from './grade-2';
import { GRADE_3 } from './grade-3';
import { GRADE_4 } from './grade-4';
import { GRADE_5 } from './grade-5';
import { GRADE_6 } from './grade-6';

export const LIBRARY_CREATED = '2026-12-24';
export const LIBRARY_CONTENT_VERSION = 1;

export const PASSAGE_SOURCES: PassageSource[] = [...GRADE_K1, ...GRADE_2, ...GRADE_3, ...GRADE_4, ...GRADE_5, ...GRADE_6];

export const BUILT_IN_PASSAGES: BuiltInPassage[] = PASSAGE_SOURCES.map((p) => ({
  ...p,
  wordCount: WORD_COUNTS[p.id] ?? 0,
  created: LIBRARY_CREATED,
  contentVersion: LIBRARY_CONTENT_VERSION,
}));
