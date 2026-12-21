import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeOcr, getOcr, scanOf, type Writing } from './ocrnode';
import { layoutsFromPdf, page, pdf } from './pdfnode';
import { recognizeStructure } from '../../src/lib/importer/recognize';
import { extractResponses, parseWrittenDate, suggestStudents, detectMark, rankTemplates } from '../../src/lib/importer/extract';
import { gradeItem } from '../../src/lib/importer/grading';
import { openDocument } from '../../src/lib/importer/document';
import { makeTextPdf, type PdfLine } from '../../src/lib/importer/selftest';
import type { ImportTemplate } from '../../src/lib/importer/types';

afterAll(closeOcr);

const blankRows: Parameters<typeof page>[0] = [
  ['Weekly Spelling Test', 20, true, 190],
  'Name: ____________________   Date: ______________',
  ['Part 1: Spelling Words', 14, true],
  '1. ____________________',
  '2. ____________________',
  '3. ____________________',
  '4. ____________________',
  ['Part 2: Word Meaning', 14, true],
  '5. Which word has a digraph?   A. ship   B. sip   C. sap',
  '6. Which word is a noun?   A. run   B. dog   C. fast',
];
const blankPdf = pdf(page(blankRows));
let template: ImportTemplate;
const truth: Record<string, string | null> = { '1': 'ship', '2': 'chop', '3': null, '4': 'thin', '5': 'A', '6': 'B' };

beforeAll(async () => {
  const r = recognizeStructure({ pages: await layoutsFromPdf(blankPdf), fileName: 'blank.pdf' });
  template = r.template;
  const keys: Record<string, string> = { '1': 'ship', '2': 'chop', '3': 'whale', '4': 'thin', '5': 'A', '6': 'B' };
  for (const q of template.questions) q.answerKey = { accepted: [keys[q.label]] };
});

const q = (label: string) => template.questions.find((x) => x.label === label)!;
/** Handwriting placed where a student would write, from the template's own answer areas. */
function studentWriting(): Writing[] {
  const w: Writing[] = [];
  const name = template.formLabels.find((f) => f.key === 'name')!.region;
  const date = template.formLabels.find((f) => f.key === 'date')!.region;
  w.push({ text: 'Ana Lopez', x: name.x * 612 + 6, y: (name.y + name.h) * 792 - 5 });
  w.push({ text: '3/14/2026', x: date.x * 612 + 4, y: (date.y + date.h) * 792 - 5 });
  for (const label of ['1', '2', '4']) {
    const r = q(label).answerRegion!;
    w.push({ text: truth[label]!, x: r.x * 612 + 12, y: (r.y + r.h) * 792 - 5, size: 18 });
  }
  for (const label of ['5', '6']) {
    const o = q(label).optionRegions![truth[label]!];
    w.push({ text: '', circle: true, x: (o.x + o.w / 2) * 612, y: (o.y + o.h / 2) * 792 });
  }
  return w;
}

