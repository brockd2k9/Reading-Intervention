import type { ImportedDetails } from './importer/types';

// Core domain model for Reading Intervention Manager.
// All records are stored locally in IndexedDB. Every record may carry
// `isSample: true` when it belongs to the fictional demonstration dataset.

export type ID = string;

export interface BaseRecord {
  id: ID;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  isSample?: boolean;
}

export type StudentStatus = 'active' | 'archived';

export type InterventionStatus =
  | 'not-started'
  | 'monitoring'
  | 'tier-2'
  | 'tier-3'
  | 'paused'
  | 'exited';

export interface Student extends BaseRecord {
  firstName: string;
  lastName: string;
  studentCode?: string; // optional school ID
  grade: string; // e.g. "K", "1", "2" ... or custom label
  dateOfBirth?: string; // optional YYYY-MM-DD
  status: StudentStatus;
  dateAdded: string; // YYYY-MM-DD
  readingLevel?: string;
  concerns: string[];
  interventionStatus: InterventionStatus;
  targetSkills: string[];
  nextAssessmentDate?: string; // YYYY-MM-DD
  notes?: string;
  archivedAt?: string;
}

// ---------- Assessments ----------

export type FieldKind = 'score' | 'number' | 'rating' | 'text' | 'longtext';

/** How a value was obtained: counted/measured data vs. teacher judgement. */
export type FieldNature = 'measured' | 'rated' | 'observation';

export interface AssessmentField {
  id: string;
  label: string;
  kind: FieldKind;
  /** Unit label for number fields, e.g. "seconds". */
  unit?: string;
  /** Rating scale id (see RatingScale) for kind === 'rating'. */
  scaleId?: string;
  /** Default total for score fields (e.g. 26 letters). */
  defaultTotal?: number;
  help?: string;
}

export interface AssessmentTemplate extends BaseRecord {
  name: string;
  category: AssessmentCategory;
  description?: string;
  builtIn: boolean;
  fields: AssessmentField[];
  order: number;
  /** Set when this type is managed by the Assessment Importer (v1.1); edited there, not here. */
  importTemplateId?: ID;
  /** Built-in types whose results are only created on their own screens (1.3: Quick Phonics). */
  managedBy?: 'quick-phonics';
}

export type AssessmentCategory = 'phonics' | 'spelling' | 'fluency' | 'comprehension' | 'general' | 'custom';

export interface ScoreValue {
  correct: number | null;
  total: number | null;
}

export type FieldValue = ScoreValue | number | string | null;

export interface FluencyResult {
  passage: string;
  passageLevel?: string;
  seconds: number | null;
  wordsAttempted: number | null;
  errors: number | null;
  /** Calculated on save, stored for history. null when not calculable. */
  wcpm: number | null;
  accuracy: number | null;
  /** Set when the reading was recorded in the Fluency Assessment screen (v1.2). */
  details?: import('./fluency/types').FluencyDetails;
}

export interface Assessment extends BaseRecord {
  studentId: ID;
  templateId: ID;
  category: AssessmentCategory;
  date: string; // YYYY-MM-DD
  assessmentType: string; // e.g. "Progress monitoring", "Benchmark - Fall"
  values: Record<string, FieldValue>;
  fluency?: FluencyResult; // present for fluency assessments
  notes?: string;
  /** Question-level detail for assessments graded with the Assessment Importer (v1.1). */
  imported?: ImportedDetails;
  /** Item-level detail for Quick Phonics Assessments (v1.3). */
  quickPhonics?: import('./phonics/types').QuickPhonicsDetails;
}

export interface RatingScale {
  id: string;
  name: string;
  labels: string[]; // ordered low -> high
}

export interface Benchmark extends BaseRecord {
  templateId: ID;
  fieldId: string; // 'wcpm' | 'accuracy' for fluency, otherwise field id
  grade?: string; // optional grade the benchmark applies to
  value: number;
  label: string; // e.g. "District spring goal"
  note?: string;
}

// ---------- Phonics skill tracker ----------

export type SkillStatus =
  | 'not-introduced'
  | 'introduced'
  | 'developing'
  | 'practicing'
  | 'mastered'
  | 'needs-review';

export interface SkillCategory extends BaseRecord {
  name: string;
  order: number;
  builtIn: boolean;
}

export interface Skill extends BaseRecord {
  categoryId: ID;
  name: string;
  order: number;
  builtIn: boolean;
}

export interface SkillRecord extends BaseRecord {
  studentId: ID;
  skillId: ID;
  status: SkillStatus;
  date: string; // observation date YYYY-MM-DD
  note?: string;
}

// ---------- Intervention plans ----------

export type PlanStatus = 'planned' | 'active' | 'on-hold' | 'completed' | 'discontinued';

export type GoalStatus = 'in-progress' | 'met' | 'not-met' | 'revised';

export interface GoalProgress {
  id: ID;
  date: string;
  value: number | null; // measured value when the goal is numeric
  note?: string;
}

