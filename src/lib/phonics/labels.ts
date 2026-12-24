import type { Band } from './scoring';
import type { AssessmentMode, ErrorCategory, ItemMark } from './types';

export const ERROR_CATEGORIES: ErrorCategory[] = [
  'letter-confusion',
  'letter-sound',
  'short-vowel',
  'long-vowel',
  'digraph',
  'blend',
  'silent-e',
  'r-controlled',
  'advanced-consonant',
  'vowel-team',
  'affix',
  'syllable-division',
  'other',
];

export const ERROR_LABEL: Record<ErrorCategory, string> = {
  'letter-confusion': 'Letter confusion',
  'letter-sound': 'Incorrect letter sound',
  'short-vowel': 'Short-vowel confusion',
  'long-vowel': 'Long-vowel confusion',
  digraph: 'Digraph confusion',
  blend: 'Consonant blend difficulty',
  'silent-e': 'Silent-e pattern difficulty',
  'r-controlled': 'R-controlled vowel difficulty',
  'advanced-consonant': 'Advanced or silent consonant difficulty',
  'vowel-team': 'Vowel team confusion',
  affix: 'Prefix or suffix confusion',
  'syllable-division': 'Syllable division difficulty',
  other: 'Other',
};

export const MARK_LABEL: Record<ItemMark, string> = {
  correct: 'Correct',
  incorrect: 'Incorrect',
  'not-attempted': 'Not attempted',
  'self-corrected': 'Self-corrected',
  partial: 'Part credit',
};

export const MODE_LABEL: Record<AssessmentMode, string> = {
  full: 'Full Phonics Assessment',
  single: 'Individual skill set',
  selected: 'Selected skill sets',
};

/** Band labels always say they come from the teacher's own levels. */
export const BAND_META: Record<Band, { label: string; tone: 'green' | 'amber' | 'red' | 'gray' | 'blue'; short: string }> = {
  strong: { label: 'Strong (your level)', short: 'Strong', tone: 'green' },
  developing: { label: 'Developing (your level)', short: 'Developing', tone: 'amber' },
  needs: { label: 'Needs further instruction (your level)', short: 'Needs instruction', tone: 'red' },
  'not-assessed': { label: 'Not assessed', short: 'Not assessed', tone: 'gray' },
  unclassified: { label: 'No levels set', short: 'Score only', tone: 'blue' },
};
