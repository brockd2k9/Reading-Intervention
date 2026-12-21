/**
 * Page-by-page document analysis: uses the PDF's own text when it has one, otherwise renders the
 * page and runs OCR (with an orientation check for sideways or upside-down scans). Reports
 * progress, honours cancellation between and during pages, and releases page images as it goes.
 */
import type { CanvasLike, DocumentSource } from './document';
import { canvasPixels, createCanvas, cropCanvas, rotateCanvas, rotateCanvasBy } from './document';
import { despeckle, estimateSkew, grayToRgba, normalizeContrast } from './imageprep';
import { OcrEngine, type OcrLine, type OcrResult } from './engines';
import { detectRules, linesFromOcr, linesFromTextRuns, removePageFurniture, toGray, underscoreBlanks, type Blank, type PageLayout } from './layout';

export const DEFAULT_MAX_PAGES = 20;
export const PREVIEW_WIDTH = 1000;
export const OCR_WIDTH = 1700; // about 200 dpi for a US Letter page

export interface Progress {
  stage: 'open' | 'text' | 'render' | 'ocr-start' | 'ocr' | 'orientation' | 'done';
  page: number; // 1-based, 0 before the first page
  pages: number;
  message: string;
  /** Overall progress 0-1. */
  fraction: number;
}

export class CancelledError extends Error {
  constructor() {
    super('Processing was cancelled.');
  }
}

export interface AnalyzedPage {
  layout: PageLayout;
  /** JPEG data URL of the page (as analyzed, after any rotation). */
  preview: string;
  previewWidth: number;
  previewHeight: number;
}

export interface AnalyzeResult {
  pages: AnalyzedPage[];
  warnings: string[];
  usedOcr: boolean;
  totalPages: number;
}

export interface AnalyzeOptions {
  signal?: AbortSignal;
  onProgress?: (p: Progress) => void;
  maxPages?: number;
  /** Supplies an OCR engine (created on first use). The caller owns it and terminates it. */
  getOcr?: () => Promise<OcrEngine>;
  /** Force OCR even when the PDF has a text layer (e.g. completed copies with handwriting). */
  forceOcr?: boolean;
}

const meaningfulChars = (s: string) => s.replace(/[\s_.\-–—|]/g, '').length;

export function canvasToDataUrl(c: CanvasLike, type = 'image/jpeg', quality = 0.82): string {
  const anyC = c as unknown as { toDataURL?: (t: string, q?: number) => string };
  return anyC.toDataURL ? anyC.toDataURL(type, quality) : '';
}

/** Frees a canvas's pixel memory immediately (browsers otherwise keep it until garbage collection). */
export function releaseCanvas(c: CanvasLike) {
  try {
    c.width = 0;
    c.height = 0;
  } catch {
    /* some canvases are read-only */
  }
}

function checkCancel(signal?: AbortSignal) {
  if (signal?.aborted) throw new CancelledError();
}

/** Drops drawn rules that are just the underline of an underscore blank already found in the text. */
function mergeBlanks(text: Blank[], rules: Blank[]): Blank[] {
  const kept = rules.filter((r) => !text.some((t) => t.page === r.page && Math.abs(t.y + t.h - r.y) < 0.02 && Math.min(t.x + t.w, r.x + r.w) - Math.max(t.x, r.x) > 0.5 * Math.min(t.w, r.w)));
  return [...text, ...kept];
}

/** Share of longer words whose box is taller than wide: a sign the text is sideways. */
export function sidewaysShare(r: OcrResult): number {
  const ws = r.words.filter((w) => w.text.length >= 3);
  if (ws.length < 3) return 0;
  return ws.filter((w) => w.bbox.y1 - w.bbox.y0 > (w.bbox.x1 - w.bbox.x0) * 1.2).length / ws.length;
}

/** Improves a scanned page in place: contrast stretch and speck removal. */
export function cleanScan(c: CanvasLike) {
  const ctx = c.getContext('2d')!;
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const gray = normalizeContrast({ width: c.width, height: c.height, data: img.data });
  despeckle(gray, c.width, c.height);
  grayToRgba(gray, img.data);
  ctx.putImageData(img, 0, 0);
}

/**
 * Tesseract sometimes merges a stack of short rows (e.g. "1. ____" "2. ____") into one unreadable
 * line. Such areas are read again on their own as a uniform block of text.
 */
