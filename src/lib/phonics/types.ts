/**
 * Quick Phonics Assessment (version 1.3).
 *
 * An individual, teacher-administered phonics check organized by the same 13 skill sets that the
 * Assessment Importer (1.1) uses (see importer/skillSets.ts). All items are original to this
 * application. The structure (skill sets, tasks and maximum scores) is a record-keeping format;
 * the items are not standardized, normed or validated against any published assessment.
 */
import type { BaseRecord, ID } from '../types';

/** What the student is shown for an item. */
export type ItemKind = 'letter' | 'sound' | 'word' | 'made-up' | 'spelling';

/** How the teacher scored an item. "partial" is only used by tasks with part-credit scoring. */
export type ItemMark = 'correct' | 'incorrect' | 'not-attempted' | 'self-corrected' | 'partial';

export type ErrorCategory =
  | 'letter-confusion'
  | 'letter-sound'
  | 'short-vowel'
  | 'long-vowel'
  | 'digraph'
  | 'blend'
  | 'silent-e'
  | 'r-controlled'
  | 'advanced-consonant'
  | 'vowel-team'
  | 'affix'
  | 'syllable-division'
  | 'other';

export interface PhonicsItem {
  /** Unique within its form, e.g. "s3a-4". Stable: results refer to items by id. */
  id: string;
  /** What the student sees (a letter, a word). For spelling items this is the word the teacher says. */
  display: string;
  /** The response the teacher listens for. */
  expected: string;
  /** Skill Set 2 only: counted in the consonant (/21) or vowel (/5) subtotal. */
  group?: 'consonant' | 'vowel';
  /** The spelling pattern the item checks (e.g. "ai", "sh", "short i"), used in error analysis. */
  pattern?: string;
  /** Spelling items: a sentence the teacher reads with the word. */
  sentence?: string;
}

/**
 * How a task is scored. Tasks do not all score the same way:
 *  - "item": each item is right or wrong (1 point);
 *  - "parts": each item is worth several points and the teacher chooses a level (part credit).
 */
export type TaskScoring =
  | { method: 'item' }
  | { method: 'parts'; pointsPerItem: number; levels: { points: number; label: string }[] };

export interface PhonicsTask {
  /** e.g. "s3a" (skill set 3, task A). Stable across forms so results can be compared by task. */
  id: string;
  skillSet: number;
  label: string; // "A", "B"
  title: string;
  /** Directions for the teacher (shown only on the teacher screen). */
  directions: string;
  kind: ItemKind;
  scoring: TaskScoring;
  /** The error category offered first when an item is marked incorrect. */
  defaultError: ErrorCategory;
  /** How the student display shows the task by default. */
  view: 'single' | 'list';
  items: PhonicsItem[];
}

export interface PhonicsForm {
  id: string;
  name: string; // "Form A"
  version: string; // "1.3" for built-in forms; teacher forms count up on each edit
  builtIn: boolean;
  description?: string;
  /** Teacher forms: the form they were copied from. */
  basedOn?: string;
  tasks: PhonicsTask[];
}

/** A teacher-made form (stored). Built-in forms live in code and are never changed. */
export interface CustomPhonicsForm extends PhonicsForm, BaseRecord {
  builtIn: false;
}

/** A saved choice of skill sets, e.g. "Beginning Phonics Assessment". */
export interface PhonicsConfig {
  id: string;
  name: string;
  description?: string;
  skillSets: number[];
  /** Form to use by default (optional). */
  formId?: string;
  builtIn: boolean;
}
export interface CustomPhonicsConfig extends PhonicsConfig, BaseRecord {
  builtIn: false;
}

export interface ItemResponse {
  itemId: string;
  mark: ItemMark | null;
  /** Points for part-credit tasks. Ignored for "item" tasks (derived from the mark). */
  points?: number | null;
  /** What the student said or wrote, if the teacher typed it. */
  response?: string;
  errorCategory?: ErrorCategory;
  note?: string;
}

export type AssessmentMode = 'full' | 'single' | 'selected';

/** Where the student display is (shared with a second window). */
export interface DisplayState {
  taskId: string;
  itemIndex: number;
  view: 'single' | 'list';
  /** Hide the material (between tasks or while the teacher talks). */
  blank: boolean;
  fontSize: number;
}

/** Everything needed to score and display an assessment. */
export interface PhonicsSessionData {
  studentId: ID;
  date: string;
  mode: AssessmentMode;
  /** Skill sets included in this assessment, in order. */
  skillSets: number[];
  configId?: string;
  configName?: string;
  /** A copy of the form as it was used, so later edits to a teacher form never change results. */
  form: PhonicsForm;
  responses: Record<string, ItemResponse>;
  /** Skill sets the teacher stopped early; unscored items count as not attempted. */
  stoppedSets?: number[];
  setNotes: Record<string, string>;
  notes?: string;
}

/** An unfinished assessment. Never part of formal history. */
export interface PhonicsDraft extends PhonicsSessionData, BaseRecord {
  /** Set when an existing result is being edited; finishing updates that result only. */
  editingAssessmentId?: ID;
  current: { taskId: string; itemIndex: number };
  display: DisplayState;
  pausedAt?: string;
}

// ---------- Results ----------

export interface TaskResult {
  taskId: string;
  skillSet: number;
  label: string;
  title: string;
  score: number;
  max: number;
  percent: number | null;
  counts: Record<ItemMark, number>;
  unscored: number;
}

export interface SkillSetResult {
  skillSet: number;
  name: string;
  score: number;
  max: number;
  percent: number | null;
  tasks: TaskResult[];
  /** Skill Set 2 only. */
  consonants?: { score: number; max: number };
  vowels?: { score: number; max: number };
  complete: boolean;
  stopped: boolean;
}

export interface QuickPhonicsDetails extends PhonicsSessionData {
  /** Computed at save time (recomputed on display from the responses). */
  results: SkillSetResult[];
}
