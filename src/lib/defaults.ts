import { DEFAULT_RULES } from './fluency/scoring';
import type { AppSettings, AssessmentField, AssessmentTemplate, RatingScale, Skill, SkillCategory } from './types';

// Built-in content. IDs are stable strings so that backups and sample data
// can reference them across installations.

export const RATING_SCALES: RatingScale[] = [
  {
    id: 'comprehension',
    name: 'Comprehension scale',
    labels: ['Not demonstrated', 'Beginning', 'Developing', 'Proficient', 'Advanced'],
  },
  {
    id: 'prosody',
    name: 'Fluency quality scale',
    labels: ['Limited', 'Emerging', 'Developing', 'Consistent'],
  },
  {
    id: 'general',
    name: 'General rating scale',
    labels: ['Limited', 'Emerging', 'Developing', 'Secure'],
  },
  {
    id: 'confidence',
    name: 'Reading confidence scale',
    labels: ['Reluctant', 'Hesitant', 'Developing', 'Confident'],
  },
  {
    id: 'session',
    name: 'Session performance scale',
    labels: ['Needed significant support', 'Needed some support', 'Mostly independent', 'Independent'],
  },
];

export const DEFAULT_GRADES = ['Pre-K', 'K', '1', '2', '3', '4', '5', '6', '7', '8', '9-12', 'Adult', 'Other'];

export const DEFAULT_CONCERNS = [
  'Phonemic awareness',
  'Phonics / decoding',
  'Sight words',
  'Fluency',
  'Vocabulary',
  'Comprehension',
  'Reading stamina',
  'Reading confidence',
];

export function currentAcademicYear(d = new Date()): string {
  const y = d.getFullYear();
  return d.getMonth() >= 6 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}

export function defaultSettings(): AppSettings {
  return {
    teacherName: '',
    organization: '',
    defaultGrade: '1',
    academicYear: currentAcademicYear(),
    dateFormat: 'MMM D, YYYY',
    theme: 'light',
    grades: [...DEFAULT_GRADES],
    concernOptions: [...DEFAULT_CONCERNS],
    ratingScales: RATING_SCALES.map((s) => ({ ...s, labels: [...s.labels] })),
    goalUpdateDays: 21,
    backupReminderDays: 7,
    report: {
      includeOrganization: true,
      includeTeacher: true,
      includeCharts: true,
      includeNotes: true,
      footerNote: '',
    },
    sidebarCollapsed: false,
    hiddenSkillIds: [],
    onboardingComplete: false,
    importer: {
      keepSourceDocuments: false,
      autoAcceptConfidence: 90,
      reviewAllOcr: false,
      maxPages: 20,
      dateDayFirst: false,
      skillTrackerUpdates: 'offer',
    },
    fluency: {
      rules: DEFAULT_RULES,
      defaultSeconds: 60,
      fontSize: 24,
    },
    phonics: {
      strong: null,
      developing: null,
      perSet: {},
      defaultFormId: 'qpa-a',
      fontSize: 72,
      skillTrackerOffer: true,
    },
  };
}

const score = (id: string, label: string, defaultTotal?: number, help?: string): AssessmentField => ({
  id,
  label,
  kind: 'score',
  defaultTotal,
  help,
});
const rating = (id: string, label: string, scaleId: string, help?: string): AssessmentField => ({
  id,
  label,
  kind: 'rating',
  scaleId,
  help,
});

const EPOCH = '2026-01-01T00:00:00.000Z';

