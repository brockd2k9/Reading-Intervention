/**
 * Data model for the Smart Assessment Importer (version 1.1).
 *
 * Assessment structures (ImportTemplate) are stored separately from student results. A finalized
 * result is saved as a normal Assessment (so history, charts, comparisons and reports keep working)
 * with an `imported` block holding the question-level detail and a snapshot of the template as it
 * was when the assessment was graded.
 */

/** A rectangle in page-normalized coordinates (0-1, origin top-left). */
export interface NormBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PageBox extends NormBox {
  page: number; // 0-based page index
}

export type ImportAssessmentType = 'phonics' | 'spelling' | 'comprehension' | 'fluency' | 'vocabulary' | 'math' | 'general' | 'custom';

export type QuestionKind =
  | 'multiple-choice'
  | 'true-false'
  | 'short-text' // typed or short written answer compared with accepted answers
  | 'spelling'
  | 'numeric'
  | 'written' // open response: scored by the teacher (optionally with a rubric)
  | 'item'; // individual item scored correct/incorrect by the teacher (e.g. oral letter-name items)

export type PunctuationRule = 'strict' | 'ignore-trailing' | 'ignore-all';

export interface AnswerKey {
  /** Accepted answers. For multiple choice: option letters (e.g. ["B"]). Empty = no key. */
  accepted: string[];
  caseSensitive?: boolean;
  punctuation?: PunctuationRule;
  /** Numeric questions: allowed difference. */
  tolerance?: number;
  toleranceType?: 'absolute' | 'percent';
  /** Short answers with several required parts ("name three…"): score = matches / required × points. */
  requiredCount?: number;
}

export interface RubricLevel {
  label: string;
  points: number;
}

/** How sure the recognizer is about something it detected in the document. */
export type Certainty = 'high' | 'medium' | 'low';

export interface Detection {
  certainty: Certainty;
  /** Plain-language reasons shown to the teacher, e.g. "Point value not stated; assumed 1". */
  notes: string[];
}

export interface TemplateQuestion {
  id: string;
  sectionId: string;
  /** Task (sub-division of a section, or a multi-part question) this question belongs to. */
  taskId?: string;
  label: string; // "1", "3a", "Q4"
  prompt: string;
  kind: QuestionKind;
  points: number;
  options?: string[]; // multiple-choice option letters, e.g. ["A","B","C","D"]
  optionText?: Record<string, string>;
  answerKey?: AnswerKey;
  rubric?: RubricLevel[];
  /** Where the student's answer appears on the page (for reading completed copies). */
  answerRegion?: PageBox;
  /** Positions of multiple-choice option marks (letter, bubble or box). */
  optionRegions?: Record<string, PageBox>;
  /** Ink level measured in the blank answer region (0-1), used to tell blank from answered. */
  blankInk?: number;
  optionBlankInk?: Record<string, number>;
  detection?: Detection;
}

export interface TemplateTask {
  id: string;
  name: string;
}

export interface TemplateSection {
  id: string;
  name: string;
  /** Maps the section to one of the 13 phonics skill sets (1-13), when applicable. */
  skillSet?: number;
  /** A custom category for sections that do not match the skill sets. */
  category?: string;
  instructions?: string;
  /** Maximum score stated on the document, if any (checked against question points). */
  statedMax?: number;
  tasks: TemplateTask[];
  /** Where a score for this section is written on the form ("Score: __ / 10"). */
  scoreRegion?: PageBox;
  detection?: Detection;
}

export interface ScoringRules {
  /** OCR answers at or above this recognition confidence can be graded automatically. */
  autoAcceptConfidence: number;
  /** Require the teacher to look at every answer read by OCR, even confident ones. */
  reviewAllOcr: boolean;
  /** Allow fractional scores for teacher partial credit. */
  allowPartialCredit: boolean;
  /** How unanswered questions are scored when the blank is certain. */
  unanswered: 'zero' | 'exclude';
  /** Round reported percentages to this many decimals. */
  percentDecimals: number;
}

/** A field recognized in the header of the form (Name, Date, Form, Grade...). */
export interface FormLabel {
  key: 'name' | 'date' | 'form' | 'grade' | 'teacher' | 'score' | 'other';
  label: string;
  region: PageBox; // where the value is written
}

/** Printed text used to line up a completed copy with the blank form. */
export interface LayoutAnchor {
  page: number;
  text: string;
  x: number;
  y: number;
}

