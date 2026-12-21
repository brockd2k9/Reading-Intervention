import { describe, expect, it } from 'vitest';
import { layoutsFromPdf, page, pdf } from './pdfnode';
import { recognizeStructure, statedMax, questionPoints, parseAccepted } from '../../src/lib/importer/recognize';

const recognize = async (bytes: Uint8Array, name = 'assessment.pdf') => recognizeStructure({ pages: await layoutsFromPdf(bytes, name), fileName: name });

describe('score pattern helpers', () => {
  it('reads stated maximums in different formats', () => {
    expect(statedMax('Score: ____ / 10').max).toBe(10);
    expect(statedMax('Score ___ out of 26').max).toBe(26);
    expect(statedMax('Part B (20 points)').max).toBe(20);
    expect(statedMax('Total possible: 100 points').max).toBe(100);
    expect(statedMax('Percent correct: ____ %')).toEqual({ percent: true });
    expect(statedMax('Read the passage below.').max).toBeUndefined();
    // A date is not a score
    expect(statedMax('Date: 3/12/2026').max).toBeUndefined();
  });
  it('reads per-question points and accepted alternatives', () => {
    expect(questionPoints('Explain why. (2 points)')).toBe(2);
    expect(questionPoints('What is 3 + 4? [3]')).toBe(3);
    expect(questionPoints('Name a fruit.')).toBeUndefined();
    expect(parseAccepted('color / colour')).toEqual(['color', 'colour']);
    expect(parseAccepted('B or C')).toEqual(['B', 'C']);
  });
});

