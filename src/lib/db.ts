import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  Assessment,
  AssessmentTemplate,
  Benchmark,
  InterventionPlan,
  MetaRecord,
  ReadingGroup,
  Resource,
  SessionLog,
  Skill,
  SkillCategory,
  SkillRecord,
  Student,
} from './types';
import type { ImportTemplate, StoredDocument } from './importer/types';
import type { CustomPassage, PassageAssignment, PassageCollection, PassageFavorite, PracticeAttempt } from './fluency/types';
import type { CustomPhonicsConfig, CustomPhonicsForm, PhonicsDraft } from './phonics/types';
import { defaultSettings } from './defaults';
import { normalizeRules } from './fluency/scoring';

export const DB_NAME = 'ReadingInterventionManager';

export class RimDatabase extends Dexie {
  students!: Table<Student, string>;
  assessments!: Table<Assessment, string>;
  templates!: Table<AssessmentTemplate, string>; // custom templates only
  benchmarks!: Table<Benchmark, string>;
  skillCategories!: Table<SkillCategory, string>; // custom categories only
  skills!: Table<Skill, string>; // custom skills only
  skillRecords!: Table<SkillRecord, string>;
  plans!: Table<InterventionPlan, string>;
  sessions!: Table<SessionLog, string>;
  groups!: Table<ReadingGroup, string>;
  resources!: Table<Resource, string>;
  meta!: Table<MetaRecord, string>;
  importTemplates!: Table<ImportTemplate, string>; // v1.1 assessment structures (in backups)
  importDocuments!: Table<StoredDocument, string>; // v1.1 stored source PDFs (not in backups)
  customPassages!: Table<CustomPassage, string>; // v1.2 teacher-made passages (built-in passages live in code)
  passageFavorites!: Table<PassageFavorite, string>; // v1.2
  fluencyPractice!: Table<PracticeAttempt, string>; // v1.2 repeated-reading practice attempts (kept apart from formal assessments)
  passageAssignments!: Table<PassageAssignment, string>; // v1.2
  phonicsDrafts!: Table<PhonicsDraft, string>; // v1.3 unfinished Quick Phonics Assessments (never part of history)
  phonicsForms!: Table<CustomPhonicsForm, string>; // v1.3 teacher-made item sets (built-in forms live in code)
  phonicsConfigs!: Table<CustomPhonicsConfig, string>; // v1.3 saved custom assessment configurations
  passageCollections!: Table<PassageCollection, string>; // v1.4 teacher-named groups of passages

  constructor(name = DB_NAME) {
    super(name);
    this.version(1).stores({
      students: 'id, lastName, grade, status, interventionStatus, isSample',
      assessments: 'id, studentId, templateId, category, date, isSample',
      templates: 'id, category, isSample',
      benchmarks: 'id, templateId, isSample',
      skillCategories: 'id, isSample',
      skills: 'id, categoryId, isSample',
      skillRecords: 'id, studentId, skillId, date, [studentId+skillId], isSample',
      plans: 'id, studentId, status, reviewDate, isSample',
      sessions: 'id, studentId, date, groupId, groupSessionId, planId, isSample',
      groups: 'id, isSample',
      resources: 'id, type, category, isSample',
      meta: 'key',
    });
    // Version 2 (app 1.1): Assessment Importer. Adds tables only; existing data is untouched.
    this.version(2).stores({
      importTemplates: 'id, type, archived, linkedTemplateId, isSample',
      importDocuments: 'id, kind, templateId, assessmentId',
    });
    // Version 3 (app 1.2): Fluency Passage Library. Adds tables only; existing data is untouched.
    this.version(3).stores({
      customPassages: 'id, grade, isSample',
      passageFavorites: 'passageId',
      fluencyPractice: 'id, studentId, passageId, assignmentId, date, isSample',
      passageAssignments: 'id, studentId, passageId, status, isSample',
    });
    // Version 4 (app 1.3): Quick Phonics Assessment. Adds tables only; existing data is untouched.
    this.version(4).stores({
      phonicsDrafts: 'id, studentId, date, isSample',
      phonicsForms: 'id, isSample',
      phonicsConfigs: 'id, isSample',
    });
    // Version 5 (app 1.4): passage collections. Adds a table only; existing data is untouched.
    this.version(5).stores({
      passageCollections: 'id, isSample',
    });
  }
}