export const BUILT_IN_TEMPLATES: AssessmentTemplate[] = [
  {
    id: 'tpl-phonics',
    name: 'Phonics',
    category: 'phonics',
    description:
      'Record items correct out of items given for any phonics skill you assessed. Leave skills you did not assess blank.',
    builtIn: true,
    order: 1,
    createdAt: EPOCH,
    updatedAt: EPOCH,
    fields: [
      score('letterId', 'Letter identification', 26),
      score('letterSounds', 'Letter sounds', 26),
      score('beginningSounds', 'Beginning sounds'),
      score('endingSounds', 'Ending sounds'),
      score('shortVowels', 'Short vowels'),
      score('longVowels', 'Long vowels'),
      score('blends', 'Consonant blends'),
      score('digraphs', 'Digraphs'),
      score('vowelTeams', 'Vowel teams'),
      score('syllables', 'Syllable recognition'),
      score('decoding', 'Decoding'),
      score('wordRecognition', 'Word recognition'),
      score('multisyllabic', 'Multisyllabic decoding'),
    ],
  },
  {
    id: 'tpl-fluency',
    name: 'Reading Fluency',
    category: 'fluency',
    description:
      'Timed oral reading of a passage. Words correct per minute and accuracy are calculated automatically. Fluency rate is one indicator and does not measure overall reading ability on its own.',
    builtIn: true,
    order: 2,
    createdAt: EPOCH,
    updatedAt: EPOCH,
    fields: [
      rating('expression', 'Reading expression', 'prosody'),
      rating('phrasing', 'Reading phrasing', 'prosody'),
      rating('prosody', 'Overall prosody', 'prosody'),
    ],
  },
  {
    id: 'tpl-comprehension',
    name: 'Reading Comprehension',
    category: 'comprehension',
    description: 'Rate each comprehension area you observed using your comprehension scale. Leave areas not assessed blank.',
    builtIn: true,
    order: 3,
    createdAt: EPOCH,
    updatedAt: EPOCH,
    fields: [
      { id: 'text', label: 'Text or passage used', kind: 'text' },
      score('questions', 'Questions answered correctly'),
      rating('mainIdea', 'Main idea', 'comprehension'),
      rating('details', 'Supporting details', 'comprehension'),
      rating('sequencing', 'Sequencing', 'comprehension'),
      rating('inference', 'Making inferences', 'comprehension'),
      rating('vocabulary', 'Vocabulary understanding', 'comprehension'),
      rating('retelling', 'Retelling', 'comprehension'),
      rating('literal', 'Literal comprehension', 'comprehension'),
      rating('inferential', 'Inferential comprehension', 'comprehension'),
    ],
  },
  {
    id: 'tpl-general',
    name: 'General Reading',
    category: 'general',
    description: 'Sight words, vocabulary, reading level and observations.',
    builtIn: true,
    order: 4,
    createdAt: EPOCH,
    updatedAt: EPOCH,
    fields: [
      score('sightWords', 'Sight word recognition'),
      rating('vocabulary', 'Vocabulary', 'general'),
      { id: 'readingLevel', label: 'Reading level', kind: 'text', help: 'Use the leveling system your school uses.' },
      rating('confidence', 'Reading confidence', 'confidence'),
      { id: 'observations', label: 'Teacher observations', kind: 'longtext' },
    ],
  },
  {
    // Results of the Quick Phonics Assessment (1.3). Scored item by item on the Quick Phonics screens,
    // never entered here; these fields let the history, charts and CSV exports show the scores.
    id: 'tpl-quick-phonics',
    name: 'Quick Phonics Assessment',
    category: 'phonics',
    description:
      'Individual phonics assessment across 13 skill sets, scored item by item. Items are original to this application; results are not standardized scores.',
    builtIn: true,
    managedBy: 'quick-phonics',
    order: 5,
    createdAt: EPOCH,
    updatedAt: EPOCH,
    fields: [
      score('ss1', 'Skill Set 1: Letter Names', 26),
      score('ss2', 'Skill Set 2: Letter Sounds', 26),
      score('ss2Consonants', 'Skill Set 2: consonant sounds', 21),
      score('ss2Vowels', 'Skill Set 2: vowel sounds', 5),
      score('ss3', 'Skill Set 3: VC and CVC (combined)', 30),
      score('ss3a', 'Skill Set 3, Task A', 10),
      score('ss3b', 'Skill Set 3, Task B', 20),
      score('ss4', 'Skill Set 4: Consonant Digraphs (combined)', 20),
      score('ss4a', 'Skill Set 4, Task A', 10),
      score('ss4b', 'Skill Set 4, Task B', 10),
      score('ss5', 'Skill Set 5: CVCC and CCVC (combined)', 20),
      score('ss5a', 'Skill Set 5, Task A', 10),
      score('ss5b', 'Skill Set 5, Task B', 10),
      score('ss6', 'Skill Set 6: Silent e (combined)', 20),
      score('ss6a', 'Skill Set 6, Task A', 10),
      score('ss6b', 'Skill Set 6, Task B', 10),
      score('ss7', 'Skill Set 7: R-Controlled Vowels (combined)', 20),
      score('ss7a', 'Skill Set 7, Task A', 10),
      score('ss7b', 'Skill Set 7, Task B', 10),
      score('ss8', 'Skill Set 8: Advanced and Silent Consonants (combined)', 20),
      score('ss8a', 'Skill Set 8, Task A', 10),
      score('ss8b', 'Skill Set 8, Task B', 10),
      score('ss9', 'Skill Set 9: Vowel Digraphs and Diphthongs (combined)', 20),
      score('ss9a', 'Skill Set 9, Task A', 10),
      score('ss9b', 'Skill Set 9, Task B', 10),
      score('ss10', 'Skill Set 10: Prefixes and Suffixes', 10),
      score('ss11', 'Skill Set 11: Two Syllables', 10),
      score('ss12', 'Skill Set 12: Three Syllables', 10),
      score('ss13', 'Skill Set 13: Four Syllables', 10),
    ],
  },
];

interface CatalogCategory {
  id: string;
  name: string;
  skills: string[];
}

