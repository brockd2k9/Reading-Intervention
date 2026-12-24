/**
 * Data model for the Fluency Passage Library (version 1.2).
 *
 * Built-in passages live in code (src/lib/fluency/passages/) so they can be corrected in later
 * versions without touching teacher data. Teacher-made passages, favorites, practice attempts and
 * assignments are stored in IndexedDB and included in backups. Formal fluency assessments are saved
 * as normal Assessment records (category 'fluency') so history, charts and the 1.0 reports keep
 * working; the passage and word-level detail sit in `assessment.fluency.details`.
 */

import type { BaseRecord } from '../types';

export type PassageGrade = 'K' | '1' | '2' | '3' | '4' | '5' | '6';
export const PASSAGE_GRADES: PassageGrade[] = ['K', '1', '2', '3', '4', '5', '6'];

export type Difficulty = 'beginning' | 'developing' | 'intermediate' | 'advanced';
export const DIFFICULTIES: Difficulty[] = ['beginning', 'developing', 'intermediate', 'advanced'];

export type Genre = 'fiction' | 'nonfiction' | 'informational' | 'narrative';
export const GENRES: Genre[] = ['fiction', 'nonfiction', 'informational', 'narrative'];

export type Topic =
  | 'animals'
  | 'science'
  | 'nature'
  | 'history'
  | 'sports'
  | 'space'
  | 'community'
  | 'weather'
  | 'school'
  | 'family'
  | 'transportation'
  | 'agriculture'
  | 'environment'
  | 'everyday';
export const TOPICS: Topic[] = [
  'animals',
  'science',
  'nature',
  'history',
  'sports',
  'space',
  'community',
  'weather',
  'school',
  'family',
  'transportation',
  'agriculture',
  'environment',
  'everyday',
];
/** Topics with their own filter; the rest are found under "Other". */
export const FILTER_TOPICS: Topic[] = ['animals', 'science', 'nature', 'history', 'sports', 'space', 'community', 'weather', 'school'];

export type PhonicsFocus =
  | 'short-vowels'
  | 'long-vowels'
  | 'blends'
  | 'digraphs'
  | 'silent-e'
  | 'r-controlled'
  | 'vowel-teams'
  | 'diphthongs'
  | 'multisyllabic'
  | 'general';
export const PHONICS_FOCI: PhonicsFocus[] = [
  'short-vowels',
  'long-vowels',
  'blends',
  'digraphs',
  'silent-e',
  'r-controlled',
  'vowel-teams',
  'diphthongs',
  'multisyllabic',
  'general',
];

export type PassageLength = 'short' | 'medium' | 'long';

export type QuestionKind = 'mc' | 'tf' | 'short' | 'open';

export interface PassageQuestion {
  id: string;
  kind: QuestionKind;
  prompt: string;
  /** Multiple choice options (mc only). */
  options?: string[];
  /** Answer key: the correct option text (mc), 'true' / 'false' (tf), or a model answer (short/open, for the teacher). */
  answer?: string;
}

/** Fields an author writes. The word count is generated from the text by the counting engine. */
export interface PassageSource {
  id: string;
  title: string;
  /** Paragraphs separated by a blank line. */
  text: string;
  grade: PassageGrade;
  difficulty: Difficulty;
  genre: Genre;
  /** Optional finer description shown on the detail screen, e.g. "Biography-style informational". */
  style?: string;
  topic: Topic;
  phonicsFocus: PhonicsFocus[];
  vocabulary: string[];
  questions: PassageQuestion[];
}

export interface BuiltInPassage extends PassageSource {
  /** Verified by tests/fluency/passages.test.ts against countWords(text). */
  wordCount: number;
  created: string; // YYYY-MM-DD
  contentVersion: number;
}

export type CustomPassageSource = 'typed' | 'txt' | 'pdf';

export interface CustomPassage extends PassageSource {
  createdAt: string;
  updatedAt: string;
  teacherNotes?: string;
  source: CustomPassageSource;
  isSample?: boolean;
}

/** What screens work with: built-in or custom, with computed fields. */
export interface Passage extends PassageSource {
  wordCount: number;
  builtIn: boolean;
  created: string;
  contentVersion: number;
  teacherNotes?: string;
  source?: CustomPassageSource;
  length: PassageLength;
}

