import type { AssessmentPurpose, Difficulty, Genre, PassageGrade, PassageLength, PhonicsFocus, Topic } from './types';

export const GRADE_LABEL: Record<PassageGrade, string> = {
  K: 'Kindergarten',
  '1': 'Grade 1',
  '2': 'Grade 2',
  '3': 'Grade 3',
  '4': 'Grade 4',
  '5': 'Grade 5',
  '6': 'Grade 6',
};
export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  beginning: 'Beginning',
  developing: 'Developing',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
};
export const GENRE_LABEL: Record<Genre, string> = {
  fiction: 'Fiction',
  nonfiction: 'Nonfiction',
  informational: 'Informational',
  narrative: 'Narrative',
};
export const TOPIC_LABEL: Record<Topic, string> = {
  animals: 'Animals',
  science: 'Science',
  nature: 'Nature',
  history: 'History',
  sports: 'Sports',
  space: 'Space',
  community: 'Community',
  weather: 'Weather',
  school: 'School',
  family: 'Family',
  transportation: 'Transportation',
  agriculture: 'Agriculture',
  environment: 'Environment',
  everyday: 'Everyday life',
};
export const PHONICS_LABEL: Record<PhonicsFocus, string> = {
  'short-vowels': 'Short vowels',
  'long-vowels': 'Long vowels',
  blends: 'Consonant blends',
  digraphs: 'Consonant digraphs',
  'silent-e': 'Silent e',
  'r-controlled': 'R-controlled vowels',
  'vowel-teams': 'Vowel teams',
  diphthongs: 'Diphthongs',
  multisyllabic: 'Multisyllabic words',
  general: 'General fluency',
};
export const LENGTH_LABEL: Record<PassageLength, string> = { short: 'Short', medium: 'Medium', long: 'Long' };
export const PURPOSE_LABEL: Record<AssessmentPurpose, string> = {
  'progress-monitoring': 'Progress monitoring',
  benchmark: 'Benchmark',
  diagnostic: 'Diagnostic',
  other: 'Other',
};
export const DIFFICULTY_ORDER: Record<Difficulty, number> = { beginning: 0, developing: 1, intermediate: 2, advanced: 3 };
export const GRADE_ORDER: Record<PassageGrade, number> = { K: 0, '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6 };

/** Map a student's grade label ("K", "Kindergarten", "2", "Grade 3", "3rd") to a passage grade. */
export function toPassageGrade(g: string | undefined | null): PassageGrade | null {
  if (!g) return null;
  const s = g.trim().toLowerCase();
  if (s === 'k' || s.startsWith('kind') || s === 'tk' || s === 'pre-k' || s === 'prek') return 'K';
  const n = s.match(/\d+/);
  if (!n) return null;
  const v = Number(n[0]);
  if (v >= 1 && v <= 6) return String(v) as PassageGrade;
  if (v > 6 && v <= 12) return '6';
  return null;
}
