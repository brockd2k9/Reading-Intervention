/**
 * In-progress importer work (the uploaded file, the running job and the draft being reviewed).
 * Kept in memory only: nothing here is saved until the teacher saves a template or a result.
 */
import { useSyncExternalStore } from 'react';
import { openDocument, sniffType, DocumentOpenError, type DocumentSource } from '../../lib/importer/document';
import { analyzeDocument, CancelledError, type AnalyzedPage, type Progress } from '../../lib/importer/analyze';
import { OcrEngine, EngineError } from '../../lib/importer/engines';
import { recognizeStructure, type RecognitionResult } from '../../lib/importer/recognize';
import { extractResponses, type ExtractionResult } from '../../lib/importer/extract';
import { gradeItem } from '../../lib/importer/grading';
import type { GradedItem, ImportTemplate } from '../../lib/importer/types';
import type { AppSettings } from '../../lib/types';

export const MAX_FILE_BYTES = 40 * 1024 * 1024;

export interface ImportFile {
  name: string;
  size: number;
  type: 'pdf' | 'png' | 'jpeg';
  bytes: Uint8Array;
  pages: number;
  /** Small preview of the first page. */
  thumbnail: string;
}

export interface Job {
  kind: 'analyze' | 'extract';
  status: 'running' | 'error' | 'cancelled';
  progress: Progress | null;
  error?: string;
  startedAt: number;
}

export interface TemplateDraft {
  recognition: RecognitionResult;
  pages: AnalyzedPage[];
  warnings: string[];
  usedOcr: boolean;
  file: ImportFile | null;
}

export interface GradingDraft {
  template: ImportTemplate;
  extraction: ExtractionResult | null;
  items: GradedItem[];
  file: ImportFile | null;
  /** Template match score (0-1) when the template was suggested automatically. */
  matchScore: number | null;
}

interface State {
  file: ImportFile | null;
  job: Job | null;
  templateDraft: TemplateDraft | null;
  grading: GradingDraft | null;
}

let state: State = { file: null, job: null, templateDraft: null, grading: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  for (const l of listeners) l();
};

