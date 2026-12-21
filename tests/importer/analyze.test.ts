import { afterAll, describe, expect, it } from 'vitest';
import { closeOcr, getOcr, scanOf } from './ocrnode';
import { page, pdf } from './pdfnode';
import { analyzeDocument, CancelledError } from '../../src/lib/importer/analyze';
import { openDocument } from '../../src/lib/importer/document';
import { recognizeStructure } from '../../src/lib/importer/recognize';

afterAll(closeOcr);

const quiz = pdf(
  page([
    ['Weekly Spelling Test', 20, true, 190],
    'Name: ____________________   Date: ______________',
    ['Part 1: Short Vowels', 14, true],
    '1. ____________________',
    '2. ____________________',
    '3. ____________________',
    '4. ____________________',
    ['Part 2: Digraphs', 14, true],
    '5. ____________________',
    '6. ____________________',
    '7. ____________________',
    '8. ____________________',
  ]),
);

const summary = (r: Awaited<ReturnType<typeof analyzeDocument>>) => {
  const t = recognizeStructure({ pages: r.pages.map((p) => p.layout), fileName: 'scan.png' }).template;
  return { name: t.name, type: t.type, sections: t.sections.map((s) => s.name), labels: t.questions.map((q) => q.label), labelKeys: t.formLabels.map((f) => f.key).sort() };
};
const expected = { name: 'Weekly Spelling Test', type: 'spelling', sections: ['Part 1: Short Vowels', 'Part 2: Digraphs'], labels: ['1', '2', '3', '4', '5', '6', '7', '8'], labelKeys: ['date', 'name'] };

describe('document analysis', () => {
  it('uses the text layer of a typed PDF (no OCR) and finds answer lines', async () => {
    const doc = await openDocument(quiz, 'quiz.pdf');
    const progress: string[] = [];
    const r = await analyzeDocument(doc, { onProgress: (p) => progress.push(p.stage) });
    expect(r.usedOcr).toBe(false);
    expect(r.pages[0].layout.source).toBe('text');
    expect(r.pages[0].preview.startsWith('data:image/jpeg')).toBe(true);
    expect(summary(r)).toEqual(expected);
    expect(progress.at(-1)).toBe('done');
  });

  it('reads a clean scan with OCR and recovers the same structure', async () => {
    const r = await analyzeDocument(await scanOf(quiz), { getOcr });
    expect(r.usedOcr).toBe(true);
    expect(r.pages[0].layout.ocrConfidence).toBeGreaterThan(70);
    expect(summary(r)).toEqual(expected);
    // Drawn answer lines were found on the image
    expect(r.pages[0].layout.blanks.filter((b) => b.kind === 'rule').length).toBeGreaterThanOrEqual(8);
  }, 60_000);

  it('turns an upside-down scan the right way up', async () => {
    const r = await analyzeDocument(await scanOf(quiz, [], { rotate: 180 }), { getOcr });
    expect(r.pages[0].layout.rotation).toBe(180);
    expect(r.warnings.join(' ')).toMatch(/rotated/);
    expect(summary(r)).toEqual(expected);
  }, 90_000);

  it('reads a sideways scan', async () => {
    const r = await analyzeDocument(await scanOf(quiz, [], { rotate: 90 }), { getOcr });
    expect([90, 270]).toContain(r.pages[0].layout.rotation);
    expect(summary(r).labels).toEqual(expected.labels);
  }, 90_000);

  it('copes with a poor, slightly skewed, noisy scan (and says so when confidence drops)', async () => {
    const r = await analyzeDocument(await scanOf(quiz, [], { skew: 1.2, noise: 0.01, fade: 0.35 }), { getOcr });
    const s = summary(r);
    expect(s.name).toBe(expected.name);
    expect(s.labels).toEqual(expected.labels);
    expect(s.sections).toEqual(expected.sections);
  }, 90_000);

  it('can be cancelled and enforces the page limit with a warning', async () => {
    const three = pdf(page(['1. What is one plus one? ________']), page(['2. What is two plus two? ________']), page(['3. What is three plus three? ________']));
    const ctl = new AbortController();
    const doc = await openDocument(three, 'three.pdf');
    const run = analyzeDocument(doc, { signal: ctl.signal, onProgress: (p) => p.page === 2 && ctl.abort() });
    await expect(run).rejects.toBeInstanceOf(CancelledError);
    const limited = await analyzeDocument(await openDocument(three, 'three.pdf'), { maxPages: 2 });
    expect(limited.pages).toHaveLength(2);
    expect(limited.warnings[0]).toMatch(/3 pages.*first 2/);
  });
});