export const SKILL_CATALOG: CatalogCategory[] = [
  {
    id: 'cat-alphabet',
    name: 'Alphabet knowledge',
    skills: ['Uppercase letter names', 'Lowercase letter names', 'Alphabetical order'],
  },
  {
    id: 'cat-letter-sounds',
    name: 'Letter sounds',
    skills: ['Consonant sounds', 'Short vowel sounds', 'Hard and soft c / g', 'Letter-sound fluency'],
  },
  {
    id: 'cat-phonemic',
    name: 'Phonemic awareness',
    skills: [
      'Rhyme recognition',
      'Rhyme production',
      'Initial sound isolation',
      'Final sound isolation',
      'Medial sound isolation',
      'Phoneme deletion',
      'Phoneme substitution',
    ],
  },
  {
    id: 'cat-short-vowels',
    name: 'Short vowels',
    skills: ['Short a', 'Short e', 'Short i', 'Short o', 'Short u', 'CVC words'],
  },
  {
    id: 'cat-long-vowels',
    name: 'Long vowels',
    skills: ['Silent e (a_e, i_e, o_e, u_e)', 'Open-syllable long vowels', 'y as long i / long e'],
  },
  {
    id: 'cat-blending',
    name: 'Blending',
    skills: ['Onset-rime blending', 'Blending 3 phonemes', 'Blending 4+ phonemes'],
  },
  {
    id: 'cat-segmenting',
    name: 'Segmenting',
    skills: ['Segmenting syllables', 'Segmenting 3 phonemes', 'Segmenting 4+ phonemes'],
  },
  {
    id: 'cat-blends',
    name: 'Consonant blends',
    skills: ['L-blends', 'R-blends', 'S-blends', 'Final blends', 'Three-letter blends'],
  },
  {
    id: 'cat-digraphs',
    name: 'Digraphs',
    skills: ['sh', 'ch', 'th', 'wh', 'ck', 'ng / nk', 'tch / dge', 'ph'],
  },
  {
    id: 'cat-vowel-teams',
    name: 'Vowel teams',
    skills: ['ai / ay', 'ee / ea', 'oa / ow / oe', 'ie / igh', 'oo (two sounds)', 'ew / ue', 'oi / oy', 'ou / ow', 'au / aw'],
  },
  {
    id: 'cat-r-controlled',
    name: 'R-controlled vowels',
    skills: ['ar', 'or / ore', 'er / ir / ur', 'air / are / ear'],
  },
  {
    id: 'cat-syllables',
    name: 'Syllables',
    skills: [
      'Closed syllables',
      'Open syllables',
      'Vowel-consonant-e syllables',
      'Vowel team syllables',
      'R-controlled syllables',
      'Consonant-le syllables',
      'Syllable division',
    ],
  },
  {
    id: 'cat-decoding',
    name: 'Decoding',
    skills: [
      'Nonsense word decoding',
      'Inflectional endings (-s, -ed, -ing)',
      'Common prefixes',
      'Common suffixes',
      'Decoding in connected text',
    ],
  },
  {
    id: 'cat-word-recognition',
    name: 'Word recognition',
    skills: ['High-frequency words', 'Irregular (heart) words', 'Automatic word recognition'],
  },
];

export function builtInSkillCategories(): SkillCategory[] {
  return SKILL_CATALOG.map((c, i) => ({
    id: c.id,
    name: c.name,
    order: i + 1,
    builtIn: true,
    createdAt: EPOCH,
    updatedAt: EPOCH,
  }));
}

export function builtInSkills(): Skill[] {
  const out: Skill[] = [];
  for (const c of SKILL_CATALOG) {
    c.skills.forEach((name, i) => {
      out.push({
        id: `${c.id.replace('cat-', 'sk-')}-${i + 1}`,
        categoryId: c.id,
        name,
        order: i + 1,
        builtIn: true,
        createdAt: EPOCH,
        updatedAt: EPOCH,
      });
    });
  }
  return out;
}

export const SKILL_STATUS_META = {
  'not-introduced': { label: 'Not introduced', order: 0 },
  introduced: { label: 'Introduced', order: 1 },
  developing: { label: 'Developing', order: 2 },
  practicing: { label: 'Practicing', order: 3 },
  mastered: { label: 'Mastered', order: 4 },
  'needs-review': { label: 'Needs review', order: 5 },
} as const;

export const SKILL_STATUSES = Object.keys(SKILL_STATUS_META) as (keyof typeof SKILL_STATUS_META)[];

export const PLAN_STATUS_LABELS = {
  planned: 'Planned',
  active: 'Active',
  'on-hold': 'On hold',
  completed: 'Completed',
  discontinued: 'Discontinued',
} as const;

export const GOAL_STATUS_LABELS = {
  'in-progress': 'In progress',
  met: 'Met',
  'not-met': 'Not met',
  revised: 'Revised',
} as const;

export const INTERVENTION_STATUS_LABELS = {
  'not-started': 'Not started',
  monitoring: 'Monitoring',
  'tier-2': 'Targeted support',
  'tier-3': 'Intensive support',
  paused: 'Paused',
  exited: 'Exited intervention',
} as const;

export const RESOURCE_TYPE_LABELS = {
  passage: 'Reading passage',
  activity: 'Activity',
  strategy: 'Intervention strategy',
  note: 'Note',
  resource: 'Teaching resource',
  link: 'External link',
} as const;

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