export async function rereadMergedAreas(ocr: OcrEngine, work: CanvasLike, r: OcrResult): Promise<OcrResult> {
  const heights = r.lines.filter((l) => l.confidence >= 60).map((l) => l.bbox.y1 - l.bbox.y0).sort((a, b) => a - b);
  const typical = heights[Math.floor(heights.length / 2)] ?? 0;
  const bad = r.lines.filter((l) => l.confidence < 40 && typical > 0 && l.bbox.y1 - l.bbox.y0 > typical * 1.8);
  if (!bad.length) return r;
  const replaced = new Set<OcrLine>();
  const added: OcrLine[] = [];
  for (const l of bad.slice(0, 6)) {
    const pad = Math.round(work.width * 0.01);
    const x0 = Math.max(0, l.bbox.x0 - pad);
    const y0 = Math.max(0, l.bbox.y0 - pad);
    const x1 = Math.min(work.width, Math.max(l.bbox.x1 + pad, x0 + work.width * 0.5));
    const y1 = Math.min(work.height, l.bbox.y1 + pad);
    const crop = cropCanvas(work, { x: x0 / work.width, y: y0 / work.height, w: (x1 - x0) / work.width, h: (y1 - y0) / work.height });
    const again = await ocr.recognize(crop, { psm: 6 });
    releaseCanvas(crop);
    const lines = again.lines
      .filter((x) => x.confidence >= 40)
      .map((x) => ({
        ...x,
        bbox: { x0: x.bbox.x0 + x0, y0: x.bbox.y0 + y0, x1: x.bbox.x1 + x0, y1: x.bbox.y1 + y0 },
        words: x.words.map((w) => ({ ...w, bbox: { x0: w.bbox.x0 + x0, y0: w.bbox.y0 + y0, x1: w.bbox.x1 + x0, y1: w.bbox.y1 + y0 } })),
      }));
    if (lines.length) {
      replaced.add(l);
      added.push(...lines);
    }
  }
  if (!replaced.size) return r;
  const lines = [...r.lines.filter((l) => !replaced.has(l)), ...added].sort((a, b) => a.bbox.y0 - b.bbox.y0);
  return { ...r, lines, words: lines.flatMap((l) => l.words) };
}

/** Score used to pick the best orientation: confident words count most. */
export function orientationScore(r: OcrResult): number {
  const good = r.words.filter((w) => w.confidence >= 60 && /[a-z0-9]{2,}/i.test(w.text) && w.bbox.x1 - w.bbox.x0 >= (w.bbox.y1 - w.bbox.y0) * 0.8).length;
  return good * (r.confidence / 100);
}

export interface PageContext {
  signal?: AbortSignal;
  getOcr?: () => Promise<OcrEngine>;
  forceOcr?: boolean;
  /** Keep the page image used for reading (caller must release it). */
  keepWork?: boolean;
  report: (stage: Progress['stage'], message: string, within?: number) => void;
}

export interface PageAnalysis {
  page: AnalyzedPage;
  /** The page image the layout coordinates refer to (only with keepWork). */
  work: CanvasLike | null;
  warnings: string[];
}