describe('template detection used for matching', () => {
  it('finds answer areas and choice positions in the blank form', () => {
    expect(template.questions.map((x) => x.label)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(q('5').kind).toBe('multiple-choice');
    expect(Object.keys(q('5').optionRegions ?? {})).toEqual(['A', 'B', 'C']);
    expect(template.formLabels.map((f) => f.key).sort()).toEqual(['date', 'name']);
  });
  it('ranks the right template for a copy', async () => {
    const other = { ...template, id: 'other', layout: { ...template.layout!, fingerprint: 'math facts addition subtraction quiz numbers' } };
    const text = (await layoutsFromPdf(blankPdf))[0].lines.map((l) => l.text).join(' ');
    const ranked = rankTemplates(text, [other, template]);
    expect(ranked[0].template.id).toBe(template.id);
    expect(ranked[0].score).toBeGreaterThan(0.9);
    expect(ranked[1].score).toBeLessThan(0.2);
  });
});

describe('reading completed copies', () => {
  it('reads a handwritten scan: name, date, words, blank and circled choices', async () => {
    const res = await extractResponses(await scanOf(blankPdf, studentWriting()), template, { getOcr });
    expect(res.pages[0].aligned).toBe(true);
    // Handwritten names are matched loosely and always confirmed by the teacher.
    expect(res.header.name?.text?.toLowerCase().replace(/\s+/g, '')).toBe('analopez');
    expect(suggestStudents(res.header.name?.text, [{ id: 'a', firstName: 'Ana', lastName: 'Lopez' }, { id: 'b', firstName: 'Ben', lastName: 'Ortiz' }]).map((x) => x.student.id)).toEqual(['a']);
    expect(parseWrittenDate(res.header.date?.text)).toBe('2026-03-14');
    const got = Object.fromEntries(template.questions.map((x) => [x.label, res.responses[x.id]]));
    expect(got['1'].recognized).toBe('ship');
    expect(got['2'].recognized).toBe('chop');
    expect(got['3'].blank).toBe(true);
    expect(got['4'].recognized).toBe('thin');
    expect(got['5']).toMatchObject({ source: 'mark-detection', recognized: 'A' });
    expect(got['6']).toMatchObject({ source: 'mark-detection', recognized: 'B' });
    expect(got['1'].crop?.startsWith('data:image/png')).toBe(true);
  }, 120_000);

  it('never auto-grades a misread: on a poor scan every automatic result is right, the rest are flagged', async () => {
    const res = await extractResponses(await scanOf(blankPdf, studentWriting(), { skew: 1.5, noise: 0.008, fade: 0.3 }), template, { getOcr });
    let auto = 0;
    for (const x of template.questions) {
      const g = gradeItem(x, res.responses[x.id], template.rules);
      const right = truth[x.label] === null ? g.outcome === 'unanswered' : g.outcome === (truth[x.label] === x.answerKey!.accepted[0] ? 'correct' : 'incorrect');
      if (g.status === 'auto') {
        auto++;
        expect(right, `question ${x.label} auto-graded wrongly (${g.recognized})`).toBe(true);
      } else expect(g.status).toBe('uncertain');
    }
    expect(auto).toBeGreaterThanOrEqual(3); // most of a readable scan is still handled automatically
  }, 120_000);

  it('reads typed answers from a digitally completed PDF exactly (no OCR)', async () => {
    const base = page(blankRows);
    const typed: PdfLine[] = [...base, { text: 'Ben Ortiz', x: 100, y: 78, size: 11 }];
    const add = (label: string, text: string) => {
      const r = q(label).answerRegion!;
      typed.push({ text, x: r.x * 612 + 10, y: (r.y + r.h) * 792 - 4, size: 11 });
    };
    add('1', 'ship');
    add('2', 'chopp');
    add('4', 'Thin');
    const res = await extractResponses(await openDocument(makeTextPdf(typed), 'typed.pdf'), template, {});
    const got = Object.fromEntries(template.questions.map((x) => [x.label, res.responses[x.id]]));
    expect(got['1']).toMatchObject({ source: 'text-layer', recognized: 'ship', confidence: null });
    expect(got['2'].recognized).toBe('chopp');
    expect(got['4'].recognized).toBe('Thin');
    expect(gradeItem(q('2'), got['2'], template.rules)).toMatchObject({ status: 'auto', outcome: 'incorrect' });
    expect(gradeItem(q('4'), got['4'], template.rules)).toMatchObject({ status: 'auto', outcome: 'correct' });
    expect(res.header.name?.text).toBe('Ben Ortiz');
    // Untouched choice questions in a typed copy are plainly unanswered (no false "faint mark").
    expect(gradeItem(q('5'), got['5'], template.rules)).toMatchObject({ status: 'auto', outcome: 'unanswered' });
  });

  it('never scores a typed mark beside a choice as unanswered', async () => {
    const typed: PdfLine[] = [...page(blankRows)];
    for (const [label, choice] of [['5', 'A'], ['6', 'B']] as const) {
      const o = q(label).optionRegions![choice];
      // An "X" typed just before the choice letter, outside the choice area.
      typed.push({ text: 'X', x: o.x * 612 - 9, y: (o.y + o.h) * 792 - 3, size: 11, bold: true });
    }
    const res = await extractResponses(await openDocument(makeTextPdf(typed), 'typed-x.pdf'), template, {});
    for (const label of ['5', '6']) {
      const g = gradeItem(q(label), res.responses[q(label).id], template.rules);
      expect(g.status).toBe('uncertain');
      expect(g.reasons.join(' ')).toMatch(/added on this question's line|next to choice/);
    }
  });

  it('warns when the copy is a different form or has a different page count', async () => {
    const formB = pdf(page([...blankRows.slice(0, 1), ['Form B', 11, false, 270], ...blankRows.slice(1)]), page(['extra page with more text here']));
    const t = { ...template, form: 'Form A' };
    const res = await extractResponses(await openDocument(formB, 'b.pdf'), t, {});
    expect(res.formOnCopy).toBe('Form B');
    expect(res.warnings.join(' ')).toMatch(/Form B.*Form A/);
    expect(res.warnings.join(' ')).toMatch(/1 page, but this document has 2/);
  });
});

describe('students, dates and marks', () => {
  const students = [
    { id: '1', firstName: 'Ana', lastName: 'Lopez' },
    { id: '2', firstName: 'Anna', lastName: 'Lopes' },
    { id: '3', firstName: 'Ben', lastName: 'Ortiz' },
  ];
  it('suggests matching students but never decides alone', () => {
    const s = suggestStudents('Ana Lopez', students);
    expect(s[0]).toMatchObject({ exact: true });
    expect(s[0].student.id).toBe('1');
    expect(s[1].student.id).toBe('2'); // a near match is still offered so the teacher can choose
    expect(suggestStudents('Lopez, Ana', students)[0].student.id).toBe('1');
    expect(suggestStudents('Xyz Qrs', students)).toEqual([]);
    expect(suggestStudents('', students)).toEqual([]);
  });
  it('parses written dates and rejects impossible ones', () => {
    expect(parseWrittenDate('3/14/2026')).toBe('2026-03-14');
    expect(parseWrittenDate('14/3/26', true)).toBe('2026-03-14');
    expect(parseWrittenDate('March 4, 2026')).toBe('2026-03-04');
    expect(parseWrittenDate('2026-02-30')).toBeNull();
    expect(parseWrittenDate('13/14/2026')).toBeNull();
    expect(parseWrittenDate('soon')).toBeNull();
  });
  it('detects marks relative to the other choices', () => {
    expect(detectMark({ A: 0.06, B: 0.18, C: 0.05 }).choice).toBe('B');
    expect(detectMark({ A: 0.06, B: 0.065, C: 0.05 }).choice).toBeNull();
    const two = detectMark({ A: 0.2, B: 0.19, C: 0.05, D: 0.05 });
    expect(two.flags[0]).toMatch(/More than one/);
  });
});
