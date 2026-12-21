// @ts-nocheck -- Node-only fixture generator; the project deliberately has no Node type definitions.
/**
 * Writes the synthetic PDFs used by the browser end-to-end test and the manual test pack.
 * Runs only when RIM_FIXTURES_OUT is set:  RIM_FIXTURES_OUT=e2e/fixtures npx vitest run tests/importer/fixtures.gen.test.ts
 * All content is invented (fictional students); the handwriting font is Patrick Hand (SIL OFL).
 */
import { afterAll, describe, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Canvas } from '@napi-rs/canvas';
import { closeOcr, scanOf, type Writing, type ScanOptions } from './ocrnode';
import { layoutsFromPdf, page, pdf } from './pdfnode';
import { recognizeStructure } from '../../src/lib/importer/recognize';
import { makeTextPdf, type PdfLine } from '../../src/lib/importer/selftest';
import type { ImportTemplate } from '../../src/lib/importer/types';

const OUT = process.env.RIM_FIXTURES_OUT;
afterAll(closeOcr);

/** A PDF whose pages are JPEG images only (like a scanner produces). */
export function imagePdf(pages: { jpeg: Uint8Array; w: number; h: number }[]): Uint8Array {
  const parts: (string | Uint8Array)[] = [];
  const offsets: number[] = [];
  let len = 0;
  const push = (x: string | Uint8Array) => {
    parts.push(x);
    len += typeof x === 'string' ? Buffer.byteLength(x, 'latin1') : x.length;
  };
  push('%PDF-1.4\n');
  const n = pages.length;
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  const obj = (id: number, body: (string | Uint8Array)[]) => {
    offsets[id] = len;
    push(`${id} 0 obj\n`);
    body.forEach(push);
    push('\nendobj\n');
  };
  obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  obj(2, [`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`]);
  pages.forEach((p, i) => {
    const pid = 3 + i * 3;
    const content = `q 612 0 0 792 0 0 cm /Im0 Do Q`;
    obj(pid, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 ${pid + 2} 0 R >> >> /Contents ${pid + 1} 0 R >>`]);
    obj(pid + 1, [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`]);
    obj(pid + 2, [`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, '\nendstream']);
  });
  const total = 3 + n * 3;
  const xref = len;
  let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) x += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(x + `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.concat(parts.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : Buffer.from(p))));
}

async function scanPdf(blank: Uint8Array, writing: Writing[], opts: ScanOptions = {}) {
  const src = await scanOf(blank, writing, opts);
  const pages = [];
  for (let i = 0; i < src.numPages; i++) {
    const c = (await src.render(i, 1275)) as unknown as Canvas; // 150 dpi
    pages.push({ jpeg: c.toBuffer('image/jpeg', 85), w: c.width, h: c.height });
  }
  return imagePdf(pages);
}

// ---------------------------------------------------------------- the assessments

export const spellingRows: Parameters<typeof page>[0] = [
  ['Weekly Spelling Test', 20, true, 190],
  'Name: ____________________   Date: ______________',
  'Form: A',
  ['Part 1: Spelling Words', 14, true],
  '1. ____________________',
  '2. ____________________',
  '3. ____________________',
  '4. ____________________',
  ['Part 2: Word Meaning', 14, true],
  '5. Which word has a digraph?   A. ship   B. sip   C. sap',
  '6. Which word is a noun?   A. run   B. dog   C. fast',
];
export const spellingKey: Record<string, string> = { '1': 'ship', '2': 'chop', '3': 'whale', '4': 'thin', '5': 'A', '6': 'B' };

const phonicsRows: Parameters<typeof page>[0] = [
  ['Phonics Skills Check', 20, true, 200],
  'Name: ____________________   Date: ______________',
  ['Skill Set 3: VC and CVC   Score: ____ / 4', 13, true],
  '1. Write the word: cat   ____________________',
  '2. Write the word: dog   ____________________',
  '3. Write the word: sun   ____________________',
  '4. Write the word: map   ____________________',
  ['Skill Set 4: Beginning and Ending Digraphs   Score: ____ / 4', 13, true],
  '5. Which word starts with sh?   A. ship   B. chip   C. tip',
  '6. Which word ends with th?   A. bath   B. bat   C. back',
  '7. Which word starts with ch?   A. shop   B. chop   C. top',
  '8. Which word ends with ck?   A. duck   B. dug   C. dull',
];

function placeWriting(t: ImportTemplate, answers: Record<string, string | null>, name: string, date: string): Writing[] {
  const w: Writing[] = [];
  const nameR = t.formLabels.find((f) => f.key === 'name')?.region;
  const dateR = t.formLabels.find((f) => f.key === 'date')?.region;
  if (nameR) w.push({ text: name, x: nameR.x * 612 + 6, y: (nameR.y + nameR.h) * 792 - 5 });
  if (dateR) w.push({ text: date, x: dateR.x * 612 + 4, y: (dateR.y + dateR.h) * 792 - 5 });
  for (const q of t.questions) {
    const a = answers[q.label];
    if (!a) continue;
    if (q.optionRegions?.[a]) {
      const o = q.optionRegions[a];
      w.push({ text: '', circle: true, x: (o.x + o.w / 2) * 612, y: (o.y + o.h / 2) * 792 });
    } else if (q.answerRegion) {
      const r = q.answerRegion;
      w.push({ text: a, x: r.x * 612 + 12, y: (r.y + r.h) * 792 - 5, size: 18 });
    }
  }
  return w;
}

/** A "typed" copy: the same PDF with answers added as real text (as if filled in on a computer). */
function typedCopy(rows: Parameters<typeof page>[0], t: ImportTemplate, answers: Record<string, string | null>, name: string, date: string): Uint8Array {
  const lines: PdfLine[] = page(rows);
  for (const w of placeWriting(t, answers, name, date)) {
    if (w.circle) {
      // Mark the choice with an "X" just left of it.
      lines.push({ text: 'X', x: w.x - 16, y: w.y + 4, size: 12, bold: true });
    } else lines.push({ text: w.text, x: w.x, y: w.y - 2, size: 12 });
  }
  return makeTextPdf([lines]);
}

describe.runIf(!!OUT)('fixture generation', () => {
  it('writes the PDFs', { timeout: 120_000 }, async () => {
    fs.mkdirSync(OUT!, { recursive: true });
    const write = (name: string, bytes: Uint8Array) => fs.writeFileSync(path.join(OUT!, name), bytes);

    const blank = pdf(page(spellingRows));
    write('spelling-blank.pdf', blank);
    const t = recognizeStructure({ pages: await layoutsFromPdf(blank), fileName: 'spelling-blank.pdf' }).template;
    const ana = { '1': 'ship', '2': 'chop', '3': null, '4': 'thin', '5': 'A', '6': 'B' };
    write('spelling-completed-typed.pdf', typedCopy(spellingRows, t, ana, 'Ana Lopez', '3/14/2026'));
    write('spelling-completed-scan.pdf', await scanPdf(blank, placeWriting(t, ana, 'Ana Lopez', '3/14/2026'), { skew: 0.8, noise: 0.004 }));
    const ben = { '1': 'shp', '2': 'chop', '3': 'wale', '4': 'thin', '5': 'B', '6': 'B' };
    write('spelling-completed-scan-poor.pdf', await scanPdf(blank, placeWriting(t, ben, 'Ben Ortiz', '3/15/2026'), { skew: 2.5, noise: 0.02, fade: 0.35 }));

    const pblank = pdf(page(phonicsRows));
    write('phonics-blank.pdf', pblank);
    const pt = recognizeStructure({ pages: await layoutsFromPdf(pblank), fileName: 'phonics-blank.pdf' }).template;
    write('phonics-completed-scan.pdf', await scanPdf(pblank, placeWriting(pt, { '1': 'cat', '2': 'dog', '3': 'sun', '4': 'mop', '5': 'A', '6': 'A', '7': 'B', '8': 'A' }, 'Ana Lopez', '4/2/2026'), { skew: -0.6, noise: 0.004 }));
    write('phonics-completed-sideways.pdf', await scanPdf(pblank, placeWriting(pt, { '1': 'cat', '2': 'dg', '3': 'sun', '4': 'map', '5': 'A', '6': 'B', '7': 'B', '8': 'A' }, 'Ana Lopez', '4/9/2026'), { rotate: 90, noise: 0.003 }));
  });
});
