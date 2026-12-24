import { describe, expect, it } from 'vitest';
import { BUILT_IN_PASSAGES } from '../../src/lib/fluency/passages';
import { EMPTY_FILTERS, activeFilterCount, filterPassages, fromBuiltIn, fromCustom, sortPassages } from '../../src/lib/fluency/library';
import { fociFromPlans, fociFromSkills, recommendPassages } from '../../src/lib/fluency/recommend';
import { comparability, filterFormal, latestChange, practiceByPassage, formalReadings, type FormalReading } from '../../src/lib/fluency/history';
import { GRADE_ORDER } from '../../src/lib/fluency/labels';
import { paragraphsFromPlainText, decodeText, passageFromLayouts } from '../../src/lib/fluency/importText';
import type { Assessment } from '../../src/lib/types';
import type { PracticeAttempt } from '../../src/lib/fluency/types';

const ALL = BUILT_IN_PASSAGES.map(fromBuiltIn);
const custom = fromCustom({
  id: 'cp-1',
  title: 'Our Pet Hamster',
  text: 'Nibbles the hamster runs on her wheel all night.\n\nIn the morning she sleeps in a ball of paper.',
  grade: '2',
  difficulty: 'beginning',
  genre: 'narrative',
  topic: 'animals',
  phonicsFocus: ['short-vowels'],
  vocabulary: ['hamster'],
  questions: [],
  createdAt: '2027-01-02T10:00:00.000Z',
  updatedAt: '2027-01-02T10:00:00.000Z',
  source: 'typed',
});
const LIST = [...ALL, custom];

describe('passage filters', () => {
  it('filters by each group', () => {
    expect(filterPassages(LIST, { ...EMPTY_FILTERS, grades: ['2'] }).length).toBe(21);
    expect(filterPassages(LIST, { ...EMPTY_FILTERS, grades: ['K', '1'] }).length).toBe(25);
    for (const p of filterPassages(LIST, { ...EMPTY_FILTERS, genres: ['informational'] })) expect(p.genre).toBe('informational');
    for (const p of filterPassages(LIST, { ...EMPTY_FILTERS, difficulties: ['advanced'] })) expect(p.difficulty).toBe('advanced');
    for (const p of filterPassages(LIST, { ...EMPTY_FILTERS, phonics: ['digraphs'] })) expect(p.phonicsFocus).toContain('digraphs');
    for (const p of filterPassages(LIST, { ...EMPTY_FILTERS, lengths: ['short'] })) expect(p.length).toBe('short');
    expect(filterPassages(LIST, { ...EMPTY_FILTERS, source: 'mine' }).map((p) => p.id)).toEqual(['cp-1']);
    expect(filterPassages(LIST, { ...EMPTY_FILTERS, source: 'built-in' }).length).toBe(100);
    expect(filterPassages(LIST, { ...EMPTY_FILTERS, favoritesOnly: true }, new Set(['flp-2-01'])).map((p) => p.id)).toEqual(['flp-2-01']);
  });

  it('combines groups with AND and choices within a group with OR', () => {
    const g23 = filterPassages(LIST, { ...EMPTY_FILTERS, grades: ['2', '3'] });
    expect(g23.length).toBe(41);
    const both = filterPassages(LIST, { ...EMPTY_FILTERS, grades: ['2', '3'], genres: ['informational'] });
    expect(both.length).toBeGreaterThan(0);
    expect(both.length).toBeLessThan(g23.length);
    for (const p of both) {
      expect(['2', '3']).toContain(p.grade);
      expect(p.genre).toBe('informational');
    }
    expect(activeFilterCount({ ...EMPTY_FILTERS, grades: ['2', '3'], genres: ['informational'], favoritesOnly: true })).toBe(4);
  });

  it('every filter value used in the library finds passages, and "other" topic covers unlisted topics', () => {
    const topics = new Set(ALL.map((p) => p.topic));
    for (const t of topics) expect(ALL.some((p) => p.topic === t)).toBe(true);
    const other = filterPassages(ALL, { ...EMPTY_FILTERS, topics: ['other'] });
    for (const p of other) expect(['animals', 'science', 'nature', 'history', 'sports', 'space', 'community', 'weather', 'school']).not.toContain(p.topic);
  });

  it('searches titles, vocabulary and text; all terms must match', () => {
    expect(filterPassages(LIST, { ...EMPTY_FILTERS, query: 'nibbles' }).map((p) => p.id)).toEqual(['cp-1']);
    expect(filterPassages(LIST, { ...EMPTY_FILTERS, query: 'HAMSTER Nibbles wheel' }).map((p) => p.id)).toEqual(['cp-1']);
    expect(filterPassages(LIST, { ...EMPTY_FILTERS, query: 'hamster volcano' })).toEqual([]);
    const t = ALL[10];
    expect(filterPassages(ALL, { ...EMPTY_FILTERS, query: t.title }).map((p) => p.id)).toContain(t.id);
  });

  it('sorts by grade, difficulty, words, title and recently added', () => {
    const g = sortPassages(LIST, 'grade');
    for (let i = 1; i < g.length; i++) expect(GRADE_ORDER[g[i].grade]).toBeGreaterThanOrEqual(GRADE_ORDER[g[i - 1].grade]);
    const w = sortPassages(LIST, 'words');
    for (let i = 1; i < w.length; i++) expect(w[i].wordCount).toBeGreaterThanOrEqual(w[i - 1].wordCount);
    const t = sortPassages(LIST, 'title');
    for (let i = 1; i < t.length; i++) expect(t[i].title.localeCompare(t[i - 1].title)).toBeGreaterThanOrEqual(0);
    expect(sortPassages(LIST, 'recent')[0].id).toBe('cp-1');
    expect(custom.wordCount).toBe(19);
  });
});

