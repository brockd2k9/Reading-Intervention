// Fictional demonstration dataset. Every record is flagged `isSample: true`
// so it can be identified in the interface and removed in one step.
// All names and results are invented and do not describe real students.

import { db, DATA_TABLES, setMeta } from './db';
import { calculateFluency } from './calc';
import { addDays, todayISO } from './dates';
import type {
  Assessment,
  InterventionPlan,
  ReadingGroup,
  Resource,
  SessionLog,
  SkillRecord,
  SkillStatus,
  Student,
  FieldValue,
} from './types';
import type { BackupData, BackupFile } from './backup';
import { BACKUP_APP_ID, BACKUP_FORMAT_VERSION, APP_VERSION } from './backup';
import { defaultSettings } from './defaults';
import { BUILT_IN_PASSAGES } from './fluency/passages';
import { fromBuiltIn } from './fluency/library';
import { DEFAULT_RULES, scoreReading } from './fluency/scoring';
import { detailsFor } from './fluency/store';
import { GRADE_LABEL, PURPOSE_LABEL } from './fluency/labels';
import type { AssessmentPurpose, PassageAssignment, PracticeAttempt, WordMark } from './fluency/types';
import { FORM_A, FORM_B } from './phonics/forms';
import { detailsFrom } from './phonics/store';
import { QPA_TEMPLATE_ID, resultValues, responseForPoints } from './phonics/scoring';
import type { ErrorCategory, ItemResponse, PhonicsForm } from './phonics/types';

function ts(date: string, hour = 15, minute = 0): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute).toISOString();
}