describe('structure recognition from a text PDF', () => {
  it('detects title, form, labels, sections, questions, kinds, points and the answer key', async () => {
    const bytes = pdf(
      page([
        ['Unit 3 Reading Comprehension Check', 18, true, 150],
        ['Form B', 11, false, 270],
        'Name: ______________________   Date: ____________',
        ['Section 1: Main Idea (Score: ____ / 3)', 13, true],
        '1. What is the main idea of the story? A. dogs B. cats C. birds D. fish',
        '2. Which sentence tells the main idea?',
        '   A. The dog ran.',
        '   B. Pets need care.',
        '   C. It was sunny.',
        '3. True or False: The story is about a farm. ____',
        ['Section 2: Vocabulary (Score: ____ / 4)', 13, true],
        '4. What does the word "huge" mean? ______________',
        '5. Write a word that means the opposite of "cold". ______________',
        '6. Explain why the girl was happy. Use details from the story. (2 points)',
        '   ________________________________________________',
        '   ________________________________________________',
        'Teacher comments: ________________________________',
      ]),
      page([
        ['Answer Key', 14, true],
        '1. B   2. B   3. False',
        '4. very big / large   5. hot',
      ]),
    );
    const r = await recognize(bytes, 'unit3.pdf');
    const t = r.template;
    expect(t.name).toBe('Unit 3 Reading Comprehension Check');
    expect(r.title.certainty).toBe('high');
    expect(t.type).toBe('comprehension');
    expect(t.form).toBe('Form B');
    expect(t.formLabels.map((f) => f.key).sort()).toEqual(['date', 'name']);
    expect(t.hasComments).toBe(true);

    expect(t.sections.map((s) => s.name)).toEqual(['Section 1: Main Idea', 'Section 2: Vocabulary']);
    expect(t.sections.map((s) => s.statedMax)).toEqual([3, 4]);
    expect(t.questions.map((q) => q.label)).toEqual(['1', '2', '3', '4', '5', '6']);
    const [s1, s2] = t.sections;
    expect(t.questions.filter((q) => q.sectionId === s1.id).map((q) => q.label)).toEqual(['1', '2', '3']);
    expect(t.questions.filter((q) => q.sectionId === s2.id).map((q) => q.label)).toEqual(['4', '5', '6']);

    const q = (l: string) => t.questions.find((x) => x.label === l)!;
    expect(q('1').kind).toBe('multiple-choice');
    expect(q('1').options).toEqual(['A', 'B', 'C', 'D']);
    expect(q('1').optionText?.C).toBe('birds');
    expect(q('2').kind).toBe('multiple-choice');
    expect(q('2').options).toEqual(['A', 'B', 'C']);
    expect(q('2').optionText?.B).toBe('Pets need care.');
    expect(q('3').kind).toBe('true-false');
    expect(q('6').kind).toBe('written');
    expect(q('6').points).toBe(2);
    expect(q('4').points).toBe(1);
    expect(q('4').detection?.notes.join(' ')).toMatch(/1 point assumed/);

    // Answer key from page 2, nothing invented for question 6
    expect(q('1').answerKey?.accepted).toEqual(['B']);
    expect(q('3').answerKey?.accepted).toEqual(['F']);
    expect(q('4').answerKey?.accepted).toEqual(['very big', 'large']);
    expect(q('5').answerKey?.accepted).toEqual(['hot']);
    expect(q('6').answerKey).toBeUndefined();

    // Stated section 2 total (4) does not match detected 1+1+2 = 4 -> no issue; section 1: 3 = 3
    expect(r.issues.filter((i) => /does not match|add up/.test(i))).toEqual([]);
    // Answer regions exist where blanks were printed
    expect(q('4').answerRegion).toBeDefined();
    expect(q('4').answerRegion!.x).toBeGreaterThan(0.3); // the blank after the prompt, not the prompt
    expect(q('6').answerRegion!.h).toBeGreaterThan(0.03); // spans the written lines
    expect(q('1').optionRegions && Object.keys(q('1').optionRegions!)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('detects a spelling test with 20 words and points from the section total', async () => {
    const rows: string[] = [];
    for (let i = 1; i <= 10; i++) rows.push(`${i}. ________________          ${i + 10}. ________________`);
    const bytes = pdf(page([['Weekly Spelling Test', 18, true, 200], 'Name: ____________________', 'Score: ______ out of 40', ...rows]));
    const r = await recognize(bytes);
    const t = r.template;
    expect(t.type).toBe('spelling');
    expect(t.questions).toHaveLength(20);
    expect(t.questions.every((q) => q.kind === 'spelling')).toBe(true);
    expect(t.questions.map((q) => Number(q.label)).sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    // No answer key printed: nothing invented, issue reported
    expect(t.questions.every((q) => !q.answerKey)).toBe(true);
    expect(r.issues.some((i) => /No answer key/.test(i))).toBe(true);
    // Stated total 40 vs 20 x 1 point -> flagged, not silently changed
    expect(r.issues.some((i) => /total of 40/.test(i))).toBe(true);
  });

  it('maps phonics skill sets and letter grids to item questions', async () => {
    const bytes = pdf(
      page([
        ['Phonics Skills Inventory', 18, true, 180],
        ['Skill Set 1: Letter Names', 13, true],
        'Point to each letter and ask the student to name it. Score: ____ / 8',
        'm  s  t  a  p  f  i  n',
        ['Skill Set 3: VC and CVC Words', 13, true],
        'Ask the student to read each word. Score: ____ / 6',
        'at  in  up  cat  sit  hop',
        ['Skill Set 6: Silent e', 13, true],
        'cake  bike  rope  cute',
      ]),
    );
    const r = await recognize(bytes);
    const t = r.template;
    expect(t.type).toBe('phonics');
    expect(t.sections.map((s) => s.skillSet)).toEqual([1, 3, 6]);
    const counts = t.sections.map((s) => t.questions.filter((q) => q.sectionId === s.id).length);
    expect(counts).toEqual([8, 6, 4]);
    expect(t.questions.filter((q) => q.sectionId === t.sections[1].id).map((q) => q.prompt)).toEqual(['at', 'in', 'up', 'cat', 'sit', 'hop']);
    expect(t.questions.every((q) => q.kind === 'item')).toBe(true);
    expect(t.sections.map((s) => s.statedMax)).toEqual([8, 6, undefined]);
  });

  it('distributes a stated section maximum across unnumbered-point questions', async () => {
    const bytes = pdf(
      page([
        ['Math Facts Quiz', 18, true, 220],
        ['Part A (10 points)', 13, true],
        '1. 3 + 4 = ______',
        '2. 9 - 5 = ______',
        '3. 6 + 6 = ______',
        '4. 8 - 2 = ______',
        '5. 7 + 1 = ______',
      ]),
    );
    const t = (await recognize(bytes)).template;
    expect(t.type).toBe('math');
    expect(t.questions.every((q) => q.kind === 'numeric')).toBe(true);
    expect(t.questions.map((q) => q.points)).toEqual([2, 2, 2, 2, 2]);
    expect(t.questions[0].detection?.notes.join(' ')).toMatch(/2 points each/);
  });

  it('reports ambiguous structure honestly instead of guessing', async () => {
    const bytes = pdf(page(['Please bring your library book on Friday.', 'Thank you for your help this week.']));
    const r = await recognize(bytes, 'reading-notes.pdf');
    expect(r.template.questions).toHaveLength(0);
    expect(r.issues.some((i) => /No questions were detected/.test(i))).toBe(true);
    expect(r.template.type).toBe('general');
  });

  it('flags missing question numbers and mismatched section totals', async () => {
    const bytes = pdf(
      page([
        ['Vocabulary Check', 18, true, 220],
        ['Section A: Synonyms (Score ___ / 5)', 13, true],
        '1. A word that means big: ______',
        '2. A word that means fast: ______',
        '4. A word that means happy: ______',
      ]),
    );
    const r = await recognize(bytes);
    expect(r.template.type).toBe('vocabulary');
    expect(r.issues.some((i) => /question 3 was not found/.test(i))).toBe(true);
    expect(r.issues.some((i) => /says 5 points.*add up to 3/.test(i))).toBe(true);
    expect(r.template.sections[0].detection?.certainty).toBe('low');
  });

  it('keeps multi-page structure, removing repeated headers and footers', async () => {
    const header = ['Grade 2 Assessment Packet', 9, false, 54] as [string, number, boolean, number];
    const bytes = pdf(
      page([header, ['Spelling and Words', 18, true, 200], ['Part 1', 13, true], '1. ______', '2. ______', ['Page 1 of 2', 9, false, 280]]),
      page([header, ['Part 2', 13, true], '1. ______', '2. ______', '3. ______', ['Page 2 of 2', 9, false, 280]]),
    );
    const r = await recognize(bytes);
    const t = r.template;
    expect(t.name).toBe('Spelling and Words');
    expect(t.sections.map((s) => s.name)).toEqual(['Part 1', 'Part 2']);
    expect(t.questions.map((q) => q.label)).toEqual(['1', '2', '1', '2', '3']);
    expect(t.questions.filter((q) => q.sectionId === t.sections[1].id).every((q) => q.answerRegion?.page === 1)).toBe(true);
    expect(t.layout?.pageCount).toBe(2);
  });

  it('groups sub-parts as tasks', async () => {
    const bytes = pdf(
      page([
        ['Story Questions', 18, true, 220],
        '1. Who is the main character? ______________',
        '2. Answer both parts.',
        '   a) Where does the story happen? ______________',
        '   b) When does the story happen? ______________',
      ]),
    );
    const t = (await recognize(bytes)).template;
    expect(t.questions.map((q) => q.label)).toEqual(['1', '2a', '2b']);
    const task = t.sections[0].tasks.find((x) => x.name === 'Question 2: Answer both parts.');
    expect(task).toBeDefined();
    expect(t.questions.filter((q) => q.taskId === task!.id).map((q) => q.label)).toEqual(['2a', '2b']);
  });

  it('keeps the Date field on its own line when a score blank sits just below it', async () => {
    const r = await recognize(
      pdf(page([['Phonics Skills Check', 20, true, 200], 'Name: ____________________   Date: ______________', ['Skill Set 3: VC and CVC   Score: ____ / 4', 13, true], '1. Write the word: cat   ____________________'])),
    );
    const name = r.template.formLabels.find((f) => f.key === 'name')!.region;
    const date = r.template.formLabels.find((f) => f.key === 'date')!.region;
    expect(Math.abs(date.y - name.y)).toBeLessThan(0.005);
    expect(date.w).toBeGreaterThan(0.1);
    expect(r.template.sections[0].statedMax).toBe(4);
  });
});