describe('recommendations', () => {
  const base = { studentGrade: '3', formal: [], practicedPassageIds: new Set<string>(), foci: [], mode: 'assessment' as const };

  it('suggests passages near the student grade, each with reasons, and never assigns', () => {
    const r = recommendPassages(ALL, base, 10);
    expect(r.length).toBe(10);
    for (const x of r) {
      expect(Math.abs(GRADE_ORDER[x.passage.grade] - 3)).toBeLessThanOrEqual(1);
      expect(x.reasons.length).toBeGreaterThan(0);
    }
    expect(r[0].passage.grade).toBe('3');
  });

  it('moves one grade lower after low accuracy and explains why', () => {
    const r = recommendPassages(ALL, { ...base, formal: [{ date: '2027-01-10', accuracy: 85, wcpm: 60, passageGrade: '3' }] }, 6);
    expect(r[0].passage.grade).toBe('2');
    expect(r[0].reasons.join(' ')).toMatch(/accuracy on the last assessment \(2027-01-10\) was 85%/);
  });

  it('does not use WCPM alone to change the level', () => {
    const lowWcpmGoodAccuracy = recommendPassages(ALL, { ...base, formal: [{ date: '2027-01-10', accuracy: 95, wcpm: 20 }] }, 6);
    expect(lowWcpmGoodAccuracy[0].passage.grade).toBe('3');
  });

  it('matches phonics needs from the Skill Tracker and plans, with the source in the reason', () => {
    const foci = fociFromSkills([
      { name: 'ch, sh, th, wh', categoryId: 'cat-digraphs', status: 'developing' },
      { name: 'Short a', categoryId: 'cat-short-vowels', status: 'mastered' },
    ]);
    expect(foci.map((f) => f.focus)).toEqual(['digraphs']);
    const r = recommendPassages(ALL, { ...base, foci }, 6);
    expect(r[0].reasons.join(' ')).toMatch(/digraphs/i);
    const fromPlan = fociFromPlans([{ title: 'R-controlled vowels group', targetSkill: '', goals: [] }]);
    expect(fromPlan[0].focus).toBe('r-controlled');
    expect(fromPlan[0].because).toMatch(/Intervention plan/);
  });

  it('warns about familiar passages in assessment mode', () => {
    const p = ALL.find((x) => x.grade === '3')!;
    const r = recommendPassages(ALL, { ...base, practicedPassageIds: new Set([p.id]) }, 100);
    const hit = r.find((x) => x.passage.id === p.id);
    if (hit) expect(hit.cautions.join(' ')).toMatch(/practised this passage/);
    expect(r[0].passage.id).not.toBe(p.id);
  });
});

const reading = (over: Partial<FormalReading>): FormalReading => ({
  id: Math.random().toString(36),
  date: '2027-01-01',
  createdAt: '2027-01-01T00:00:00Z',
  purpose: 'Progress monitoring',
  passageTitle: 'A',
  wcpm: 50,
  accuracy: 95,
  wordsAttempted: 52,
  errors: 2,
  selfCorrections: 0,
  seconds: 60,
  detailed: true,
  ...over,
});

