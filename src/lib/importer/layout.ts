/**
 * Page layout: turns PDF text runs or OCR words into reading-order lines, and finds answer blanks
 * (runs of underscores and drawn horizontal rules). Pure functions; all boxes are page-normalized.
 */
import type { NormBox } from './types';
import type { TextRun, Pixels } from './document';
import type { OcrResult } from './engines';

export interface Word extends NormBox {
  text: string;
  confidence: number | null; // OCR estimate, or null for text-layer words (exact)
}

export interface Line extends NormBox {
  page: number;
  text: string;
  /** Text height relative to page height. */
  size: number;
  bold: boolean;
  words: Word[];
  source: 'text' | 'ocr';
  confidence: number | null;
}

export interface Blank extends NormBox {
  page: number;
  kind: 'underscore' | 'rule';
}

export interface PageLayout {
  page: number;
  aspect: number; // height / width
  source: 'text' | 'ocr';
  lines: Line[];
  blanks: Blank[];
  ocrConfidence: number | null;
  rotation: number; // degrees applied before OCR (scans)
}

const union = (boxes: NormBox[]): NormBox => {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const x2 = Math.max(...boxes.map((b) => b.x + b.w));
  const y2 = Math.max(...boxes.map((b) => b.y + b.h));
  return { x, y, w: x2 - x, h: y2 - y };
};

/** Splits a text run into words with estimated positions (by character share). */
function runWords(r: TextRun): Word[] {
  const out: Word[] = [];
  const text = r.text;
  const n = text.length || 1;
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    out.push({ text: m[0], x: r.x + (r.w * m.index) / n, y: r.y, w: (r.w * m[0].length) / n, h: r.h, confidence: null });
  }
  return out;
}

interface Item {
  words: Word[];
  size: number;
  bold: boolean;
  confidence: number | null;
}

/**
 * Groups words into lines (by vertical overlap) and splits a line where there is a wide horizontal
 * gap, so that columns ("1. ____   11. ____") become separate lines.
 */
function groupLines(items: Item[], page: number, aspect: number, source: 'text' | 'ocr'): Line[] {
  const words = items.flatMap((it) => it.words.map((w) => ({ w, size: it.size, bold: it.bold })));
  words.sort((a, b) => a.w.y + a.w.h / 2 - (b.w.y + b.w.h / 2));
  const rows: { cy: number; h: number; ws: typeof words }[] = [];
  for (const it of words) {
    const cy = it.w.y + it.w.h / 2;
    const row = rows.find((r) => Math.abs(r.cy - cy) < Math.max(r.h, it.w.h) * 0.55);
    if (row) {
      row.ws.push(it);
      row.cy = (row.cy * (row.ws.length - 1) + cy) / row.ws.length;
      row.h = Math.max(row.h, it.w.h);
    } else rows.push({ cy, h: it.w.h, ws: [it] });
  }
  const lines: Line[] = [];
  for (const row of rows.sort((a, b) => a.cy - b.cy)) {
    const ws = row.ws.sort((a, b) => a.w.x - b.w.x);
    // Gap threshold in width units: about 3 character heights.
    const charH = row.h / aspect; // height expressed in width units
    let seg: typeof ws = [];
    const flush = () => {
      if (!seg.length) return;
      const box = union(seg.map((s) => s.w));
      const ocrConf = seg.map((s) => s.w.confidence).filter((c): c is number => c !== null);
      lines.push({
        page,
        ...box,
        text: seg.map((s) => s.w.text).join(' '),
        size: Math.max(...seg.map((s) => s.size)),
        bold: seg.filter((s) => s.bold).length > seg.length / 2,
        words: seg.map((s) => s.w),
        source,
        confidence: ocrConf.length ? Math.round(ocrConf.reduce((a, b) => a + b, 0) / ocrConf.length) : null,
      });
      seg = [];
    };
    for (let i = 0; i < ws.length; i++) {
      if (seg.length) {
        const prev = seg[seg.length - 1].w;
        const gap = ws[i].w.x - (prev.x + prev.w);
        if (gap > charH * 3.2) flush();
      }
      seg.push(ws[i]);
    }
    flush();
  }
  return lines;
}

export function linesFromTextRuns(runs: TextRun[], page: number, aspect: number): Line[] {
  const items: Item[] = runs.map((r) => ({ words: runWords(r), size: r.size, bold: r.bold, confidence: null }));
  return groupLines(items, page, aspect, 'text');
}

export function linesFromOcr(ocr: OcrResult, page: number, widthPx: number, heightPx: number): Line[] {
  const items: Item[] = ocr.lines.map((l) => ({
    words: l.words.map((w) => ({
      text: w.text,
      confidence: w.confidence,
      x: w.bbox.x0 / widthPx,
      y: w.bbox.y0 / heightPx,
      w: (w.bbox.x1 - w.bbox.x0) / widthPx,
      h: (w.bbox.y1 - w.bbox.y0) / heightPx,
    })),
    size: (l.bbox.y1 - l.bbox.y0) / heightPx,
    bold: false,
    confidence: l.confidence,
  }));
  return groupLines(items, page, heightPx / widthPx, 'ocr');
}

