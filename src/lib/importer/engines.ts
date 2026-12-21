/**
 * Offline document engines: PDF.js (text, layout, rendering) and Tesseract.js (OCR).
 *
 * Everything is loaded from blocks embedded in the HTML file (scripts/embedded-assets.mjs).
 * Nothing is fetched from the network; the application's Content Security Policy forbids it.
 *
 * Verified constraints of a file:// page in Chromium (see DEVELOPMENT.md):
 * - Module workers cannot be created from blob: URLs, so the PDF.js worker runs as a classic script.
 * - Blob workers cannot importScripts() other blob URLs, so the OCR worker is assembled from the
 *   Tesseract core, the language data and the Tesseract worker script into a single blob.
 * - Language data is handed to Tesseract through an in-worker fetch stand-in that only serves the
 *   embedded file (tesseract.js 7 mishandles language objects passed directly).
 */
import type * as PdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

export type Pdfjs = typeof PdfjsLib;

// ---------------------------------------------------------------- embedded assets

function assetElement(id: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  return document.getElementById(`rim-asset-${id}`);
}

export function hasEmbeddedEngines(): boolean {
  return !!assetElement('pdf-lib') && !!assetElement('ocr-core');
}

function assetText(id: string): string {
  const el = assetElement(id);
  if (!el) throw new EngineError('The document engines are missing from this copy of the application. Please use the original ReadingInterventionManager.html file.');
  const raw = el.textContent ?? '';
  return el.getAttribute('type') === 'application/x-base64-text' ? new TextDecoder().decode(base64ToBytes(raw)) : raw;
}

function assetBase64(id: string): string {
  const el = assetElement(id);
  if (!el) throw new EngineError(`Embedded data "${id}" is missing from this copy of the application.`);
  return (el.textContent ?? '').trim();
}

export function base64ToBytes(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function scriptUrl(source: string | string[]): string {
  return URL.createObjectURL(new Blob(Array.isArray(source) ? source : [source], { type: 'text/javascript' }));
}

export class EngineError extends Error {}

// ---------------------------------------------------------------- PDF.js

let pdfjsPromise: Promise<Pdfjs> | null = null;
let pdfjsOverride: Pdfjs | null = null;
let pdfDocOverride: Record<string, unknown> | null = null;

/** Tests (Node) inject the pdfjs-dist module and document options directly. */
export function setPdfjsForTests(lib: Pdfjs, documentOptions: Record<string, unknown>) {
  pdfjsOverride = lib;
  pdfDocOverride = documentOptions;
}

export function loadPdfjs(): Promise<Pdfjs> {
  if (pdfjsOverride) return Promise.resolve(pdfjsOverride);
  pdfjsPromise ??= (async () => {
    const url = scriptUrl(assetText('pdf-lib'));
    const lib = (await import(/* @vite-ignore */ url)) as Pdfjs;
    const worker = new Worker(scriptUrl(assetText('pdf-worker')));
    lib.GlobalWorkerOptions.workerPort = worker;
    return lib;
  })().catch((e) => {
    pdfjsPromise = null;
    throw e instanceof EngineError ? e : new EngineError(`The PDF engine could not start: ${e instanceof Error ? e.message : String(e)}`);
  });
  return pdfjsPromise;
}

/** Serves PDF.js's optional binary files (image decoders, standard fonts) from the embedded blocks. */
class EmbeddedBinaryDataFactory {
  // Signature required by PDF.js; the URLs are ignored.
  constructor(_opts: unknown) {}
  async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const id = kind === 'wasmUrl' ? `pdf-wasm-${filename}` : kind === 'standardFontDataUrl' ? `pdf-font-${filename}` : null;
    if (!id || !assetElement(id)) throw new Error(`Not available offline: ${filename}`);
    return base64ToBytes(assetBase64(id));
  }
}

/** Options for pdfjs.getDocument(); offline and without script evaluation. */
export function pdfDocumentOptions(): Record<string, unknown> {
  if (pdfDocOverride) return pdfDocOverride;
  return {
    useWorkerFetch: false,
    BinaryDataFactory: EmbeddedBinaryDataFactory,
    standardFontDataUrl: 'file:///rim-embedded/fonts/',
    wasmUrl: 'file:///rim-embedded/wasm/',
    isEvalSupported: false,
    enableXfa: false,
    disableAutoFetch: true,
    stopAtErrors: false,
  };
}

// ---------------------------------------------------------------- Tesseract (OCR)

export interface OcrBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface OcrWord {
  text: string;
  confidence: number; // 0-100, Tesseract's estimate
  bbox: OcrBox;
}
export interface OcrLine {
  text: string;
  confidence: number;
  bbox: OcrBox;
  words: OcrWord[];
}
export interface OcrResult {
  text: string;
  confidence: number;
  lines: OcrLine[];
  words: OcrWord[];
}
export interface OcrOptions {
  /** Tesseract page segmentation mode: 3 auto (default), 6 block, 7 single line, 8 single word. */
  psm?: number;
  whitelist?: string;
}

/** Minimal surface of a tesseract.js worker used here. */
export interface TesseractWorkerLike {
  setParameters(params: Record<string, string>): Promise<unknown>;
  recognize(image: unknown, options?: unknown, output?: unknown): Promise<{ data: unknown }>;
  terminate(): Promise<unknown>;
}

