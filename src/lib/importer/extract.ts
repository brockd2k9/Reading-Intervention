/**
 * Reading a completed copy of an assessment: lines the copy up with the saved template, then reads
 * each answer area (typed text, PDF form fields, handwriting via OCR, circled or ticked choices).
 * Every value read from an image carries a confidence estimate and a picture of the area so the
 * teacher can check it. Nothing is filled in when nothing can be read.
 */
import type { CanvasLike, DocumentSource, FormFieldValue } from './document';
import { canvasPixels, cropCanvas } from './document';
import type { OcrEngine } from './engines';
import { analyzePage, canvasToDataUrl, CancelledError, DEFAULT_MAX_PAGES, releaseCanvas, type Progress } from './analyze';
import { inkRatio, toGray, type Line, type PageLayout } from './layout';
import type { ImportTemplate, NormBox, PageBox, TemplateQuestion } from './types';
import type { ResponseInput } from './grading';

// ---------------------------------------------------------------- template matching

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);

/** How well a document's first page matches a template's first page (0-1, word overlap). */
export function fingerprintSimilarity(pageText: string, fingerprint: string): number {
  const a = new Set(words(pageText));
  const b = new Set(words(fingerprint));
  if (!a.size || !b.size) return 0;
  let both = 0;
  for (const w of b) if (a.has(w)) both++;
  // Completed copies add names and answers, so measure how much of the template is present.
  return both / b.size;
}

export function rankTemplates(pageText: string, templates: ImportTemplate[]): { template: ImportTemplate; score: number }[] {
  return templates
    .filter((t) => !t.archived && t.layout?.fingerprint)
    .map((t) => ({ template: t, score: fingerprintSimilarity(pageText, t.layout!.fingerprint) }))
    .sort((a, b) => b.score - a.score);
}

