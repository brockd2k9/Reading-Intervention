/** Test helper: real pdf.js (legacy Node build) reading synthetic PDFs into page layouts. */
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { setPdfjsForTests, type Pdfjs } from '../../src/lib/importer/engines';
import { openDocument } from '../../src/lib/importer/document';
import { linesFromTextRuns, underscoreBlanks, removePageFurniture, type PageLayout } from '../../src/lib/importer/layout';
import { makeTextPdf, type PdfLine } from '../../src/lib/importer/selftest';

const root = decodeURIComponent(new URL('../../node_modules/pdfjs-dist/', import.meta.url).pathname);
setPdfjsForTests(pdfjs as unknown as Pdfjs, {
  standardFontDataUrl: `${root}standard_fonts/`,
  wasmUrl: `${root}wasm/`,
  isEvalSupported: false,
  disableFontFace: true,
});

export async function layoutsFromPdf(bytes: Uint8Array, name = 'test.pdf'): Promise<PageLayout[]> {
  const doc = await openDocument(bytes, name);
  try {
    const pages: PageLayout[] = [];
    for (let i = 0; i < doc.numPages; i++) {
      const aspect = await doc.aspect(i);
      const lines = linesFromTextRuns(await doc.textRuns(i), i, aspect);
      pages.push({ page: i, aspect, source: 'text', lines, blanks: underscoreBlanks(lines), ocrConfidence: null, rotation: 0 });
    }
    return removePageFurniture(pages);
  } finally {
    doc.destroy();
  }
}

/** Builds a page from simple text rows: each row is [text, size?, bold?, x?]. Rows flow down the page. */
export function page(rows: (string | [string, number?, boolean?, number?])[], top = 60): PdfLine[] {
  let y = top;
  const out: PdfLine[] = [];
  for (const r of rows) {
    const [text, size = 11, bold = false, x = 54] = typeof r === 'string' ? [r] : r;
    if (text) out.push({ text, x, y, size, bold });
    y += Math.max(18, size * 1.6);
  }
  return out;
}

export const pdf = (...pages: PdfLine[][]) => makeTextPdf(pages);