/** Finds underscore blanks inside text-layer words ("Name: ______", "1. ____"). */
export function underscoreBlanks(lines: Line[]): Blank[] {
  const out: Blank[] = [];
  for (const l of lines) {
    for (const w of l.words) {
      const re = /_{3,}/g;
      let m: RegExpExecArray | null;
      const n = w.text.length || 1;
      while ((m = re.exec(w.text))) {
        out.push({ page: l.page, kind: 'underscore', x: w.x + (w.w * m.index) / n, y: w.y, w: (w.w * m[0].length) / n, h: w.h });
      }
    }
  }
  return out;
}

/** Grayscale copy of an RGBA buffer (0 = black, 255 = white). */
export function toGray(p: Pixels): { width: number; height: number; gray: Uint8Array } {
  const gray = new Uint8Array(p.width * p.height);
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
    gray[i] = (p.data[j] * 299 + p.data[j + 1] * 587 + p.data[j + 2] * 114) / 1000;
  }
  return { width: p.width, height: p.height, gray };
}

/**
 * Detects drawn horizontal rules (answer lines). A rule is a thin, long run of dark pixels at
 * least `minFrac` of the page width. Tolerates small breaks (scans) and merges adjacent rows.
 */
export function detectRules(g: { width: number; height: number; gray: Uint8Array }, page: number, minFrac = 0.04): Blank[] {
  const { width, height, gray } = g;
  const minLen = Math.max(12, Math.round(width * minFrac));
  const maxGap = Math.max(2, Math.round(width * 0.002));
  const segs: { y: number; x0: number; x1: number }[] = [];
  for (let y = 0; y < height; y++) {
    let start = -1;
    let lastDark = -1;
    const row = y * width;
    for (let x = 0; x <= width; x++) {
      const dark = x < width && gray[row + x] < 150;
      if (dark) {
        if (start < 0) start = x;
        lastDark = x;
      } else if (start >= 0 && x - lastDark > maxGap) {
        if (lastDark - start + 1 >= minLen) segs.push({ y, x0: start, x1: lastDark });
        start = -1;
      }
    }
  }
  // Merge segments on consecutive rows that overlap horizontally.
  const rules: { y0: number; y1: number; x0: number; x1: number }[] = [];
  for (const s of segs) {
    const r = rules.find((q) => s.y - q.y1 <= 2 && Math.min(q.x1, s.x1) - Math.max(q.x0, s.x0) > 0.6 * Math.min(q.x1 - q.x0, s.x1 - s.x0));
    if (r) {
      r.y1 = s.y;
      r.x0 = Math.min(r.x0, s.x0);
      r.x1 = Math.max(r.x1, s.x1);
    } else rules.push({ y0: s.y, y1: s.y, x0: s.x0, x1: s.x1 });
  }
  const maxThick = Math.max(4, Math.round(height * 0.005));
  return rules
    .filter((r) => r.y1 - r.y0 + 1 <= maxThick && r.x1 - r.x0 < width * 0.92) // exclude filled bars and full-width borders
    .map((r) => ({ page, kind: 'rule' as const, x: r.x0 / width, y: r.y0 / height, w: (r.x1 - r.x0 + 1) / width, h: (r.y1 - r.y0 + 1) / height }));
}

/** Fraction of dark pixels in a normalized box (0-1). Used to tell answered from blank. */
export function inkRatio(g: { width: number; height: number; gray: Uint8Array }, box: NormBox, threshold = 150): number {
  const x0 = Math.max(0, Math.floor(box.x * g.width));
  const y0 = Math.max(0, Math.floor(box.y * g.height));
  const x1 = Math.min(g.width, Math.ceil((box.x + box.w) * g.width));
  const y1 = Math.min(g.height, Math.ceil((box.y + box.h) * g.height));
  if (x1 <= x0 || y1 <= y0) return 0;
  let dark = 0;
  for (let y = y0; y < y1; y++) {
    const row = y * g.width;
    for (let x = x0; x < x1; x++) if (g.gray[row + x] < threshold) dark++;
  }
  return dark / ((x1 - x0) * (y1 - y0));
}

/** Removes header/footer lines that repeat on several pages and "Page 1 of 3" markers. */
export function removePageFurniture(pages: PageLayout[]): PageLayout[] {
  if (pages.length < 2) return pages.map((p) => ({ ...p, lines: p.lines.filter((l) => !isPageNumber(l.text)) }));
  const key = (l: Line) => `${l.text.toLowerCase().replace(/\d+/g, '#').trim()}@${Math.round(l.y * 40)}`;
  const counts = new Map<string, number>();
  for (const p of pages) for (const k of new Set(p.lines.map(key))) counts.set(k, (counts.get(k) ?? 0) + 1);
  return pages.map((p) => ({
    ...p,
    lines: p.lines.filter((l) => !isPageNumber(l.text) && !((l.y < 0.08 || l.y > 0.92) && (counts.get(key(l)) ?? 0) >= 2)),
  }));
}

function isPageNumber(t: string) {
  return /^\s*(page\s*)?\d+\s*(of|\/)\s*\d+\s*$/i.test(t) || /^\s*-\s*\d+\s*-\s*$/.test(t);
}