/** Form or version printed on the copy ("Form B"), if any. */
export function detectForm(text: string): string | null {
  const m = text.match(/\b(form|version)\s*:?\s*([A-Z0-9]{1,2})\b/i);
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2].toUpperCase()}` : null;
}

// ---------------------------------------------------------------- alignment

export interface Transform {
  ax: number;
  bx: number;
  ay: number;
  by: number;
}
export const IDENTITY: Transform = { ax: 1, bx: 0, ay: 1, by: 0 };

const norm = (s: string) => s.toLowerCase().replace(/_+/g, ' ').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

function fit(pairs: [number, number][]): { a: number; b: number } | null {
  if (pairs.length < 2) return null;
  const n = pairs.length;
  const mx = pairs.reduce((s, p) => s + p[0], 0) / n;
  const my = pairs.reduce((s, p) => s + p[1], 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const [x, y] of pairs) {
    sxx += (x - mx) ** 2;
    sxy += (x - mx) * (y - my);
  }
  if (sxx < 1e-4) return { a: 1, b: my - mx }; // all anchors at one position: shift only
  const a = sxy / sxx;
  if (a < 0.8 || a > 1.25) return null; // implausible scale: alignment failed
  return { a, b: my - a * mx };
}

/**
 * Finds the scale and offset that map template coordinates to the copy, from printed text found
 * in both (anchors). Returns the transform and how many anchors were matched.
 */
export function alignPage(template: ImportTemplate, page: number, lines: Line[]): { t: Transform; matched: number; residual: number } {
  const anchors = (template.layout?.anchors ?? []).filter((a) => a.page === page);
  const byText = new Map<string, Line[]>();
  for (const l of lines) {
    const k = norm(l.text);
    if (k.length >= 4) byText.set(k, [...(byText.get(k) ?? []), l]);
  }
  const pairs: { ax: number; ay: number; lx: number; ly: number }[] = [];
  for (const a of anchors) {
    const hits = byText.get(norm(a.text));
    if (hits?.length === 1) pairs.push({ ax: a.x, ay: a.y, lx: hits[0].x, ly: hits[0].y });
  }
  const fx = fit(pairs.map((p) => [p.ax, p.lx]));
  const fy = fit(pairs.map((p) => [p.ay, p.ly]));
  if (!fx || !fy || pairs.length < 3) return { t: IDENTITY, matched: pairs.length, residual: NaN };
  const t = { ax: fx.a, bx: fx.b, ay: fy.a, by: fy.b };
  // Drop outliers (wrong matches) and refit once.
  const err = pairs.map((p) => Math.hypot(t.ax * p.ax + t.bx - p.lx, t.ay * p.ay + t.by - p.ly));
  const good = pairs.filter((_, k) => err[k] < 0.02);
  if (good.length >= 3 && good.length < pairs.length) {
    const gx = fit(good.map((p) => [p.ax, p.lx]));
    const gy = fit(good.map((p) => [p.ay, p.ly]));
    if (gx && gy) Object.assign(t, { ax: gx.a, bx: gx.b, ay: gy.a, by: gy.b });
  }
  const residual = good.length ? good.reduce((s, p) => s + Math.hypot(t.ax * p.ax + t.bx - p.lx, t.ay * p.ay + t.by - p.ly), 0) / good.length : NaN;
  return { t, matched: good.length, residual };
}

export function mapBox(b: NormBox, t: Transform): NormBox {
  return { x: t.ax * b.x + t.bx, y: t.ay * b.y + t.by, w: t.ax * b.w, h: t.ay * b.h };
}

// ---------------------------------------------------------------- reading regions

const overlap = (a: NormBox, b: NormBox) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const area = (b: NormBox) => Math.max(1e-9, b.w * b.h);

/** Words of the copy inside a region, excluding underscores and printed text that is also in the blank form. */
function wordsIn(lines: Line[], region: NormBox, printed: Set<string>) {
  const out: { text: string; confidence: number | null }[] = [];
  for (const l of lines) {
    for (const w of l.words) {
      const cx = w.x + w.w / 2;
      const cy = w.y + w.h / 2;
      if (cx < region.x || cx > region.x + region.w || cy < region.y || cy > region.y + region.h) continue;
      const t = w.text.replace(/_+/g, '').trim();
      if (!t || /^[.,:;|]+$/.test(t)) continue;
      if (printed.has(`${l.page}|${t.toLowerCase()}|${Math.round(w.x * 50)}|${Math.round(w.y * 50)}`)) continue;
      out.push({ text: t, confidence: w.confidence });
    }
  }
  return out;
}

const WHITELIST: Partial<Record<TemplateQuestion['kind'], string>> = {
  numeric: '0123456789.,-/ ',
  'multiple-choice': 'ABCDEFGHabcdefgh',
  'true-false': 'TFtfrueals',
  spelling: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'-",
};

export interface ExtractedField {
  text: string | null;
  confidence: number | null;
  crop?: string;
}

export interface ExtractionResult {
  /** Response for each question id. */
  responses: Record<string, ResponseInput>;
  header: { name?: ExtractedField; date?: ExtractedField; form?: ExtractedField; score?: ExtractedField; grade?: ExtractedField; teacher?: ExtractedField };
  formOnCopy: string | null;
  sourceKind: 'text' | 'scan' | 'form' | 'mixed';
  warnings: string[];
  pages: { page: number; source: 'text' | 'ocr'; anchors: number; aligned: boolean; confidence: number | null; preview: string; previewWidth: number; previewHeight: number }[];
  /** Areas on the copy (after alignment) for highlighting on the page previews. */
  regions: Record<string, PageBox>;
}

export interface ExtractOptions {
  signal?: AbortSignal;
  onProgress?: (p: Progress) => void;
  getOcr?: () => Promise<OcrEngine>;
  maxPages?: number;
}

function cropUrl(work: CanvasLike, box: NormBox, pad = 0.006): string {
  const c = cropCanvas(work, box, pad);
  // Keep review images small.
  const url = canvasToDataUrl(c, 'image/png');
  releaseCanvas(c);
  return url;
}

/** Ink in an answer area once printed rules are removed (handwriting, marks). */
function answerInk(work: CanvasLike, box: NormBox): number {
  const c = cropCanvas(work, box, 0);
  try {
    eraseRules(c);
    const g = toGray(canvasPixels(c));
    return inkRatio(g, { x: 0.02, y: 0.05, w: 0.96, h: 0.9 }, 140);
  } finally {
    releaseCanvas(c);
  }
}


/** Erases long horizontal rules (answer lines, box edges) from an answer crop so they do not confuse OCR. */
export function eraseRules(c: CanvasLike, minFrac = 0.3) {
  const ctx = c.getContext('2d')!;
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const W = c.width;
  const H = c.height;
  const minLen = Math.max(10, Math.round(W * minFrac));
  const dark = (i: number) => d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114 < 170;
  // 1) Mark pixels that belong to long horizontal dark runs.
  const rule = new Uint8Array(W * H);
  const maxGap = 4; // scanner noise breaks lines into pieces
  for (let y = 0; y < H; y++) {
    let start = -1;
    let last = -1;
    for (let x = 0; x <= W; x++) {
      const on = x < W && dark(y * W + x);
      if (on) {
        if (start < 0) start = x;
        last = x;
      } else if (start >= 0 && (x === W || x - last > maxGap)) {
        if (last - start + 1 >= minLen) rule.fill(1, y * W + start, y * W + last + 1);
        start = -1;
      }
    }
  }
  // 2) Erase each vertical stretch of rule pixels unless a stroke continues above and below it.
  for (let x = 0; x < W; x++) {
    let y = 0;
    while (y < H) {
      if (!rule[y * W + x]) {
        y++;
        continue;
      }
      const top = y;
      while (y < H && rule[y * W + x]) y++;
      const bottom = y - 1;
      const up = top > 0 && dark((top - 1) * W + x);
      const down = bottom < H - 1 && dark((bottom + 1) * W + x);
      if (up && down) continue;
      for (let k = top; k <= bottom; k++) d[(k * W + x) * 4] = d[(k * W + x) * 4 + 1] = d[(k * W + x) * 4 + 2] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

async function ocrRegion(ocr: OcrEngine, work: CanvasLike, box: NormBox, q: TemplateQuestion | null): Promise<{ text: string; confidence: number }> {
  const c = cropCanvas(work, box, 0.004);
  try {
    eraseRules(c);
    const multi = q?.kind === 'written';
    const whitelist = q ? WHITELIST[q.kind] : undefined;
    const attempts: { psm: number; whitelist?: string }[] = multi ? [{ psm: 6 }] : [{ psm: 7, whitelist }, { psm: 8, whitelist }, { psm: 6 }];
    for (const a of attempts) {
      const r = await ocr.recognize(c, a);
      let ws = r.words.filter((w) => w.text.replace(/[_|]/g, '').trim());
      // Fragments (cut-off letters from the line above, smudges) come back with very low confidence.
      if (ws.some((w) => w.confidence >= 60)) ws = ws.filter((w) => w.confidence >= 25);
      const text = ws.map((w) => w.text.replace(/_+/g, '')).join(' ').replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const confidence = Math.round(ws.reduce((s, w) => s + w.confidence, 0) / ws.length);
      return { text, confidence };
    }
    return { text: '', confidence: 0 };
  } finally {
    releaseCanvas(c);
  }
}

/** Picks the marked choice by comparing ink among the choices of one question (self-calibrating). */
export function detectMark(inks: Record<string, number>): { choice: string | null; confidence: number; flags: string[] } {
  const entries = Object.entries(inks);
  if (!entries.length) return { choice: null, confidence: 0, flags: [] };
  const sorted = [...entries].sort((a, b) => b[1] - a[1]);
  const values = entries.map(([, v]) => v).sort((a, b) => a - b);
  const base = values[Math.floor((values.length - 1) / 2)]; // lower median: unmarked choices
  const margin = (v: number) => v - base;
  const marked = sorted.filter(([, v]) => margin(v) > Math.max(0.025, base * 0.5));
  if (!marked.length) return { choice: null, confidence: margin(sorted[0][1]) < 0.01 ? 95 : 60, flags: margin(sorted[0][1]) < 0.01 ? [] : ['A faint mark may be present; check the picture.'] };
  if (marked.length > 1) {
    const ratio = margin(marked[1][1]) / margin(marked[0][1]);
    if (ratio > 0.6) return { choice: marked[0][0], confidence: 40, flags: [`More than one choice appears to be marked (${marked.map((m) => m[0]).join(', ')}).`] };
  }
  const second = marked[1] ? margin(marked[1][1]) : margin(sorted[1]?.[1] ?? base);
  const strength = Math.min(1, (margin(marked[0][1]) - Math.max(0, second)) / 0.08);
  return { choice: marked[0][0], confidence: Math.round(70 + 28 * strength), flags: [] };
}

/** Like inkRatio, but ignoring pixels inside the given word boxes (printed text of a typed PDF). */
export function inkOutside(g: { width: number; height: number; gray: Uint8Array }, box: NormBox, words: NormBox[], threshold = 150): number {
  const x0 = Math.max(0, Math.floor(box.x * g.width));
  const y0 = Math.max(0, Math.floor(box.y * g.height));
  const x1 = Math.min(g.width, Math.ceil((box.x + box.w) * g.width));
  const y1 = Math.min(g.height, Math.ceil((box.y + box.h) * g.height));
  if (x1 <= x0 || y1 <= y0) return 0;
  const pad = 2;
  const masks = words
    .filter((w) => w.x < box.x + box.w && w.x + w.w > box.x && w.y < box.y + box.h && w.y + w.h > box.y)
    .map((w) => [Math.floor(w.x * g.width) - pad, Math.floor(w.y * g.height) - pad, Math.ceil((w.x + w.w) * g.width) + pad, Math.ceil((w.y + w.h) * g.height) + pad]);
  let dark = 0;
  for (let y = y0; y < y1; y++) {
    const row = y * g.width;
    for (let x = x0; x < x1; x++) {
      if (g.gray[row + x] >= threshold) continue;
      if (masks.some(([a, b, c, d]) => x >= a && x < c && y >= b && y < d)) continue;
      dark++;
    }
  }
  return dark / ((x1 - x0) * (y1 - y0));
}

/**
 * Ink in a narrow strip just left of each choice, where students often tick. Returns the choice whose strip
 * clearly stands out from the others (a likely mark beside it), or null.
 */
export function besideMarks(g: { width: number; height: number; gray: Uint8Array }, boxes: Record<string, NormBox>, words: NormBox[] = []): string | null {
  const entries = Object.entries(boxes);
  if (entries.length < 2) return null;
  const inks = entries.map(([k, b]) => {
    const strip = { x: b.x - 0.022, y: b.y, w: 0.02, h: b.h };
    return [k, words.length ? inkOutside(g, strip, words, 140) : inkRatio(g, strip, 140)] as const;
  });
  const sorted = [...inks].sort((a, b) => b[1] - a[1]);
  const values = inks.map(([, v]) => v).sort((a, b) => a - b);
  const base = values[Math.floor((values.length - 1) / 2)];
  const top = sorted[0][1] - base;
  const next = (sorted[1]?.[1] ?? base) - base;
  return top > Math.max(0.03, base * 0.6) && top > next * 2 ? sorted[0][0] : null;
}

/** Text on the question's option line in a typed copy that the blank form did not print (e.g. a typed "X"). */
export function addedText(lines: Line[], span: NormBox, q: TemplateQuestion): string | null {
  // The single printed line that runs through the choices (the line whose middle is closest to theirs).
  const mid = span.y + span.h / 2;
  const near = lines.filter((l) => Math.abs(l.y + l.h / 2 - mid) < Math.max(span.h, l.h) * 0.6);
  if (!near.length) return null;
  const best = near.sort((a, b) => Math.abs(a.y + a.h / 2 - mid) - Math.abs(b.y + b.h / 2 - mid))[0];
  const band = near.filter((l) => Math.abs(l.y + l.h / 2 - (best.y + best.h / 2)) < best.h * 0.35);
  let text = ' ' + band.map((l) => l.text).join(' ') + ' ';
  const expected = [q.label, ...(q.prompt ?? '').split(/\s+/), ...(q.options ?? Object.keys(q.optionRegions ?? {})), ...Object.values(q.optionText ?? {}).flatMap((t) => t.split(/\s+/))]
    .map((t) => t.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const tok of expected) {
    const at = text.indexOf(tok);
    if (at >= 0) text = text.slice(0, at) + ' ' + text.slice(at + tok.length);
  }
  const left = text.replace(/[\s_.,:;()?!-]+/g, '');
  return left ? left.slice(0, 12) : null;
}

function fieldFor(fields: FormFieldValue[], region: NormBox): FormFieldValue | undefined {
  return fields.filter((f) => overlap(f, region) > 0).sort((a, b) => overlap(b, region) / area(b) - overlap(a, region) / area(a))[0];
}

export async function extractResponses(src: DocumentSource, template: ImportTemplate, opts: ExtractOptions = {}): Promise<ExtractionResult> {
  const { signal, onProgress = () => undefined } = opts;
  const warnings: string[] = [];
  const expected = template.layout?.pageCount ?? Math.max(1, ...template.questions.map((q) => (q.answerRegion?.page ?? 0) + 1));
  const max = Math.min(opts.maxPages ?? DEFAULT_MAX_PAGES, src.numPages);
  if (src.numPages !== expected) warnings.push(`The template has ${expected} page${expected === 1 ? '' : 's'}, but this document has ${src.numPages}. Answers on missing pages cannot be read; check the page order.`);
  const n = Math.min(max, expected);
  const responses: Record<string, ResponseInput> = {};
  const regions: Record<string, PageBox> = {};
  const header: ExtractionResult['header'] = {};
  const pagesOut: ExtractionResult['pages'] = [];
  let formOnCopy: string | null = null;
  const sources = new Set<string>();
  let ocr: OcrEngine | null = null;
  const getOcr = async () => {
    if (!opts.getOcr) throw new Error('Text recognition is not available.');
    ocr ??= await opts.getOcr();
    return ocr;
  };

  for (let i = 0; i < n; i++) {
    if (signal?.aborted) throw new CancelledError();
    const report = (stage: Progress['stage'], message: string, within = 0) => onProgress({ stage, page: i + 1, pages: n, message: `${message} of ${n}`, fraction: Math.min(1, (i + within * 0.5) / n) });
    const fields = (await src.formFields(i)).filter((f) => f.kind !== 'other');
    const pa = await analyzePage(src, i, { signal, getOcr: opts.getOcr ? getOcr : undefined, keepWork: true, report });
    const layout: PageLayout = pa.page.layout;
    const work = pa.work!;
    warnings.push(...pa.warnings);
    try {
      const text = layout.lines.map((l) => l.text).join('\n');
      if (i === 0) formOnCopy = detectForm(text);
      const align = layout.source === 'ocr' ? alignPage(template, i, layout.lines) : { t: IDENTITY, matched: 0, residual: 0 };
      const aligned = layout.source === 'text' || align.matched >= 3;
      if (layout.source === 'ocr' && !aligned) warnings.push(`Page ${i + 1}: the copy could not be lined up with the template (only ${align.matched} printed lines matched). Answer areas may be slightly off; check every answer on this page.`);
      pagesOut.push({ page: i, source: layout.source, anchors: align.matched, aligned, confidence: layout.ocrConfidence, preview: pa.page.preview, previewWidth: pa.page.previewWidth, previewHeight: pa.page.previewHeight });
      const g = toGray(canvasPixels(work));
      // Printed words of the blank form (text-layer templates are exact; skip them inside answer areas).
      const printed = new Set<string>();
      const qs = template.questions.filter((q) => (q.answerRegion?.page ?? q.optionRegions?.[Object.keys(q.optionRegions ?? {})[0]]?.page) === i);

      // Header fields (name, date...)
      for (const fl of template.formLabels.filter((f) => f.region.page === i)) {
        const box = mapBox(fl.region, align.t);
        regions[`label:${fl.key}`] = { ...box, page: i };
        const field = fieldFor(fields, box);
        let value: ExtractedField;
        if (field?.kind === 'text' && field.value?.trim()) value = { text: field.value.trim(), confidence: null };
        else if (layout.source === 'text') {
          const ws = wordsIn(layout.lines, box, printed);
          value = { text: ws.map((w) => w.text).join(' ') || null, confidence: null };
        } else {
          if (answerInk(work, box) < 0.004) value = { text: null, confidence: 90, crop: cropUrl(work, box) };
          else {
            const r = await ocrRegion(await getOcr(), work, box, null);
            value = { text: r.text || null, confidence: r.confidence, crop: cropUrl(work, box) };
          }
        }
        if (fl.key !== 'other' && !header[fl.key]) header[fl.key] = value;
      }

      for (const [k, q] of qs.entries()) {
        if (signal?.aborted) throw new CancelledError();
        report('ocr', `Reading answers on page ${i + 1} (${k + 1}/${qs.length})`, 0.6 + (0.4 * k) / Math.max(1, qs.length));
        const box = q.answerRegion ? mapBox(q.answerRegion, align.t) : null;
        if (box) regions[q.id] = { ...box, page: i };
        // 1) PDF form fields
        const optionBoxes = q.optionRegions ? Object.fromEntries(Object.entries(q.optionRegions).map(([key, b]) => [key, mapBox(b, align.t)])) : null;
        if (fields.length && (box || optionBoxes)) {
          if (optionBoxes) {
            const checked = Object.entries(optionBoxes).filter(([, b]) => fields.some((f) => (f.kind === 'checkbox' || f.kind === 'radio') && f.checked && overlap(f, b) > 0)).map(([key]) => key);
            if (checked.length || fields.some((f) => Object.values(optionBoxes).some((b) => overlap(f, b) > 0))) {
              responses[q.id] = { source: 'form-field', recognized: checked.join(' ') || null, confidence: null, blank: !checked.length, flags: checked.length > 1 ? [`More than one choice is checked (${checked.join(', ')}).`] : undefined };
              sources.add('form');
              continue;
            }
          }
          const f = box ? fieldFor(fields, box) : undefined;
          if (f && (f.kind === 'text' || f.kind === 'choice')) {
            responses[q.id] = { source: 'form-field', recognized: f.value?.trim() || null, confidence: null, blank: !f.value?.trim() };
            sources.add('form');
            continue;
          }
          if (f && f.kind === 'radio' && f.checked) {
            responses[q.id] = { source: 'form-field', recognized: f.option ?? null, confidence: null, blank: false };
            sources.add('form');
            continue;
          }
        }
        // 2) Typed text in the PDF
        if (layout.source === 'text' && box) {
          const ws = wordsIn(layout.lines, box, printed);
          if (ws.length) {
            responses[q.id] = { source: 'text-layer', recognized: ws.map((w) => w.text).join(' '), confidence: null, blank: false, crop: cropUrl(work, box) };
            sources.add('text');
            continue;
          }
        }
        // 3) Marks on choices (circled, ticked or shaded)
        if (optionBoxes && Object.keys(optionBoxes).length >= 2) {
          // In a typed PDF the printed words are known exactly: leave them out so only added marks count.
          const words = layout.source === 'text' ? layout.lines.flatMap((l) => l.words) : [];
          const inks = Object.fromEntries(Object.entries(optionBoxes).map(([key, b]) => [key, words.length ? inkOutside(g, b, words, 140) : inkRatio(g, b, 140)]));
          const m = detectMark(inks);
          const all = Object.values(optionBoxes);
          const span = { x: Math.min(...all.map((b) => b.x)), y: Math.min(...all.map((b) => b.y)), w: 0, h: 0 };
          span.w = Math.max(...all.map((b) => b.x + b.w)) - span.x;
          span.h = Math.max(...all.map((b) => b.y + b.h)) - span.y;
          const flags = [...m.flags];
          if (!m.choice) {
            // Nothing stands out on the choices themselves. Before calling the question unanswered, look for
            // marks next to the choices (a tick or X just left of a letter) and, in typed PDFs, for added text.
            const beside = besideMarks(g, optionBoxes, words);
            if (beside) flags.push(`There is a mark next to choice ${beside} rather than on it. Check which choice the student meant.`);
            else if (layout.source === 'text') {
              const extra = addedText(layout.lines, span, q);
              if (extra) flags.push(`Something was added on this question's line (“${extra}”). Check which choice the student marked.`);
            }
          }
          responses[q.id] = { source: 'mark-detection', recognized: m.choice, confidence: m.confidence, blank: !m.choice, flags: flags.length ? flags : undefined, crop: cropUrl(work, { x: span.x - 0.04, y: span.y, w: span.w + 0.04, h: span.h }, 0.01) };
          regions[q.id] = { ...span, page: i };
          sources.add(layout.source === 'ocr' ? 'scan' : 'text');
          continue;
        }
        if (!box) {
          responses[q.id] = { source: 'none', recognized: null, confidence: null, blank: false };
          continue;
        }
        // 4) Handwriting or printing in the answer area (OCR)
        const crop = cropUrl(work, box);
        if (q.kind === 'item') {
          responses[q.id] = { source: 'none', recognized: null, confidence: null, blank: false, crop };
          continue;
        }
        const ink = answerInk(work, box);
        if (ink < 0.004) {
          responses[q.id] = { source: 'ocr', recognized: null, confidence: ink < 0.0015 ? 97 : 75, blank: true, crop };
          sources.add('scan');
          continue;
        }
        if (!opts.getOcr) {
          responses[q.id] = { source: 'none', recognized: null, confidence: null, blank: false, crop };
          continue;
        }
        const r = await ocrRegion(await getOcr(), work, box, q);
        responses[q.id] = r.text
          ? { source: 'ocr', recognized: r.text, confidence: r.confidence, blank: false, crop }
          : { source: 'ocr', recognized: null, confidence: 30, blank: false, crop, flags: ['Something is written here, but it could not be read.'] };
        sources.add('scan');
      }
    } finally {
      releaseCanvas(work);
    }
  }
  for (const q of template.questions) {
    if (!responses[q.id]) responses[q.id] = { source: 'none', recognized: null, confidence: null, blank: false };
  }
  if (template.form && formOnCopy && formOnCopy.toLowerCase() !== template.form.toLowerCase()) {
    warnings.push(`This copy appears to be ${formOnCopy}, but the template is ${template.form}. Different forms may have different questions and answers; use the matching template.`);
  }
  onProgress({ stage: 'done', page: n, pages: n, message: 'Done', fraction: 1 });
  const sourceKind = sources.size > 1 ? 'mixed' : sources.has('form') ? 'form' : sources.has('scan') ? 'scan' : 'text';
  return { responses, header, formOnCopy, sourceKind, warnings, pages: pagesOut, regions };
}