type WorkerFactory = (onProgress: (status: string, progress: number) => void) => Promise<TesseractWorkerLike>;
let workerFactoryOverride: WorkerFactory | null = null;

/** Tests (Node) provide a factory that creates a tesseract.js worker from node_modules. */
export function setOcrWorkerFactoryForTests(f: WorkerFactory) {
  workerFactoryOverride = f;
}

function wasmSimdSupported(): boolean {
  try {
    // Smallest module using a v128 instruction (from wasm-feature-detect).
    return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  } catch {
    return false;
  }
}

const embeddedWorkerFactory: WorkerFactory = async (onProgress) => {
  if (typeof WebAssembly !== 'object') throw new EngineError('This browser cannot run the text recognition engine (WebAssembly is unavailable). Use a current version of Chrome or Edge.');
  if (!wasmSimdSupported()) throw new EngineError('This browser is too old for the text recognition engine (WebAssembly SIMD is required). Update Chrome or Edge.');
  onProgress('Loading the text recognition engine', 0);
  const lib = (await import(/* @vite-ignore */ scriptUrl(assetText('ocr-lib')))) as { createWorker: (...a: unknown[]) => Promise<TesseractWorkerLike>; default?: { createWorker: (...a: unknown[]) => Promise<TesseractWorkerLike> } };
  const createWorker = lib.createWorker ?? lib.default?.createWorker;
  if (!createWorker) throw new EngineError('The text recognition engine could not be loaded.');
  // One self-contained worker script: core + language data + fetch stand-in + tesseract worker.
  const workerUrl = scriptUrl([
    assetText('ocr-core'),
    '\n;self.TesseractCore = TesseractCore;\n',
    'self.__RIM_ENG_B64 = "',
    assetBase64('ocr-eng'),
    '";\n',
    // Serves only the embedded English model. Any other request fails: the worker has no network access.
    'self.fetch = async function (u) { if (String(u).endsWith("eng.traineddata.gz")) { var s = atob(self.__RIM_ENG_B64); var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); self.__RIM_ENG_B64 = null; return new Response(a); } throw new Error("Offline: " + u); };\n',
    assetText('ocr-worker'),
  ]);
  const worker = await createWorker('eng', 1, {
    workerPath: workerUrl,
    workerBlobURL: false,
    corePath: 'embedded-core.js', // ends in "js" so tesseract.js uses the already-loaded core
    langPath: 'embedded',
    gzip: true,
    cacheMethod: 'none',
    logger: (m: { status?: string; progress?: number }) => onProgress(m.status ?? '', m.progress ?? 0),
  });
  URL.revokeObjectURL(workerUrl);
  return worker;
};

export class OcrEngine {
  private constructor(private worker: TesseractWorkerLike) {}
  private params = '';
  private terminated = false;

  static async create(onProgress: (status: string, progress: number) => void = () => undefined): Promise<OcrEngine> {
    const factory = workerFactoryOverride ?? embeddedWorkerFactory;
    try {
      return new OcrEngine(await factory(onProgress));
    } catch (e) {
      if (e instanceof EngineError) throw e;
      throw new EngineError(`The text recognition engine could not start: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async recognize(image: unknown, opts: OcrOptions = {}): Promise<OcrResult> {
    if (this.terminated) throw new EngineError('Text recognition was cancelled.');
    const params = { tessedit_pageseg_mode: String(opts.psm ?? 3), tessedit_char_whitelist: opts.whitelist ?? '', preserve_interword_spaces: '1' };
    const key = JSON.stringify(params);
    if (key !== this.params) {
      await this.worker.setParameters(params);
      this.params = key;
    }
    const { data } = await this.worker.recognize(image, {}, { text: true, blocks: true });
    return normalizeOcr(data);
  }

  /** Stops recognition immediately (used for Cancel). */
  async terminate() {
    if (this.terminated) return;
    this.terminated = true;
    await this.worker.terminate().catch(() => undefined);
  }
}

interface RawWord {
  text?: string;
  confidence?: number;
  bbox?: OcrBox;
}
interface RawLine extends RawWord {
  words?: RawWord[];
}
interface RawBlock {
  paragraphs?: { lines?: RawLine[] }[];
}

function box(b: OcrBox | undefined): OcrBox {
  return b ? { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 } : { x0: 0, y0: 0, x1: 0, y1: 0 };
}

/** Converts tesseract.js output (blocks -> paragraphs -> lines -> words) into flat lines and words. */
export function normalizeOcr(data: unknown): OcrResult {
  const d = (data ?? {}) as { text?: string; confidence?: number; blocks?: RawBlock[] | null };
  const lines: OcrLine[] = [];
  for (const b of d.blocks ?? []) {
    for (const p of b.paragraphs ?? []) {
      for (const l of p.lines ?? []) {
        const words = (l.words ?? [])
          .filter((w) => (w.text ?? '').trim())
          .map((w) => ({ text: (w.text ?? '').trim(), confidence: Math.round(w.confidence ?? 0), bbox: box(w.bbox) }));
        if (!words.length) continue;
        lines.push({ text: words.map((w) => w.text).join(' '), confidence: Math.round(l.confidence ?? average(words.map((w) => w.confidence))), bbox: box(l.bbox), words });
      }
    }
  }
  return { text: d.text ?? '', confidence: Math.round(d.confidence ?? 0), lines, words: lines.flatMap((l) => l.words) };
}

function average(xs: number[]) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}