export function buildSampleData(today = todayISO()): BackupData {
  const d = (offset: number) => addDays(today, offset);
  let seq = 0;
  const sid = (p: string) => `sample-${p}-${++seq}`;
  const base = (date: string) => ({ createdAt: ts(date), updatedAt: ts(date), isSample: true as const });

  // ---------- Students ----------
  const mk = (key: string, s: Partial<Student> & Pick<Student, 'firstName' | 'lastName' | 'grade'>): Student => ({
    id: `sample-student-${key}`,
    status: 'active',
    dateAdded: d(-70),
    concerns: [],
    interventionStatus: 'tier-2',
    targetSkills: [],
    ...base(d(-70)),
    ...s,
  });
  const lena = mk('lena', {
    firstName: 'Lena',
    lastName: 'Ortiz',
    grade: 'K',
    concerns: ['Phonemic awareness', 'Letter sounds'],
    targetSkills: ['Letter sounds', 'Initial sound isolation'],
    interventionStatus: 'tier-2',
    nextAssessmentDate: d(9),
    readingLevel: 'Emergent',
    notes: 'Fictional sample student. Enthusiastic during games; benefits from multisensory letter practice.',
  });
  const marcus = mk('marcus', {
    firstName: 'Marcus',
    lastName: 'Bell',
    grade: '1',
    concerns: ['Phonics / decoding', 'Fluency'],
    targetSkills: ['Short vowels', 'Consonant blends'],
    interventionStatus: 'tier-3',
    nextAssessmentDate: d(4),
    readingLevel: 'Early grade 1',
    notes: 'Fictional sample student. Confuses short e and short i; strong oral vocabulary.',
  });
  const priya = mk('priya', {
    firstName: 'Priya',
    lastName: 'Raman',
    grade: '2',
    concerns: ['Comprehension'],
    targetSkills: ['Making inferences', 'Retelling'],
    interventionStatus: 'tier-2',
    readingLevel: 'Grade 2',
    notes: 'Fictional sample student. Accurate decoder; working on explaining thinking about texts.',
  });
  const theo = mk('theo', {
    firstName: 'Theo',
    lastName: 'Walsh',
    grade: '3',
    concerns: ['Fluency', 'Reading confidence'],
    targetSkills: ['Vowel teams', 'Phrasing'],
    interventionStatus: 'tier-2',
    nextAssessmentDate: d(-3),
    readingLevel: 'Late grade 2',
    notes: 'Fictional sample student. Reads word by word on longer texts; responds well to repeated reading.',
  });
  const sofia = mk('sofia', {
    firstName: 'Sofia',
    lastName: 'Nguyen',
    grade: '4',
    concerns: ['Vocabulary', 'Phonics / decoding'],
    targetSkills: ['Multisyllabic decoding', 'Common suffixes'],
    interventionStatus: 'monitoring',
    readingLevel: 'Grade 4',
    notes: 'Fictional sample student. Strong comprehension; slows down on unfamiliar multisyllabic words.',
  });
  const students = [lena, marcus, priya, theo, sofia];

  // ---------- Assessments ----------
  const assessments: Assessment[] = [];
  const score = (correct: number, total: number): FieldValue => ({ correct, total });
  const addA = (a: Omit<Assessment, 'id' | 'createdAt' | 'updatedAt' | 'isSample'>) =>
    assessments.push({ id: sid('assess'), ...base(a.date), ...a });
  const fluency = (
    studentId: string,
    date: string,
    passage: string,
    level: string,
    seconds: number,
    attempted: number,
    errors: number,
    ratings: [number, number, number],
    type = 'Progress monitoring',
    notes?: string,
  ) => {
    const c = calculateFluency({ seconds, wordsAttempted: attempted, errors });
    addA({
      studentId,
      templateId: 'tpl-fluency',
      category: 'fluency',
      date,
      assessmentType: type,
      values: { expression: ratings[0], phrasing: ratings[1], prosody: ratings[2] },
      fluency: { passage, passageLevel: level, seconds, wordsAttempted: attempted, errors, wcpm: c.wcpm, accuracy: c.accuracy },
      notes,
    });
  };

  // Lena (K) - phonics
  addA({ studentId: lena.id, templateId: 'tpl-phonics', category: 'phonics', date: d(-63), assessmentType: 'Screening', values: { letterId: score(14, 26), letterSounds: score(9, 26), beginningSounds: score(4, 10) }, notes: 'Knows letters in her name; guesses on b/d.' });
  addA({ studentId: lena.id, templateId: 'tpl-phonics', category: 'phonics', date: d(-35), assessmentType: 'Progress monitoring', values: { letterId: score(19, 26), letterSounds: score(14, 26), beginningSounds: score(6, 10) } });
  addA({ studentId: lena.id, templateId: 'tpl-phonics', category: 'phonics', date: d(-7), assessmentType: 'Progress monitoring', values: { letterId: score(23, 26), letterSounds: score(19, 26), beginningSounds: score(8, 10), endingSounds: score(4, 10) }, notes: 'Now isolating initial sounds reliably with picture support.' });
  addA({ studentId: lena.id, templateId: 'tpl-general', category: 'general', date: d(-40), assessmentType: 'Informal check', values: { sightWords: score(3, 20), confidence: 2, observations: 'Engaged; tracks print left to right with a finger.' } });

  // Marcus (1) - phonics + fluency
  addA({ studentId: marcus.id, templateId: 'tpl-phonics', category: 'phonics', date: d(-60), assessmentType: 'Diagnostic', values: { letterSounds: score(24, 26), shortVowels: score(5, 15), blends: score(2, 10), digraphs: score(3, 10), decoding: score(8, 20) }, notes: 'Short e / short i confusion. Reads CVC words sound by sound.' });
  addA({ studentId: marcus.id, templateId: 'tpl-phonics', category: 'phonics', date: d(-12), assessmentType: 'Progress monitoring', values: { letterSounds: score(26, 26), shortVowels: score(11, 15), blends: score(5, 10), digraphs: score(6, 10), decoding: score(13, 20) } });
  fluency(marcus.id, d(-56), 'The Red Hen Gets Wet', 'Grade 1 (early)', 60, 30, 9, [1, 0, 0], 'Benchmark - Fall');
  fluency(marcus.id, d(-42), 'Sam and the Big Bus', 'Grade 1 (early)', 60, 34, 8, [1, 1, 1]);
  fluency(marcus.id, d(-28), 'A Trip to the Pond', 'Grade 1 (early)', 60, 38, 7, [1, 1, 1]);
  fluency(marcus.id, d(-14), 'The Lost Mitten', 'Grade 1 (early)', 60, 41, 6, [2, 1, 1]);
  fluency(marcus.id, d(-2), 'Fun at the Fair', 'Grade 1 (early)', 60, 46, 5, [2, 2, 2], 'Progress monitoring', 'Self-corrected two errors.');

  // Priya (2) - comprehension + fluency
  const comp = (date: string, vals: Record<string, number>, q: [number, number], text: string, notes?: string) =>
    addA({ studentId: priya.id, templateId: 'tpl-comprehension', category: 'comprehension', date, assessmentType: 'Progress monitoring', values: { ...vals, text, questions: score(q[0], q[1]) }, notes });
  comp(d(-58), { mainIdea: 2, details: 2, sequencing: 2, inference: 1, vocabulary: 2, retelling: 1, literal: 3, inferential: 1 }, [5, 10], 'Fictional passage: "The Garden Club"', 'Retell lists events without connecting them.');
  comp(d(-30), { mainIdea: 2, details: 3, sequencing: 3, inference: 2, vocabulary: 2, retelling: 2, literal: 3, inferential: 2 }, [7, 10], 'Fictional passage: "Rain Day Plans"');
  comp(d(-5), { mainIdea: 3, details: 3, sequencing: 3, inference: 2, vocabulary: 3, retelling: 3, literal: 3, inferential: 2 }, [8, 10], 'Fictional passage: "The New Neighbor"', 'Used text evidence for one inference without prompting.');
  fluency(priya.id, d(-57), 'The Garden Club', 'Grade 2', 60, 82, 3, [2, 2, 2], 'Benchmark - Fall');
  fluency(priya.id, d(-6), 'The New Neighbor', 'Grade 2', 60, 91, 2, [3, 2, 2]);

  // Theo (3) - fluency focus
  fluency(theo.id, d(-62), 'River Rescue', 'Grade 3', 60, 66, 7, [1, 1, 1], 'Benchmark - Fall', 'Word-by-word reading on vowel team words.');
  fluency(theo.id, d(-48), 'The Science Fair', 'Grade 3', 60, 70, 6, [1, 1, 1]);
  fluency(theo.id, d(-34), 'Camping Under Stars', 'Grade 3', 60, 72, 6, [1, 2, 1]);
  fluency(theo.id, d(-20), 'The Kite Contest', 'Grade 3', 60, 76, 5, [2, 2, 2]);
  fluency(theo.id, d(-8), 'Market Morning', 'Grade 3', 60, 81, 4, [2, 2, 2], 'Progress monitoring', 'Smoother phrasing after repeated reading.');
  addA({ studentId: theo.id, templateId: 'tpl-phonics', category: 'phonics', date: d(-50), assessmentType: 'Diagnostic', values: { vowelTeams: score(9, 20), multisyllabic: score(6, 15), longVowels: score(13, 15) } });
  addA({ studentId: theo.id, templateId: 'tpl-general', category: 'general', date: d(-21), assessmentType: 'Informal check', values: { confidence: 1, vocabulary: 2, readingLevel: 'Late grade 2', observations: 'Prefers to read aloud only to the teacher. Responds well to partner reading.' } });

  // Sofia (4) - multisyllabic + comprehension
  addA({ studentId: sofia.id, templateId: 'tpl-phonics', category: 'phonics', date: d(-45), assessmentType: 'Diagnostic', values: { syllables: score(12, 20), multisyllabic: score(9, 20), decoding: score(17, 20) } });
  addA({ studentId: sofia.id, templateId: 'tpl-phonics', category: 'phonics', date: d(-10), assessmentType: 'Progress monitoring', values: { syllables: score(16, 20), multisyllabic: score(14, 20), decoding: score(19, 20) } });
  addA({ studentId: sofia.id, templateId: 'tpl-comprehension', category: 'comprehension', date: d(-44), assessmentType: 'Benchmark - Fall', values: { mainIdea: 3, details: 3, sequencing: 3, inference: 3, vocabulary: 2, retelling: 3, literal: 4, inferential: 3, text: 'Fictional article: "How Bridges Stand"', questions: score(8, 10) } });
  fluency(sofia.id, d(-44), 'How Bridges Stand', 'Grade 4', 60, 104, 5, [2, 2, 2], 'Benchmark - Fall');
  fluency(sofia.id, d(-9), 'The Lighthouse Keeper', 'Grade 4', 60, 112, 3, [3, 3, 3]);

  // ---------- Skill records (history) ----------
  const skillRecords: SkillRecord[] = [];
  const sk = (studentId: string, skillId: string, history: [number, SkillStatus, string?][]) => {
    for (const [offset, status, note] of history) {
      skillRecords.push({ id: sid('skill'), studentId, skillId, status, date: d(offset), note, ...base(d(offset)) });
    }
  };
  // Lena
  sk(lena.id, 'sk-alphabet-1', [[-63, 'developing'], [-20, 'mastered', 'All uppercase letters named quickly.']]);
  sk(lena.id, 'sk-alphabet-2', [[-63, 'introduced'], [-35, 'developing'], [-7, 'practicing']]);
  sk(lena.id, 'sk-letter-sounds-1', [[-63, 'developing'], [-7, 'practicing']]);
  sk(lena.id, 'sk-letter-sounds-2', [[-40, 'introduced'], [-10, 'developing']]);
  sk(lena.id, 'sk-phonemic-1', [[-60, 'practicing'], [-25, 'mastered']]);
  sk(lena.id, 'sk-phonemic-3', [[-50, 'introduced'], [-7, 'practicing', 'Isolates initial sounds with picture cards.']]);
  sk(lena.id, 'sk-phonemic-4', [[-14, 'introduced']]);
  // Marcus
  sk(marcus.id, 'sk-letter-sounds-1', [[-60, 'mastered']]);
  sk(marcus.id, 'sk-letter-sounds-2', [[-60, 'developing'], [-12, 'practicing']]);
  sk(marcus.id, 'sk-short-vowels-1', [[-60, 'practicing'], [-30, 'mastered']]);
  sk(marcus.id, 'sk-short-vowels-2', [[-60, 'developing'], [-12, 'practicing', 'Still slows on short e in CVC words.']]);
  sk(marcus.id, 'sk-short-vowels-3', [[-60, 'developing'], [-26, 'needs-review', 'Confusing short i with short e.'], [-5, 'practicing']]);
  sk(marcus.id, 'sk-short-vowels-4', [[-45, 'practicing'], [-15, 'mastered']]);
  sk(marcus.id, 'sk-short-vowels-6', [[-60, 'developing'], [-12, 'practicing']]);
  sk(marcus.id, 'sk-blends-1', [[-28, 'introduced'], [-9, 'developing']]);
  sk(marcus.id, 'sk-digraphs-1', [[-40, 'introduced'], [-12, 'developing']]);
  sk(marcus.id, 'sk-blending-2', [[-60, 'practicing'], [-20, 'mastered']]);
  // Priya
  sk(priya.id, 'sk-vowel-teams-1', [[-58, 'mastered']]);
  sk(priya.id, 'sk-vowel-teams-2', [[-58, 'mastered']]);
  sk(priya.id, 'sk-r-controlled-3', [[-40, 'practicing'], [-10, 'mastered']]);
  sk(priya.id, 'sk-decoding-2', [[-30, 'mastered']]);
  // Theo
  sk(theo.id, 'sk-vowel-teams-1', [[-62, 'practicing'], [-30, 'mastered']]);
  sk(theo.id, 'sk-vowel-teams-3', [[-62, 'developing'], [-30, 'practicing']]);
  sk(theo.id, 'sk-vowel-teams-4', [[-50, 'developing'], [-22, 'needs-review', 'Reads "igh" words inconsistently in connected text.']]);
  sk(theo.id, 'sk-vowel-teams-8', [[-40, 'introduced'], [-15, 'developing']]);
  sk(theo.id, 'sk-syllables-4', [[-35, 'introduced'], [-12, 'developing']]);
  sk(theo.id, 'sk-word-recognition-3', [[-62, 'developing'], [-8, 'practicing']]);
  // Sofia
  sk(sofia.id, 'sk-syllables-1', [[-45, 'mastered']]);
  sk(sofia.id, 'sk-syllables-2', [[-45, 'mastered']]);
  sk(sofia.id, 'sk-syllables-7', [[-45, 'developing'], [-10, 'practicing']]);
  sk(sofia.id, 'sk-decoding-3', [[-30, 'developing'], [-10, 'practicing']]);
  sk(sofia.id, 'sk-decoding-4', [[-30, 'introduced'], [-10, 'developing']]);

  // ---------- Plans ----------
  const plans: InterventionPlan[] = [];
  const marcusPlan: InterventionPlan = {
    id: 'sample-plan-marcus',
    studentId: marcus.id,
    title: 'Short vowel decoding and fluency',
    startDate: d(-58),
    reviewDate: d(12),
    targetSkill: 'Short vowels',
    baselineSummary: '30 words attempted, 21 correct per minute (Fall benchmark passage). Short vowels 5/15.',
    strategy: 'Explicit phonics instruction with sound boxes, word building and decodable text rereading.',
    frequency: '4 times per week',
    duration: '30 minutes per session, 10 weeks',
    monitoringMethod: 'Weekly one-minute oral reading on grade 1 passages; short vowel word list every 2 weeks.',
    notes: 'Fictional sample plan.',
    status: 'active',
    goals: [
      {
        id: 'sample-goal-m1',
        description: 'Read grade 1 passages at an increased rate with accuracy',
        measure: 'Words correct per minute',
        baseline: 21,
        target: 45,
        targetDate: d(30),
        status: 'in-progress',
        progress: [
          { id: 'sample-gp-1', date: d(-42), value: 26 },
          { id: 'sample-gp-2', date: d(-28), value: 31 },
          { id: 'sample-gp-3', date: d(-14), value: 35 },
          { id: 'sample-gp-4', date: d(-2), value: 41, note: 'Self-corrected two errors.' },
        ],
      },
      {
        id: 'sample-goal-m2',
        description: 'Decode short vowel CVC words',
        measure: 'Words correct out of 15',
        baseline: 5,
        target: 14,
        targetDate: d(20),
        status: 'in-progress',
        progress: [{ id: 'sample-gp-5', date: d(-12), value: 11 }],
      },
    ],
    ...base(d(-58)),
  };
  const theoPlan: InterventionPlan = {
    id: 'sample-plan-theo',
    studentId: theo.id,
    title: 'Fluency and phrasing',
    startDate: d(-60),
    reviewDate: d(-4),
    targetSkill: 'Fluency',
    baselineSummary: '59 WCPM, 89% accuracy on grade 3 passage. Word-by-word reading.',
    strategy: 'Repeated reading with modeling, phrase-cued text and partner reading.',
    frequency: '3 times per week',
    duration: '20 minutes per session',
    monitoringMethod: 'Biweekly one-minute oral reading on unpracticed grade 3 passages.',
    status: 'active',
    goals: [
      {
        id: 'sample-goal-t1',
        description: 'Increase words correct per minute on unpracticed grade 3 passages',
        measure: 'WCPM',
        baseline: 59,
        target: 85,
        targetDate: d(45),
        status: 'in-progress',
        progress: [
          { id: 'sample-gp-6', date: d(-48), value: 64 },
          { id: 'sample-gp-7', date: d(-34), value: 66 },
          { id: 'sample-gp-8', date: d(-20), value: 71 },
          { id: 'sample-gp-9', date: d(-8), value: 77 },
        ],
      },
      {
        id: 'sample-goal-t2',
        description: 'Read vowel team words accurately in isolation',
        measure: 'Words correct out of 20',
        baseline: 9,
        target: 18,
        status: 'in-progress',
        progress: [],
      },
    ],
    ...base(d(-60)),
  };
  const priyaPlan: InterventionPlan = {
    id: 'sample-plan-priya',
    studentId: priya.id,
    title: 'Inferential comprehension',
    startDate: d(-55),
    reviewDate: d(20),
    targetSkill: 'Making inferences',
    baselineSummary: 'Inference rated Beginning; 5/10 comprehension questions correct.',
    strategy: 'Think-alouds, question-answer relationships and text evidence sentence frames.',
    frequency: '2 times per week',
    duration: '25 minutes per session',
    monitoringMethod: 'Comprehension check every 3-4 weeks using a 10-question set.',
    status: 'active',
    goals: [
      {
        id: 'sample-goal-p1',
        description: 'Answer comprehension questions correctly, including inferential questions',
        measure: 'Questions correct out of 10',
        baseline: 5,
        target: 8,
        targetDate: d(25),
        status: 'met',
        progress: [
          { id: 'sample-gp-10', date: d(-30), value: 7 },
          { id: 'sample-gp-11', date: d(-5), value: 8 },
        ],
      },
    ],
    ...base(d(-55)),
  };
  const lenaPlan: InterventionPlan = {
    id: 'sample-plan-lena',
    studentId: lena.id,
    title: 'Letter-sound correspondence',
    startDate: d(-60),
    reviewDate: d(15),
    targetSkill: 'Letter sounds',
    baselineSummary: 'Letter sounds 9/26.',
    strategy: 'Multisensory letter-sound practice and picture sorts.',
    frequency: 'Daily',
    duration: '15 minutes',
    monitoringMethod: 'Letter-sound check every 4 weeks.',
    status: 'active',
    goals: [
      {
        id: 'sample-goal-l1',
        description: 'Produce letter sounds for all 26 letters',
        measure: 'Letter sounds out of 26',
        baseline: 9,
        target: 26,
        targetDate: d(40),
        status: 'in-progress',
        progress: [
          { id: 'sample-gp-12', date: d(-35), value: 14 },
          { id: 'sample-gp-13', date: d(-7), value: 19 },
        ],
      },
    ],
    ...base(d(-60)),
  };
  const sofiaPlan: InterventionPlan = {
    id: 'sample-plan-sofia',
    studentId: sofia.id,
    title: 'Multisyllabic word strategies',
    startDate: d(14),
    reviewDate: d(60),
    targetSkill: 'Multisyllabic decoding',
    baselineSummary: 'Multisyllabic decoding 14/20 (most recent).',
    strategy: 'Syllable division routines and morphology (prefix / suffix) work.',
    frequency: '2 times per week',
    duration: '20 minutes',
    monitoringMethod: 'Multisyllabic word list every 3 weeks.',
    status: 'planned',
    goals: [
      { id: 'sample-goal-s1', description: 'Decode multisyllabic words accurately', measure: 'Words correct out of 20', baseline: 14, target: 18, status: 'in-progress', progress: [] },
    ],
    ...base(d(-3)),
  };
  plans.push(marcusPlan, theoPlan, priyaPlan, lenaPlan, sofiaPlan);

  // ---------- Groups ----------
  const groups: ReadingGroup[] = [
    {
      id: 'sample-group-phonics',
      name: 'Early Phonics Group',
      studentIds: [lena.id, marcus.id],
      targetSkills: ['Letter sounds', 'Short vowels', 'Blending'],
      frequency: '3 times per week',
      durationMinutes: 25,
      schedule: [
        { id: 'sample-slot-1', day: 'Mon', start: '09:15' },
        { id: 'sample-slot-2', day: 'Wed', start: '09:15' },
        { id: 'sample-slot-3', day: 'Fri', start: '09:15' },
      ],
      location: 'Reading room',
      notes: 'Fictional sample group.',
      active: true,
      ...base(d(-56)),
    },
    {
      id: 'sample-group-fluency',
      name: 'Fluency Builders',
      studentIds: [theo.id, priya.id, sofia.id],
      targetSkills: ['Fluency', 'Phrasing', 'Vowel teams'],
      frequency: '2 times per week',
      durationMinutes: 30,
      schedule: [
        { id: 'sample-slot-4', day: 'Tue', start: '13:30' },
        { id: 'sample-slot-5', day: 'Thu', start: '13:30' },
      ],
      location: 'Room 12',
      active: true,
      ...base(d(-50)),
    },
  ];

  // ---------- Sessions ----------
  const sessions: SessionLog[] = [];
  const perf = defaultSettings().ratingScales.find((s) => s.id === 'session')!.labels;
  const addS = (s: Omit<SessionLog, 'id' | 'createdAt' | 'updatedAt' | 'isSample'>) =>
    sessions.push({ id: sid('session'), ...base(s.date), createdAt: ts(s.date, 16, seq % 60), ...s });
  const marcusActs = [
    ['Short vowels', 'Sound boxes with CVC words', 'Explicit phonics instruction'],
    ['Short vowels', 'Word building with letter tiles', 'Word chains'],
    ['Consonant blends', 'Blend sort and decodable reader', 'Guided practice'],
    ['Fluency', 'Repeated reading of decodable text', 'Repeated reading'],
  ];
  for (let w = 8; w >= 0; w--) {
    for (const dayOffset of [0, 2]) {
      const date = d(-w * 7 - dayOffset - 1);
      const act = marcusActs[(w + dayOffset) % marcusActs.length];
      addS({
        studentId: marcus.id,
        date,
        startTime: '10:00',
        durationMinutes: 30,
        skill: act[0],
        activity: act[1],
        strategy: act[2],
        performance: perf[Math.min(3, Math.floor((8 - w) / 3) + (dayOffset ? 0 : 1))],
        planId: marcusPlan.id,
        notes: w === 4 && dayOffset === 0 ? 'Mixed up short e and short i in word chains.' : undefined,
        nextSteps: w === 4 && dayOffset === 0 ? 'Add mouth-position cue cards for e / i.' : undefined,
      });
    }
  }
  for (let w = 8; w >= 0; w -= 1) {
    const date = d(-w * 7 - 3);
    addS({
      studentId: theo.id,
      date,
      startTime: '13:30',
      durationMinutes: 20,
      skill: w % 2 ? 'Fluency' : 'Vowel teams',
      activity: w % 2 ? 'Repeated reading with phrase-cued text' : 'Vowel team word sort and sentence reading',
      strategy: w % 2 ? 'Repeated reading' : 'Explicit phonics instruction',
      performance: perf[w > 5 ? 1 : 2],
      planId: theoPlan.id,
    });
  }
  for (let w = 7; w >= 0; w -= 1) {
    const date = d(-w * 7 - 2);
    addS({
      studentId: priya.id,
      date,
      startTime: '11:00',
      durationMinutes: 25,
      skill: 'Making inferences',
      activity: w % 2 ? 'Think-aloud with picture book' : 'Question-answer relationships with short text',
      strategy: 'Think-alouds',
      performance: perf[w > 4 ? 1 : 2],
      planId: priyaPlan.id,
    });
  }
  // Group sessions
  for (let w = 7; w >= 0; w--) {
    const gid = `sample-gs-ph-${w}`;
    const date = d(-w * 7 - 4);
    for (const st of [lena, marcus]) {
      const absent = w === 3 && st === lena;
      addS({
        studentId: st.id,
        date,
        startTime: '09:15',
        durationMinutes: 25,
        skill: w % 2 ? 'Letter sounds' : 'Blending',
        activity: w % 2 ? 'Letter-sound sort and mirror practice' : 'Onset-rime blending game',
        strategy: 'Multisensory practice',
        performance: absent ? undefined : perf[st === lena ? 1 : 2],
        groupId: 'sample-group-phonics',
        groupSessionId: gid,
        attendance: absent ? 'absent' : 'present',
      });
    }
  }
  for (let w = 6; w >= 0; w--) {
    const gid = `sample-gs-fl-${w}`;
    const date = d(-w * 7 - 5);
    for (const st of [theo, priya, sofia]) {
      addS({
        studentId: st.id,
        date,
        startTime: '13:30',
        durationMinutes: 30,
        skill: 'Fluency',
        activity: 'Readers theater rehearsal',
        strategy: 'Repeated reading',
        performance: perf[st === theo ? 2 : 3],
        groupId: 'sample-group-fluency',
        groupSessionId: gid,
        attendance: 'present',
      });
    }
  }

  // ---------- Resources (original sample content) ----------
  const resources: Resource[] = [
    {
      id: 'sample-res-1',
      title: 'Sound boxes routine',
      type: 'activity',
      category: 'Phonemic awareness',
      content:
        'Draw three or four boxes. Say a word, have the student push a counter into a box for each sound, then replace counters with letters. Use for segmenting and spelling CVC words.',
      tags: ['segmenting', 'CVC', 'multisensory'],
      ...base(d(-50)),
    },
    {
      id: 'sample-res-2',
      title: 'Repeated reading procedure',
      type: 'strategy',
      category: 'Fluency',
      content:
        '1. Model reading the passage aloud.\n2. Student reads the same passage 3 times, with brief feedback after each read.\n3. Chart words correct per minute for the first and final read.\n4. Discuss phrasing and expression, not only speed.',
      tags: ['fluency', 'prosody'],
      ...base(d(-48)),
    },
    {
      id: 'sample-res-3',
      title: 'Practice passage: The Little Boat (original sample text)',
      type: 'passage',
      category: 'Passages',
      content:
        'Ben has a little red boat. He sets it on the pond. The wind is soft, and the boat drifts past the reeds. A frog sits on a log and looks at the boat. "Will it sink?" asks Ben. The boat bobs up and down, but it does not sink. Ben grins and claps his hands.',
      tags: ['grade 1', 'short vowels', 'sample'],
      ...base(d(-45)),
    },
    {
      id: 'sample-res-4',
      title: 'Text evidence sentence frames',
      type: 'resource',
      category: 'Comprehension',
      content: 'I think ___ because the text says ___.\nThe clue ___ helps me know ___.\nThe character feels ___. I know this because ___.',
      tags: ['inference', 'discussion'],
      ...base(d(-40)),
    },
    {
      id: 'sample-res-5',
      title: 'Parent meeting notes template',
      type: 'note',
      category: 'Planning',
      content: 'Strengths observed:\nCurrent focus skills:\nHow progress is being monitored:\nIdeas for reading at home:\nNext review date:',
      tags: ['meetings'],
      ...base(d(-30)),
    },
  ];

  // ---------- Fluency Passage Library (1.2): word-level readings and repeated reading practice ----------
  const libPassage = (id: string) => fromBuiltIn(BUILT_IN_PASSAGES.find((p) => p.id === id)!);
  const reading = (studentId: string, date: string, passageId: string, seconds: number, last: number, errors: [number, WordMark['type']][], sc: number[] = []) => {
    const passage = libPassage(passageId);
    const marks: WordMark[] = [...errors.map(([wordIndex, type]) => ({ wordIndex, type })), ...sc.map((wordIndex) => ({ wordIndex, type: 'substitution' as const, selfCorrected: true }))];
    const score = scoreReading({ totalWords: passage.wordCount, lastWordIndex: last, marks, elapsedSeconds: seconds, plannedSeconds: 60, rules: DEFAULT_RULES });
    return { studentId, date, passage, plannedSeconds: 60, lastWordIndex: last, marks, rules: DEFAULT_RULES, score };
  };
  const formalReading = (r: ReturnType<typeof reading>, purpose: AssessmentPurpose, notes?: string) =>
    addA({
      studentId: r.studentId,
      templateId: 'tpl-fluency',
      category: 'fluency',
      date: r.date,
      assessmentType: PURPOSE_LABEL[purpose],
      values: {},
      notes,
      fluency: {
        passage: r.passage.title,
        passageLevel: GRADE_LABEL[r.passage.grade],
        seconds: r.score.elapsedSeconds,
        wordsAttempted: r.score.wordsAttempted,
        errors: r.score.countedErrors,
        wcpm: r.score.wcpm,
        accuracy: r.score.accuracy,
        details: detailsFor(r, purpose),
      },
    });
  formalReading(reading(theo.id, d(-21), 'flp-3-02', 60, 71, [[8, 'substitution'], [19, 'hesitation'], [33, 'omission'], [47, 'mispronunciation'], [60, 'substitution']], [25]), 'progress-monitoring', 'Fictional sample. Word-by-word on longer sentences.');
  formalReading(reading(theo.id, d(-4), 'flp-3-09', 60, 81, [[12, 'substitution'], [40, 'mispronunciation'], [66, 'teacher-supplied']], [28, 52]), 'progress-monitoring', 'Fictional sample. Better phrasing; two self-corrections.');

  // Quick Phonics Assessment (1.3): fictional results. `wrong` lists item numbers (1-based) read incorrectly per task.
  const quickPhonics = (
    studentId: string,
    date: string,
    form: PhonicsForm,
    sets: number[],
    wrong: Record<string, (number | [number, ErrorCategory, string?])[]>,
    configName: string | undefined,
    notes?: string,
  ) => {
    const responses: Record<string, ItemResponse> = {};
    for (const t of form.tasks.filter((x) => sets.includes(x.skillSet))) {
      const miss = new Map((wrong[t.id] ?? []).map((w) => (Array.isArray(w) ? [w[0], w] : [w, [w, t.defaultError]])) as [number, [number, ErrorCategory, string?]][]);
      t.items.forEach((it, i) => {
        const m = miss.get(i + 1);
        if (t.scoring.method === 'parts') responses[it.id] = { ...responseForPoints(t, it.id, m ? (i % 2 ? 1 : 0) : 2), ...(m ? { errorCategory: m[1], response: m[2] } : {}) };
        else responses[it.id] = m ? { itemId: it.id, mark: 'incorrect', errorCategory: m[1], response: m[2] } : { itemId: it.id, mark: 'correct' };
      });
    }
    const details = detailsFrom({ studentId, date, mode: configName ? 'selected' : 'full', skillSets: sets, configName, form, responses, stoppedSets: [], setNotes: {}, notes });
    addA({ studentId, templateId: QPA_TEMPLATE_ID, category: 'phonics', date, assessmentType: configName ?? 'Full Phonics Assessment', values: resultValues(details.results), notes: details.notes, quickPhonics: details });
  };
  quickPhonics(
    marcus.id,
    d(-49),
    FORM_A,
    [1, 2, 3, 4, 5, 6],
    {
      s2a: [[11, 'short-vowel', '/ē/'], [16, 'short-vowel', '/ē/'], 24],
      s3a: [[7, 'short-vowel', 'pig'], [10, 'short-vowel', 'fex'], 5],
      s3b: [2, 4, [7, 'short-vowel', 'fip'], 8, 10],
      s4a: [2, 5, 7, 9, 10],
      s4b: [1, 2, 3, 5, 6, 7, 9],
      s5a: [3, 5, 7, 8, 9, 10],
      s5b: [1, 2, 3, 4, 5, 6, 7, 8],
      s6a: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      s6b: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    },
    'Beginning and short-vowel check',
    'Fictional sample. Confuses short e and short i; reads made-up words sound by sound.',
  );
  quickPhonics(
    marcus.id,
    d(-6),
    FORM_B,
    [1, 2, 3, 4, 5, 6],
    {
      s2a: [[21, 'short-vowel', '/ĭ/']],
      s3a: [[5, 'short-vowel', 'wit']],
      s3b: [2, [8, 'short-vowel', 'bip']],
      s4a: [5, 9],
      s4b: [2, 5, 8, 10],
      s5a: [8, 10],
      s5b: [3, 5, 7, 9],
      s6a: [2, 4, 5, 8, 9],
      s6b: [1, 2, 4, 5, 6, 7, 9],
    },
    'Beginning and short-vowel check',
    'Fictional sample. Blends CVC words smoothly now; silent e not yet secure.',
  );
  quickPhonics(lena.id, d(-20), FORM_A, [1, 2], { s1a: [3, 9, 13, 17, 20, 24], s2a: [2, 6, 9, 12, 15, 19, 22, 23, 26] }, 'Letter names and sounds', 'Fictional sample.');

  const practice: PracticeAttempt[] = [];
  const assignments: PassageAssignment[] = [];
  const pPassage = libPassage('flp-2-08');
  const asg: PassageAssignment = { id: sid('assign'), studentId: theo.id, passageId: pPassage.id, passageTitle: pPassage.title, kind: 'practice', targetReadings: 3, assignedDate: d(-10), status: 'active', ...base(d(-10)) };
  assignments.push(asg);
  (
    [
      [d(-10), 60, 63, [[5, 'substitution'], [22, 'hesitation'], [41, 'omission'], [55, 'substitution']]],
      [d(-8), 60, 77, [[22, 'hesitation'], [58, 'substitution']]],
    ] as [string, number, number, [number, WordMark['type']][]][]
  ).forEach(([date, secs, last, errs], i) => {
    const r = reading(theo.id, date, pPassage.id, secs, last, errs);
    practice.push({ id: sid('practice'), studentId: theo.id, passageId: pPassage.id, passageTitle: pPassage.title, passageText: pPassage.text, assignmentId: asg.id, attemptNumber: i + 1, date, plannedSeconds: 60, elapsedSeconds: secs, lastWordIndex: last, marks: r.marks, rules: DEFAULT_RULES, score: r.score, ...base(date) });
  });

  return {
    students,
    templates: [],
    benchmarks: [],
    skillCategories: [],
    skills: [],
    assessments,
    skillRecords,
    plans,
    sessions,
    groups,
    resources,
    fluencyPractice: practice,
    passageAssignments: assignments,
    passageCollections: [
      { id: sid('collection'), name: 'Warm-up reads', passageIds: ['flp-k-01', 'flp-k-02', 'flp-1-01', 'flp-2-01', 'flp-2-02'], ...base(d(-30)) },
      { id: sid('collection'), name: 'Grade 3 check-ins', passageIds: ['flp-3-01', 'flp-3-03', 'flp-3-05', 'flp-3-08'], ...base(d(-25)) },
    ],
  } as unknown as BackupData;
}

/** Sample dataset packaged as a backup file (used for SAMPLE-DATA.json). */
export function buildSampleBackup(today = todayISO()): BackupFile {
  return {
    app: BACKUP_APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    settings: null,
    data: buildSampleData(today),
  };
}

export async function isSampleLoaded(): Promise<boolean> {
  return (await db.students.filter((s) => s.isSample === true).count()) > 0;
}

/** Add the sample dataset alongside existing records (never replaces user records). */
export async function loadSampleData(): Promise<number> {
  if (await isSampleLoaded()) return 0;
  const data = buildSampleData();
  let n = 0;
  await db.transaction('rw', DATA_TABLES.map((t) => db.table(t)), async () => {
    for (const t of DATA_TABLES) {
      const rows = data[t] ?? [];
      if (rows.length) {
        await db.table(t).bulkPut(rows);
        n += rows.length;
      }
    }
  });
  await setMeta('sampleLoaded', true);
  return n;
}