// ---------------------------------------------------------------- students and dates

export interface StudentLike {
  id: string;
  firstName: string;
  lastName: string;
}

const simple = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z\s'-]/g, ' ').replace(/\s+/g, ' ').trim();

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const similarity = (a: string, b: string) => (a && b ? 1 - editDistance(a, b) / Math.max(a.length, b.length) : 0);

/**
 * Suggests students whose name resembles the name read from the document. This is only a
 * suggestion: the teacher always confirms the student before anything is saved.
 */
export function suggestStudents<T extends StudentLike>(name: string | null | undefined, students: T[]): { student: T; score: number; exact: boolean }[] {
  const n = simple(name ?? '');
  if (n.length < 2) return [];
  const out = students.map((s) => {
    const first = simple(s.firstName);
    const last = simple(s.lastName);
    const full = `${first} ${last}`.trim();
    const reversed = `${last} ${first}`.trim();
    const exact = n === full || n === reversed || n.replace(/,/g, '') === reversed;
    const score = Math.max(similarity(n, full), similarity(n, reversed), last ? 0 : similarity(n, first), n.split(' ').length === 1 ? 0.85 * Math.max(similarity(n, first), similarity(n, last)) : 0);
    return { student: s, score: exact ? 1 : score, exact };
  });
  return out.filter((x) => x.score >= 0.6).sort((a, b) => b.score - a.score).slice(0, 5);
}

/** Parses a written date (e.g. 3/14/2026, 14-03-26, March 14, 2026). Returns YYYY-MM-DD or null. */
export function parseWrittenDate(text: string | null | undefined, dayFirst = false): string | null {
  if (!text) return null;
  const t = text.trim();
  const iso = t.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  const valid = (y: number, m: number, d: number) => {
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
  };
  if (iso) return valid(+iso[1], +iso[2], +iso[3]);
  const num = t.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/);
  if (num) {
    const y = num[3].length === 2 ? 2000 + Number(num[3]) : Number(num[3]);
    const [a, b] = [Number(num[1]), Number(num[2])];
    return dayFirst ? valid(y, b, a) : valid(y, a, b);
  }
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const named = t.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/);
  if (named) {
    const m = months.indexOf(named[1].slice(0, 3).toLowerCase());
    if (m >= 0) return valid(Number(named[3]), m + 1, Number(named[2]));
  }
  return null;
}