/** Tables that hold user records (everything except meta). Order matters for backups. */
export const DATA_TABLES = [
  'students',
  'templates',
  'benchmarks',
  'skillCategories',
  'skills',
  'assessments',
  'skillRecords',
  'plans',
  'sessions',
  'groups',
  'resources',
  'importTemplates',
  'customPassages',
  'passageFavorites',
  'passageCollections',
  'passageAssignments',
  'fluencyPractice',
  'phonicsForms',
  'phonicsConfigs',
  'phonicsDrafts',
] as const;

export type DataTableName = (typeof DATA_TABLES)[number];

export let db = new RimDatabase();

/** Test hook: swap the database instance (used with fake-indexeddb). */
export function useDatabase(instance: RimDatabase) {
  db = instance;
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    try {
      return crypto.randomUUID();
    } catch {
      /* fall through */
    }
  }
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function nowISO(): string {
  return new Date().toISOString();
}

// ---------- meta helpers ----------

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const rec = await db.meta.get(key);
  return rec === undefined ? fallback : (rec.value as T);
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}

/** Merge stored settings with defaults so new settings fields always exist. */
export function normalizeSettings(stored: Partial<AppSettings> | undefined | null): AppSettings {
  const d = defaultSettings();
  if (!stored || typeof stored !== 'object') return d;
  const merged: AppSettings = {
    ...d,
    ...stored,
    report: { ...d.report, ...(stored.report ?? {}) },
    importer: { ...d.importer, ...(stored.importer ?? {}) },
    fluency: { ...d.fluency, ...(stored.fluency ?? {}), rules: normalizeRules(stored.fluency?.rules) },
    phonics: { ...d.phonics, ...(stored.phonics ?? {}), perSet: { ...(stored.phonics?.perSet ?? {}) } },
  };
  // Ensure every default rating scale exists (users may rename labels).
  const scales = Array.isArray(stored.ratingScales) ? stored.ratingScales : [];
  merged.ratingScales = d.ratingScales.map((def) => {
    const s = scales.find((x) => x && x.id === def.id);
    return s && Array.isArray(s.labels) && s.labels.length >= 2 ? { ...def, ...s, labels: [...s.labels] } : def;
  });
  for (const s of scales) {
    if (s && !merged.ratingScales.some((x) => x.id === s.id)) merged.ratingScales.push(s);
  }
  if (!Array.isArray(merged.grades) || !merged.grades.length) merged.grades = d.grades;
  if (!Array.isArray(merged.concernOptions)) merged.concernOptions = d.concernOptions;
  if (!Array.isArray(merged.hiddenSkillIds)) merged.hiddenSkillIds = [];
  return merged;
}

export async function loadSettings(): Promise<AppSettings> {
  return normalizeSettings(await getMeta<Partial<AppSettings> | null>('settings', null));
}

export async function saveSettings(s: AppSettings): Promise<void> {
  await setMeta('settings', s);
}

// ---------- change tracking ----------

type Listener = () => void;
const saveListeners = new Set<Listener>();
let lastSavedAt: string | null = null;

export function getLastSavedAt() {
  return lastSavedAt;
}

export function onSaved(fn: Listener) {
  saveListeners.add(fn);
  return () => {
    saveListeners.delete(fn);
  };
}

/** Called after every successful write transaction. */
export function markSaved() {
  lastSavedAt = nowISO();
  for (const fn of saveListeners) fn();
}

let trackingInstalled = false;
/**
 * Dexie fires `storagemutated` after write transactions commit. We use it to
 * drive the "Saved" indicator and to schedule the recovery snapshot.
 */
export function installChangeTracking() {
  if (trackingInstalled) return;
  trackingInstalled = true;
  Dexie.on('storagemutated', () => markSaved());
}
