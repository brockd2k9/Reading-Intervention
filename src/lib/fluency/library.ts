/** Passage library: turning stored passages into screen data, searching, filtering and sorting. */
import { lengthClass } from './lengths';
import { DIFFICULTY_ORDER, GRADE_ORDER, PHONICS_LABEL, TOPIC_LABEL, GENRE_LABEL } from './labels';
import { countWords } from './wordcount';
import type { BuiltInPassage, CustomPassage, Difficulty, Genre, Passage, PassageGrade, PassageLength, PhonicsFocus, Topic } from './types';
import { FILTER_TOPICS } from './types';

export function fromBuiltIn(p: BuiltInPassage): Passage {
  return { ...p, builtIn: true, length: lengthClass(p.grade, p.wordCount) };
}

export function fromCustom(p: CustomPassage): Passage {
  const wordCount = countWords(p.text);
  return {
    ...p,
    wordCount,
    builtIn: false,
    created: p.createdAt.slice(0, 10),
    contentVersion: 1,
    length: lengthClass(p.grade, wordCount),
  };
}

export interface PassageFilters {
  query: string;
  grades: PassageGrade[];
  genres: Genre[];
  /** Topic keys plus 'other' for topics without their own filter. */
  topics: (Topic | 'other')[];
  phonics: PhonicsFocus[];
  difficulties: Difficulty[];
  lengths: PassageLength[];
  source: 'all' | 'built-in' | 'mine';
  favoritesOnly: boolean;
}

export type PassageSort = 'grade' | 'difficulty' | 'words' | 'title' | 'recent';

export const EMPTY_FILTERS: PassageFilters = {
  query: '',
  grades: [],
  genres: [],
  topics: [],
  phonics: [],
  difficulties: [],
  lengths: [],
  source: 'all',
  favoritesOnly: false,
};

export function activeFilterCount(f: PassageFilters): number {
  return f.grades.length + f.genres.length + f.topics.length + f.phonics.length + f.difficulties.length + f.lengths.length + (f.source !== 'all' ? 1 : 0) + (f.favoritesOnly ? 1 : 0);
}

const lc = (s: string) => s.toLowerCase();

/** Text searched for keywords: title, topic, genre, style, phonics focus, vocabulary and the passage itself. */
function haystack(p: Passage): string {
  return lc(
    [p.title, TOPIC_LABEL[p.topic] ?? p.topic, GENRE_LABEL[p.genre] ?? p.genre, p.style ?? '', p.phonicsFocus.map((f) => PHONICS_LABEL[f]).join(' '), p.vocabulary.join(' '), p.text].join(' \n '),
  );
}

/**
 * Every filter group combines with the others (AND); choices inside one group widen it (OR).
 * Search terms must all be found (in the title, topic, vocabulary or passage text).
 */
export function filterPassages(list: Passage[], f: PassageFilters, favorites: Set<string> = new Set()): Passage[] {
  const terms = lc(f.query).split(/\s+/).filter(Boolean);
  return list.filter((p) => {
    if (f.grades.length && !f.grades.includes(p.grade)) return false;
    if (f.genres.length && !f.genres.includes(p.genre)) return false;
    if (f.topics.length) {
      const key: Topic | 'other' = FILTER_TOPICS.includes(p.topic) ? p.topic : 'other';
      if (!f.topics.includes(key)) return false;
    }
    if (f.phonics.length && !p.phonicsFocus.some((x) => f.phonics.includes(x))) return false;
    if (f.difficulties.length && !f.difficulties.includes(p.difficulty)) return false;
    if (f.lengths.length && !f.lengths.includes(p.length)) return false;
    if (f.source === 'built-in' && !p.builtIn) return false;
    if (f.source === 'mine' && p.builtIn) return false;
    if (f.favoritesOnly && !favorites.has(p.id)) return false;
    if (terms.length) {
      const h = haystack(p);
      if (!terms.every((t) => h.includes(t))) return false;
    }
    return true;
  });
}

export function sortPassages(list: Passage[], sort: PassageSort): Passage[] {
  const byTitle = (a: Passage, b: Passage) => a.title.localeCompare(b.title);
  const byGrade = (a: Passage, b: Passage) => GRADE_ORDER[a.grade] - GRADE_ORDER[b.grade];
  const byDiff = (a: Passage, b: Passage) => DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty];
  const cmp: Record<PassageSort, (a: Passage, b: Passage) => number> = {
    grade: (a, b) => byGrade(a, b) || byDiff(a, b) || byTitle(a, b),
    difficulty: (a, b) => byDiff(a, b) || byGrade(a, b) || byTitle(a, b),
    words: (a, b) => a.wordCount - b.wordCount || byTitle(a, b),
    title: byTitle,
    recent: (a, b) => b.created.localeCompare(a.created) || (a.builtIn === b.builtIn ? a.id.localeCompare(b.id) : a.builtIn ? 1 : -1),
  };
  return [...list].sort(cmp[sort]);
}

/** Rough reading time at a steady reference pace. A planning aid only, not a benchmark. */
export const REFERENCE_PACE: Record<PassageGrade, number> = { K: 30, '1': 50, '2': 80, '3': 100, '4': 115, '5': 125, '6': 135 };
export function estimatedMinutes(p: Pick<Passage, 'grade' | 'wordCount'>): number {
  return Math.max(0.5, Math.round((p.wordCount / REFERENCE_PACE[p.grade]) * 2) / 2);
}
