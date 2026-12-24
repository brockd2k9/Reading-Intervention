/**
 * Getting passage text out of TXT and PDF files, locally. PDF text is read from the PDF's own text
 * layer when it has one (exact); scanned PDFs and images go through the built-in OCR engine, and
 * every low-confidence word is listed for the teacher to check. Nothing is accepted silently: the
 * teacher reviews and corrects the text before it is saved.
 */
import type { Line, PageLayout } from '../importer/layout';

export interface ExtractedPassage {
  title: string;
  text: string;
  usedOcr: boolean;
  /** OCR words below the confidence threshold, in reading order. */
  uncertainWords: { word: string; confidence: number }[];
  warnings: string[];
}

export const OCR_CHECK_BELOW = 85;

/** Decode a TXT file (UTF-8, with or without BOM; falls back to Windows-1252). */
export function decodeText(bytes: Uint8Array): string {
  let s: string;
  try {
    s = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    s = new TextDecoder('windows-1252').decode(bytes);
  }
  return s.replace(/^\uFEFF/, '');
}

/**
 * Plain text to paragraphs. Blank lines separate paragraphs. Text with no blank lines is treated
 * as hard-wrapped: a new paragraph starts after a line that ends a sentence and is clearly shorter
 * than the others, or before an indented line.
 */
export function paragraphsFromPlainText(raw: string): string {
  const s = raw.replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
  if (/\n[ \t]*\n/.test(s.trim())) {
    return s
      .split(/\n[ \t]*\n+/)
      .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
      .filter(Boolean)
      .join('\n\n');
  }
  const lines = s.split('\n').filter((l) => l.trim());
  if (lines.length <= 1) return s.trim();
  const longest = Math.max(...lines.map((l) => l.trim().length));
  const paras: string[] = [];
  let cur: string[] = [];
  lines.forEach((line, i) => {
    const prev = i > 0 ? lines[i - 1].trim() : '';
    const indented = /^\s{2,}/.test(line);
    const prevShort = prev.length > 0 && prev.length < longest * 0.7 && /[.!?:"”’)]$/.test(prev);
    if (cur.length && (indented || prevShort)) {
      paras.push(cur.join(' '));
      cur = [];
    }
    cur.push(line.trim());
  });
  if (cur.length) paras.push(cur.join(' '));
  return paras.join('\n\n');
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** Rebuild paragraphs from page layouts: a larger first line is offered as the title. */
export function passageFromLayouts(pages: PageLayout[], usedOcr: boolean): ExtractedPassage {
  const lines: Line[] = pages.flatMap((p) => [...p.lines].sort((a, b) => a.y - b.y)).filter((l) => l.text.trim());
  const warnings: string[] = [];
  if (!lines.length) return { title: '', text: '', usedOcr, uncertainWords: [], warnings: ['No text was found in this document.'] };
  const sizes = lines.map((l) => l.size);
  const typical = median(sizes);
  let title = '';
  let body = lines;
  if (lines[0].size > typical * 1.2 || (lines[0].bold && lines.length > 2 && !lines[1].bold)) {
    title = lines[0].text.trim();
    body = lines.slice(1);
  }
  const gaps: number[] = [];
  for (let i = 1; i < body.length; i++) if (body[i].page === body[i - 1].page) gaps.push(body[i].y - (body[i - 1].y + body[i - 1].h));
  // Normal line spacing: the low quarter of the gaps (paragraph breaks are the larger ones).
  const pos = gaps.filter((g) => g > 0).sort((a, b) => a - b);
  const usual = pos.length ? pos[Math.floor((pos.length - 1) / 4)] : 0;
  const left = median(body.map((l) => l.x));
  const paras: string[][] = [];
  body.forEach((l, i) => {
    const prev = body[i - 1];
    const gap = prev && prev.page === l.page ? l.y - (prev.y + prev.h) : 0;
    const indent = l.x - left > 0.02;
    const newPara = !prev || (gap > Math.max(usual * 1.8, l.h * 0.6)) || (indent && /[.!?"”’]$/.test(prev.text.trim()));
    if (newPara) paras.push([]);
    paras[paras.length - 1].push(l.text.trim());
  });
  // Join lines; mend words hyphenated across a line break ("begin-\nning").
  const text = paras
    .map((p) => p.reduce((acc, ln) => (acc.endsWith('-') && /^[a-z]/.test(ln) ? acc.slice(0, -1) + ln : acc ? `${acc} ${ln}` : ln), ''))
    .join('\n\n');
  const uncertainWords = usedOcr
    ? lines.flatMap((l) => l.words.filter((w) => w.confidence !== null && w.confidence < OCR_CHECK_BELOW).map((w) => ({ word: w.text, confidence: Math.round(w.confidence ?? 0) })))
    : [];
  if (usedOcr) warnings.push('This document was read with text recognition. Compare the text with the original and correct any mistakes before saving.');
  return { title, text, usedOcr, uncertainWords, warnings };
}

export async function extractFromPdf(bytes: Uint8Array, fileName: string, opts: { signal?: AbortSignal; onProgress?: (message: string, fraction: number) => void; maxPages?: number } = {}): Promise<ExtractedPassage> {
  const [{ openDocument }, { analyzeDocument }, { OcrEngine }] = await Promise.all([import('../importer/document'), import('../importer/analyze'), import('../importer/engines')]);
  let engine: Awaited<ReturnType<typeof OcrEngine.create>> | null = null;
  let pending: Promise<Awaited<ReturnType<typeof OcrEngine.create>>> | null = null;
  try {
    const doc = await openDocument(bytes, fileName);
    const r = await analyzeDocument(doc, {
      signal: opts.signal,
      maxPages: opts.maxPages ?? 5,
      onProgress: (p) => opts.onProgress?.(p.message, p.fraction),
      getOcr: () => (pending ??= OcrEngine.create().then((e) => (engine = e))),
    });
    const out = passageFromLayouts(
      r.pages.map((p) => p.layout),
      r.usedOcr,
    );
    out.warnings.unshift(...r.warnings);
    return out;
  } finally {
    await (engine as { terminate: () => Promise<void> } | null)?.terminate();
  }
}