export interface ImportTemplate {
  id: string;
  name: string;
  type: ImportAssessmentType;
  /** Version/form of the assessment, e.g. "Form A". Different forms are not assumed equivalent. */
  form: string;
  description?: string;
  scoringInstructions?: string;
  sections: TemplateSection[];
  questions: TemplateQuestion[];
  rules: ScoringRules;
  hasComments: boolean;
  formLabels: FormLabel[];
  /** Layout information from the blank PDF (absent for templates built by hand). */
  layout?: {
    pageCount: number;
    aspects: number[];
    anchors: LayoutAnchor[];
    /** Words of the first page, used to recognize completed copies of this form. */
    fingerprint: string;
    sourceKind: 'text' | 'scan' | 'mixed';
  };
  sourceFileName?: string;
  /** Id of the stored blank PDF (importDocuments table), if the teacher kept it. */
  sourceDocumentId?: string;
  /** Id of the linked AssessmentTemplate that stores section scores in assessment history. */
  linkedTemplateId: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface StoredDocument {
  id: string;
  kind: 'template-source' | 'student-source';
  templateId?: string;
  assessmentId?: string;
  fileName: string;
  size: number;
  mime: string;
  data: Blob;
  createdAt: string;
}

// ---------------------------------------------------------------- grading

/** How an answer was obtained. */
export type ResponseSource = 'text-layer' | 'form-field' | 'ocr' | 'mark-detection' | 'teacher' | 'none';

/**
 * Review state of one graded item.
 * - auto:      graded automatically from reliable data (typed text, form field, confident OCR)
 * - confirmed: proposed result accepted or corrected by the teacher
 * - manual:    scored or entered by the teacher
 * - uncertain: needs the teacher before the assessment can be finalized
 * - excluded:  skipped by the teacher; not counted in totals
 */
export type ReviewStatus = 'auto' | 'confirmed' | 'manual' | 'uncertain' | 'excluded';

export type Outcome = 'correct' | 'incorrect' | 'partial' | 'unanswered' | 'ungraded';

export interface GradedItem {
  questionId: string;
  // Snapshot of the question at grading time (history must not change if the template is edited).
  label: string;
  prompt: string;
  kind: QuestionKind;
  sectionId: string;
  taskId?: string;
  points: number;
  expected: string[]; // accepted answers (empty when there is no key)
  // Recognition
  source: ResponseSource;
  recognized: string | null; // what was read from the document
  confidence: number | null; // recognition estimate 0-100 (not proof of correctness)
  response: string | null; // the answer used for grading (teacher corrections replace recognized)
  blank: boolean;
  // Scoring
  outcome: Outcome;
  score: number | null; // null = not scored yet
  status: ReviewStatus;
  corrected: boolean; // teacher changed the recognized answer or the proposed score
  wasUncertain: boolean; // was flagged before the teacher resolved it
  reasons: string[]; // why it was flagged or how it was scored
  note?: string;
  /** Small image of the answer area (data URL) shown during review; not stored after finalizing unless kept. */
  crop?: string;
}

export interface SectionResult {
  sectionId: string;
  name: string;
  skillSet?: number;
  category?: string;
  score: number;
  max: number;
  percent: number | null;
  correct: number;
  incorrect: number;
  partial: number;
  unanswered: number;
  excluded: number;
}

export interface TaskResult {
  taskId: string;
  sectionId: string;
  name: string;
  score: number;
  max: number;
  percent: number | null;
}

export interface Totals {
  score: number;
  max: number;
  percent: number | null;
  correct: number;
  incorrect: number;
  partial: number;
  unanswered: number;
  excluded: number;
  ungraded: number;
  partialCredit: number; // points earned through partial credit
}

export interface ImportedDetails {
  importTemplateId: string;
  templateName: string;
  templateType: ImportAssessmentType;
  form: string;
  sourceFileName?: string;
  sourceKind: 'text' | 'scan' | 'form' | 'image' | 'manual' | 'mixed';
  sourceDocumentId?: string;
  items: GradedItem[];
  sections: SectionResult[];
  tasks: TaskResult[];
  totals: Totals;
  review: { auto: number; confirmed: number; manual: number; corrected: number; uncertainResolved: number; excluded: number };
  /** Score written on the document by a teacher, if one was read (for reference only). */
  documentScore?: { text: string; confidence: number | null };
  comments?: string;
  rules: ScoringRules;
  gradedAt: string;
  /** Set when the teacher adjusted scores after saving. */
  adjustedAt?: string;
}