// ---------- scoring ----------

export type ErrorType = 'substitution' | 'omission' | 'insertion' | 'mispronunciation' | 'hesitation' | 'repetition' | 'teacher-supplied';
export const ERROR_TYPES: ErrorType[] = ['substitution', 'omission', 'mispronunciation', 'hesitation', 'teacher-supplied', 'repetition', 'insertion'];

/**
 * One mark on a word. Insertions belong to the gap after `wordIndex` (an extra word the student
 * added there); every other type belongs to the word itself. A word holds at most one word mark.
 */
export interface WordMark {
  wordIndex: number;
  type: ErrorType;
  /** The student corrected themselves. Never counted as an error unless the rules say so. */
  selfCorrected?: boolean;
  /** What the student said, optional. */
  said?: string;
}

export interface ScoringRules {
  /** Which error types count against words correct. */
  counted: Record<ErrorType, boolean>;
  /** Count self-corrected words as errors (off in most protocols). */
  countSelfCorrections: boolean;
  /** A short name shown in results, e.g. "Default rules". */
  name: string;
}

export interface FluencyScore {
  totalWords: number;
  wordsAttempted: number;
  countedErrors: number;
  /** Marks that do not count under the rules (e.g. repetitions), self-corrections excluded. */
  uncountedMarks: number;
  selfCorrections: number;
  wordsCorrect: number;
  elapsedSeconds: number;
  wcpm: number | null;
  accuracy: number | null;
  byType: Record<ErrorType, number>;
  /** Marks after the last word read; ignored in scoring. */
  ignoredMarks: number;
  finishedPassage: boolean;
  warnings: string[];
}

// ---------- stored records ----------

export type AssessmentPurpose = 'progress-monitoring' | 'benchmark' | 'diagnostic' | 'other';

export interface ComprehensionResponse {
  questionId: string;
  response: string;
  /** 1 correct, 0 incorrect, null not scored yet. Partial credit allowed for teacher-scored items. */
  score: number | null;
  auto: boolean;
}

export interface ComprehensionResult {
  responses: ComprehensionResponse[];
  scored: number;
  correct: number;
  /** Teacher-scored items still blank. */
  unscored: number;
}

/** Detail kept with a formal fluency assessment (assessment.fluency.details). */
export interface FluencyDetails {
  passageId: string;
  passageTitle: string;
  passageGrade: PassageGrade;
  passageDifficulty: Difficulty;
  passageWordCount: number;
  passageBuiltIn: boolean;
  contentVersion: number;
  /** The passage text as read, so marks stay aligned even if a custom passage is edited or deleted later. */
  passageText: string;
  purpose: AssessmentPurpose;
  plannedSeconds: number;
  elapsedSeconds: number;
  lastWordIndex: number; // -1 when no word was read
  marks: WordMark[];
  rules: ScoringRules;
  score: FluencyScore;
  comprehension?: ComprehensionResult;
  incomplete?: boolean;
}

export interface PracticeAttempt {
  id: string;
  studentId: string;
  passageId: string;
  passageTitle: string;
  passageText: string;
  assignmentId?: string;
  attemptNumber: number;
  date: string;
  plannedSeconds: number;
  elapsedSeconds: number;
  lastWordIndex: number;
  marks: WordMark[];
  rules: ScoringRules;
  score: FluencyScore;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export type AssignmentKind = 'practice' | 'assessment';

export interface PassageAssignment {
  id: string;
  studentId: string;
  passageId: string;
  passageTitle: string;
  kind: AssignmentKind;
  /** Practice: number of readings to complete. */
  targetReadings: number;
  assignedDate: string;
  status: 'active' | 'complete';
  completedDate?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface PassageFavorite {
  passageId: string;
  createdAt: string;
}

/** A teacher-named group of passages (version 1.4), e.g. "Warm-up reads". Built-in and custom passages can be mixed. */
export interface PassageCollection extends BaseRecord {
  name: string;
  /** Passage ids in the order the teacher added them. */
  passageIds: string[];
}