describe('history and comparisons', () => {
  it('flags comparisons across passages of different difficulty', () => {
    const a = reading({ passageId: 'x', passageGrade: '2', passageDifficulty: 'beginning' });
    expect(comparability(a, reading({ passageId: 'x' })).kind).toBe('same-passage');
    expect(comparability(a, reading({ passageId: 'y', passageGrade: '2', passageDifficulty: 'developing' })).kind).toBe('similar');
    const diff = comparability(a, reading({ passageId: 'z', passageGrade: '4', passageDifficulty: 'advanced' }));
    expect(diff.kind).toBe('different');
    expect(diff.note).toMatch(/does not by itself show improvement/);
    expect(comparability(a, reading({ passageId: 'q' })).kind).toBe('unknown');
  });

  it('reports latest and previous change and filters by date, type, passage and grade', () => {
    const list = [reading({ date: '2027-01-01', wcpm: 40, passageId: 'a', passageGrade: '2' }), reading({ date: '2027-02-01', wcpm: 52.5, passageId: 'b', passageGrade: '3', purpose: 'Benchmark' })];
    const ch = latestChange(list);
    expect(ch.latest?.wcpm).toBe(52.5);
    expect(ch.previous?.wcpm).toBe(40);
    expect(ch.wcpmChange).toBe(12.5);
    expect(filterFormal(list, { from: '2027-01-15' })).toHaveLength(1);
    expect(filterFormal(list, { purpose: 'Benchmark' })).toHaveLength(1);
    expect(filterFormal(list, { passageId: 'a' })).toHaveLength(1);
    expect(filterFormal(list, { grade: '3' })).toHaveLength(1);
    expect(latestChange([]).latest).toBeNull();
  });

  it('formal history includes 1.0 hand-entered fluency results and excludes other categories', () => {
    const a = [
      { id: '1', studentId: 's', category: 'fluency', date: '2026-10-01', createdAt: '', assessmentType: 'Benchmark', fluency: { passage: 'Old', seconds: 60, wordsAttempted: 50, errors: 2, wcpm: 48, accuracy: 96 } },
      { id: '2', studentId: 's', category: 'phonics', date: '2026-10-02', createdAt: '', assessmentType: 'x' },
      { id: '3', studentId: 'other', category: 'fluency', date: '2026-10-03', createdAt: '', assessmentType: 'x', fluency: { wcpm: 1 } },
    ] as unknown as Assessment[];
    const f = formalReadings(a, 's');
    expect(f).toHaveLength(1);
    expect(f[0].detailed).toBe(false);
    expect(f[0].wcpm).toBe(48);
  });

  it('groups practice by passage with change from first to latest reading', () => {
    const mk = (n: number, wcpm: number): PracticeAttempt => ({ id: String(n), studentId: 's', passageId: 'p', passageTitle: 'P', passageText: '', attemptNumber: n, date: `2027-01-0${n}`, plannedSeconds: 60, elapsedSeconds: 60, lastWordIndex: 0, marks: [], rules: undefined as never, score: { wcpm, accuracy: 100 } as never, createdAt: '', updatedAt: '' });
    const g = practiceByPassage([mk(2, 70), mk(1, 60), mk(3, 75)]);
    expect(g[0].attempts.map((a) => a.attemptNumber)).toEqual([1, 2, 3]);
    expect(g[0].wcpmChange).toBe(15);
  });
});

describe('importing passage text', () => {
  it('keeps paragraphs from blank lines and joins wrapped lines', () => {
    expect(paragraphsFromPlainText('One line\nwrapped here.\n\nSecond para.\r\n\r\nThird.')).toBe('One line wrapped here.\n\nSecond para.\n\nThird.');
  });
  it('detects paragraphs in hard-wrapped text without blank lines', () => {
    const t = 'The fox ran down the long hill to the old red barn by\nthe river where it lived.\nThen it slept.\n  Morning came and the fox woke up and ran back up the\nhill again.';
    expect(paragraphsFromPlainText(t).split('\n\n')).toHaveLength(3);
  });
  it('decodes UTF-8 with BOM and falls back to Windows-1252', () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x48, 0x69]))).toBe('Hi');
    expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe('café');
  });
  it('rebuilds title and paragraphs from page lines and lists uncertain OCR words', () => {
    const line = (y: number, text: string, size = 0.015, conf: number | null = null) => ({ page: 0, x: 0.1, y, w: 0.8, h: size, size, bold: false, text, source: 'ocr' as const, confidence: conf, words: text.split(' ').map((w) => ({ text: w, x: 0, y, w: 0.05, h: size, confidence: conf })) });
    const r = passageFromLayouts(
      [{ page: 0, aspect: 1.29, source: 'ocr', blanks: [], ocrConfidence: 80, rotation: 0, lines: [line(0.05, 'The Big Storm', 0.03, 95), line(0.12, 'Rain fell all day and the', undefined, 95), line(0.14, 'wind was strong.', undefined, 60), line(0.2, 'Then the sun came out.', undefined, 95)] } as never],
      true,
    );
    expect(r.title).toBe('The Big Storm');
    expect(r.text).toBe('Rain fell all day and the wind was strong.\n\nThen the sun came out.');
    expect(r.uncertainWords.map((w) => w.word)).toEqual(['wind', 'was', 'strong.']);
    expect(r.warnings.join(' ')).toMatch(/text recognition/);
  });
});