export function useImportSession(): State {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
export const getSession = () => state;

export function setTemplateDraft(d: TemplateDraft | null) {
  set({ templateDraft: d });
}
export function setGrading(g: GradingDraft | null) {
  set({ grading: g });
}
export function updateGradingItems(items: GradedItem[]) {
  if (state.grading) set({ grading: { ...state.grading, items } });
}
export function clearFile() {
  set({ file: null, job: null });
}

// ---------------------------------------------------------------- opening files

export async function openFile(f: File): Promise<ImportFile> {
  if (f.size > MAX_FILE_BYTES) throw new DocumentOpenError(`This file is ${(f.size / 1048576).toFixed(1)} MB. The limit is ${MAX_FILE_BYTES / 1048576} MB. Save or scan the assessment at a lower resolution, or split it into smaller files.`);
  if (f.size === 0) throw new DocumentOpenError('This file is empty.');
  const bytes = new Uint8Array(await f.arrayBuffer());
  const type = sniffType(bytes);
  if (type === 'unknown') throw new DocumentOpenError('This file is not a PDF or a PNG/JPEG image. Choose a PDF of the assessment.');
  let doc: DocumentSource | null = null;
  try {
    doc = await openDocument(bytes, f.name);
    const c = await doc.render(0, 360);
    const thumbnail = (c as HTMLCanvasElement).toDataURL('image/jpeg', 0.8);
    c.width = 0;
    const file: ImportFile = { name: f.name, size: f.size, type, bytes, pages: doc.numPages, thumbnail };
    set({ file, job: null });
    return file;
  } finally {
    doc?.destroy();
  }
}

// ---------------------------------------------------------------- jobs

let controller: AbortController | null = null;
let engine: OcrEngine | null = null;

function makeOcrGetter(onProgress: (p: Progress) => void) {
  let pending: Promise<OcrEngine> | null = null;
  return () =>
    (pending ??= OcrEngine.create((status, progress) => {
      onProgress({ stage: 'ocr-start', page: state.job?.progress?.page ?? 0, pages: state.job?.progress?.pages ?? 0, message: `Starting the text recognition engine${status ? ` (${status.toLowerCase()})` : ''}`, fraction: state.job?.progress?.fraction ?? 0.02 * progress });
    }).then((e) => (engine = e)));
}

async function finishEngine() {
  const e = engine;
  engine = null;
  await e?.terminate();
}

/** Stops the running job immediately (also stops OCR inside the current page). */
export async function cancelJob() {
  controller?.abort();
  await finishEngine();
  if (state.job?.status === 'running') set({ job: { ...state.job, status: 'cancelled', error: undefined } });
}

function friendly(e: unknown): string {
  if (e instanceof DocumentOpenError || e instanceof EngineError) return e.message;
  const m = e instanceof Error ? e.message : String(e);
  if (/memory|allocation/i.test(m)) return 'The browser ran out of memory while processing this document. Close other tabs, or split the document into smaller files, and try again.';
  return `Processing stopped because of an unexpected problem: ${m}. Try again; if it keeps happening, scan or save the document again.`;
}

async function runJob<T>(kind: Job['kind'], work: (signal: AbortSignal, onProgress: (p: Progress) => void, getOcr: () => Promise<OcrEngine>) => Promise<T>): Promise<T | null> {
  controller?.abort();
  const ctl = new AbortController();
  controller = ctl;
  set({ job: { kind, status: 'running', progress: null, startedAt: Date.now() } });
  const onProgress = (p: Progress) => {
    if (controller === ctl && state.job?.status === 'running') set({ job: { ...state.job, progress: p } });
  };
  try {
    const out = await work(ctl.signal, onProgress, makeOcrGetter(onProgress));
    if (ctl.signal.aborted) return null;
    set({ job: null });
    return out;
  } catch (e) {
    if (e instanceof CancelledError || ctl.signal.aborted) {
      set({ job: { kind, status: 'cancelled', progress: null, startedAt: 0 } });
      return null;
    }
    set({ job: { kind, status: 'error', progress: null, error: friendly(e), startedAt: 0 } });
    return null;
  } finally {
    await finishEngine();
    if (controller === ctl) controller = null;
  }
}

/** Workflow A: blank assessment -> draft template for review. */
export async function runAnalyze(file: ImportFile, settings: AppSettings): Promise<boolean> {
  const result = await runJob('analyze', async (signal, onProgress, getOcr) => {
    const doc = await openDocument(file.bytes, file.name);
    try {
      const a = await analyzeDocument(doc, { signal, onProgress, getOcr, maxPages: settings.importer.maxPages });
      const recognition = recognizeStructure({ pages: a.pages.map((p) => p.layout), fileName: file.name });
      recognition.template.rules = { ...recognition.template.rules, autoAcceptConfidence: settings.importer.autoAcceptConfidence, reviewAllOcr: settings.importer.reviewAllOcr };
      return { recognition, pages: a.pages, warnings: a.warnings, usedOcr: a.usedOcr, file };
    } finally {
      doc.destroy();
    }
  });
  if (result) set({ templateDraft: result });
  return !!result;
}

/** Workflow B: completed copy + template -> graded items for review. */
export async function runExtract(file: ImportFile, template: ImportTemplate, settings: AppSettings, matchScore: number | null): Promise<boolean> {
  const result = await runJob('extract', async (signal, onProgress, getOcr) => {
    const doc = await openDocument(file.bytes, file.name);
    try {
      return await extractResponses(doc, template, { signal, onProgress, getOcr, maxPages: settings.importer.maxPages });
    } finally {
      doc.destroy();
    }
  });
  if (!result) return false;
  // The stricter of the template's rule and the current Settings decides what may be accepted automatically.
  const strict = {
    ...template.rules,
    autoAcceptConfidence: Math.max(template.rules.autoAcceptConfidence, settings.importer.autoAcceptConfidence),
    reviewAllOcr: template.rules.reviewAllOcr || settings.importer.reviewAllOcr,
  };
  const items = template.questions.map((q) => gradeItem(q, result.responses[q.id], strict));
  set({ grading: { template, extraction: result, items, file, matchScore } });
  return true;
}

/** Text of the first page, for choosing a template (uses OCR for scans). */
export async function firstPageText(file: ImportFile): Promise<string | null> {
  return runJob('extract', async (signal, onProgress, getOcr) => {
    const doc = await openDocument(file.bytes, file.name);
    try {
      const a = await analyzeDocument(doc, { signal, onProgress, getOcr, maxPages: 1 });
      return a.pages[0]?.layout.lines.map((l) => l.text).join('\n') ?? '';
    } finally {
      doc.destroy();
    }
  });
}

/** Manual entry: a grading draft with no document; the teacher enters every answer. */
export function startManualGrading(template: ImportTemplate) {
  const items = template.questions.map((q) => gradeItem(q, { source: 'none', recognized: null, confidence: null, blank: false }, template.rules));
  set({ grading: { template, extraction: null, items, file: null, matchScore: null } });
}