/** Analyzes one page: text layer when present, otherwise OCR with orientation and skew correction. */
export async function analyzePage(src: DocumentSource, i: number, ctx: PageContext): Promise<PageAnalysis> {
  const { signal, report } = ctx;
  const p = i + 1;
  const warnings: string[] = [];
  report('text', `Reading page ${p}`);
  const runs = ctx.forceOcr ? [] : await src.textRuns(i);
  const hasText = meaningfulChars(runs.map((r) => r.text).join('')) >= 15;
  checkCancel(signal);
  if (hasText) {
    const aspect = await src.aspect(i);
    const lines = linesFromTextRuns(runs, i, aspect);
    report('render', `Rendering page ${p}`, 0.5);
    const c = await src.render(i, ctx.keepWork ? OCR_WIDTH : PREVIEW_WIDTH);
    checkCancel(signal);
    const g = toGray(canvasPixels(c));
    const blanks = mergeBlanks(underscoreBlanks(lines), detectRules(g, i));
    const page = { layout: { page: i, aspect, source: 'text' as const, lines, blanks, ocrConfidence: null, rotation: 0 }, ...previewOf(c) };
    if (!ctx.keepWork) releaseCanvas(c);
    return { page, work: ctx.keepWork ? c : null, warnings };
  }
  // Scanned page (or forced OCR)
  if (!ctx.getOcr) throw new Error('This page is an image and needs text recognition, which is not available here.');
  report('render', `Preparing page ${p} for text recognition`, 0.05);
  let work = await src.render(i, OCR_WIDTH);
  checkCancel(signal);
  report('ocr-start', `Recognizing text on page ${p}`, 0.1);
  const ocr = await ctx.getOcr();
  checkCancel(signal);
  cleanScan(work);
  let best = await ocr.recognize(work, { psm: 3 });
  let rotation = 0;
  checkCancel(signal);
  // Sideways or upside-down scans: try the other orientations when the result looks wrong.
  if (best.confidence < 60 || orientationScore(best) < 8 || sidewaysShare(best) > 0.35) {
    let bestScore = orientationScore(best);
    for (const deg of [180, 90, 270]) {
      report('orientation', `Checking the orientation of page ${p} (${deg}°)`, 0.4);
      const rotated = rotateCanvas(work, deg);
      const r = await ocr.recognize(rotated, { psm: 3 });
      releaseCanvas(rotated);
      checkCancel(signal);
      const s = orientationScore(r);
      if (s > bestScore * 1.3 + 1) {
        bestScore = s;
        best = r;
        rotation = deg;
      }
    }
    if (rotation) {
      const rotated = rotateCanvas(work, rotation);
      releaseCanvas(work);
      work = rotated;
      warnings.push(`Page ${p} appeared to be rotated and was turned ${rotation}° before reading.`);
    }
  }
  // Slightly crooked scans: straighten and read again.
  const skew = estimateSkew(toGray(canvasPixels(work)).gray, work.width, work.height);
  if (skew) {
    report('orientation', `Straightening page ${p} (${skew}°)`, 0.7);
    const straight = rotateCanvasBy(work, -skew);
    releaseCanvas(work);
    work = straight;
    const again = await ocr.recognize(work, { psm: 3 });
    checkCancel(signal);
    if (orientationScore(again) >= orientationScore(best) * 0.9) best = again;
  }
  best = await rereadMergedAreas(ocr, work, best);
  checkCancel(signal);
  const lines = linesFromOcr(best, i, work.width, work.height);
  const blanks = detectRules(toGray(canvasPixels(work)), i);
  if (best.confidence < 60) warnings.push(`Page ${p}: text recognition confidence is low (estimate ${best.confidence}%). The scan may be faint, blurred or handwritten. Check the results carefully.`);
  const page = { layout: { page: i, aspect: work.height / work.width, source: 'ocr' as const, lines, blanks, ocrConfidence: best.confidence, rotation }, ...previewOf(work) };
  if (!ctx.keepWork) releaseCanvas(work);
  report('ocr', `Finished page ${p}`, 1);
  return { page, work: ctx.keepWork ? work : null, warnings };
}

/** Smaller JPEG copy of a page for display. */
function previewOf(c: CanvasLike) {
  if (c.width <= PREVIEW_WIDTH) return { preview: canvasToDataUrl(c), previewWidth: c.width, previewHeight: c.height };
  const preview = createCanvas(PREVIEW_WIDTH, (c.height * PREVIEW_WIDTH) / c.width);
  preview.getContext('2d')!.drawImage(c as unknown as CanvasImageSource, 0, 0, preview.width, preview.height);
  const out = { preview: canvasToDataUrl(preview), previewWidth: preview.width, previewHeight: preview.height };
  releaseCanvas(preview);
  return out;
}

export function pageLimitWarning(total: number, max: number): string | null {
  return total > max ? `This document has ${total} pages. Only the first ${max} pages were processed, to keep the application responsive. Split longer documents into smaller files.` : null;
}

export async function analyzeDocument(src: DocumentSource, opts: AnalyzeOptions = {}): Promise<AnalyzeResult> {
  const { signal, onProgress = () => undefined } = opts;
  const max = opts.maxPages ?? DEFAULT_MAX_PAGES;
  const total = src.numPages;
  const n = Math.min(total, max);
  const warnings: string[] = [];
  const limit = pageLimitWarning(total, max);
  if (limit) warnings.push(limit);
  const out: AnalyzedPage[] = [];
  let usedOcr = false;
  for (let i = 0; i < n; i++) {
    checkCancel(signal);
    const p = i + 1;
    const r = await analyzePage(src, i, {
      signal,
      getOcr: opts.getOcr,
      forceOcr: opts.forceOcr,
      report: (stage, message, within = 0) => onProgress({ stage, page: p, pages: n, message: `${message} of ${n}`, fraction: Math.min(1, (i + within) / n) }),
    });
    if (r.page.layout.source === 'ocr') usedOcr = true;
    warnings.push(...r.warnings);
    out.push(r.page);
  }
  const cleaned = removePageFurniture(out.map((p) => p.layout));
  cleaned.forEach((l, k) => (out[k].layout = l));
  onProgress({ stage: 'done', page: n, pages: n, message: 'Done', fraction: 1 });
  return { pages: out, warnings, usedOcr, totalPages: total };
}