export interface PlanGoal {
  id: ID;
  description: string;
  measure?: string; // e.g. "WCPM on grade 2 passages"
  baseline: number | null;
  target: number | null;
  targetDate?: string;
  status: GoalStatus;
  progress: GoalProgress[];
}

export interface InterventionPlan extends BaseRecord {
  studentId: ID;
  title: string;
  startDate: string;
  reviewDate?: string;
  targetSkill: string;
  baselineAssessmentId?: ID;
  baselineSummary?: string;
  strategy: string;
  frequency: string;
  duration: string;
  monitoringMethod: string;
  notes?: string;
  status: PlanStatus;
  goals: PlanGoal[];
}

// ---------- Sessions ----------

export interface SessionLog extends BaseRecord {
  studentId: ID;
  date: string;
  startTime?: string; // HH:MM
  durationMinutes: number | null;
  skill: string;
  activity: string;
  strategy?: string;
  performance?: string; // label from the session performance scale
  notes?: string;
  nextSteps?: string;
  planId?: ID;
  groupId?: ID;
  groupSessionId?: ID; // shared id when logged for a group
  attendance?: 'present' | 'absent';
}

// ---------- Groups ----------

export type Weekday = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export interface ScheduleSlot {
  id: ID;
  day: Weekday;
  start: string; // HH:MM
}

export interface ReadingGroup extends BaseRecord {
  name: string;
  studentIds: ID[];
  targetSkills: string[];
  frequency: string;
  durationMinutes: number | null;
  schedule: ScheduleSlot[];
  location?: string;
  notes?: string;
  active: boolean;
}

// ---------- Resources ----------

export type ResourceType = 'passage' | 'activity' | 'strategy' | 'note' | 'resource' | 'link';

export interface Resource extends BaseRecord {
  title: string;
  type: ResourceType;
  category: string;
  content?: string;
  url?: string;
  tags: string[];
}

// ---------- Settings / meta ----------

export type DateFormat = 'MM/DD/YYYY' | 'DD/MM/YYYY' | 'YYYY-MM-DD' | 'MMM D, YYYY';
export type ThemePref = 'light' | 'dark' | 'system';

export interface AppSettings {
  teacherName: string;
  organization: string;
  defaultGrade: string;
  academicYear: string;
  dateFormat: DateFormat;
  theme: ThemePref;
  grades: string[];
  concernOptions: string[];
  ratingScales: RatingScale[];
  /** Days without goal progress before a goal is flagged as needing an update. */
  goalUpdateDays: number;
  /** Days between backup reminders. */
  backupReminderDays: number;
  report: {
    includeOrganization: boolean;
    includeTeacher: boolean;
    includeCharts: boolean;
    includeNotes: boolean;
    footerNote: string;
  };
  sidebarCollapsed: boolean;
  /** Built-in skills the teacher has chosen to hide from the tracker. */
  hiddenSkillIds: string[];
  onboardingComplete: boolean;
  /** Assessment Importer options (v1.1). */
  importer: ImporterSettings;
  /** Fluency Passage Library options (v1.2). */
  fluency: FluencySettings;
  /** Quick Phonics Assessment options (v1.3). */
  phonics: PhonicsSettings;
}

export interface PhonicsSettings {
  /**
   * The teacher's own levels (percent correct). Empty by default: the application never applies a
   * universal mastery threshold. These are not standardized benchmarks.
   */
  strong: number | null;
  developing: number | null;
  /** Optional levels for individual skill sets, keyed by skill set number. */
  perSet: Record<string, { strong?: number | null; developing?: number | null }>;
  defaultFormId: string;
  /** Item size on the student display (px). */
  fontSize: number;
  /** Offer optional Skill Tracker updates after finishing an assessment. */
  skillTrackerOffer: boolean;
}

export interface FluencySettings {
  /** Which error types count, and whether self-corrections count. */
  rules: import('./fluency/types').ScoringRules;
  /** Default timed reading length in seconds. */
  defaultSeconds: number;
  /** Passage text size in the reading and assessment views (px). */
  fontSize: number;
}

export interface ImporterSettings {
  /** Keep a copy of uploaded PDFs in this browser after processing (off = discard after processing). */
  keepSourceDocuments: boolean;
  /** Answers read from scans/handwriting at or above this confidence estimate may be graded automatically. */
  autoAcceptConfidence: number;
  /** Ask the teacher to look at every answer read from a scan, even confident ones. */
  reviewAllOcr: boolean;
  /** Maximum pages processed per document. */
  maxPages: number;
  /** Read written dates as day/month/year. */
  dateDayFirst: boolean;
  /** After saving phonics results: never touch the Skill Tracker, or offer optional updates for the teacher to choose. */
  skillTrackerUpdates: 'off' | 'offer';
}

export interface MetaRecord {
  key: string;
  value: unknown;
}
