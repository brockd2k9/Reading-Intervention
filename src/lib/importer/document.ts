/**
 * Document sources for the Assessment Importer: PDF files (text-based or scanned) and image scans.
 *
 * All coordinates are normalized to the page: x and y from 0 (left/top) to 1 (right/bottom).
 * That keeps layouts comparable between a blank template and a completed copy that was scanned at
 * a different resolution.
 */
import { loadPdfjs, pdfDocumentOptions } from './engines';
import type { NormBox } from './types';

/** A run of text from the PDF text layer. */
export interface TextRun extends NormBox {
  text: string;
  /** Font height relative to page height. */
  size: number;
  bold: boolean;
}

/** A filled-in PDF form field (AcroForm). */
export interface FormFieldValue extends NormBox {
  name: string;
  kind: 'text' | 'checkbox' | 'radio' | 'choice' | 'other';
  value: string;
  checked?: boolean;
  /** Export value of a checkbox or radio option (e.g. "B"). */
  option?: string;
}

/** Anything a canvas can be created from in the current environment (DOM canvas or a Node canvas in tests). */
export interface CanvasLike {
  width: number;
  height: number;
  getContext(type: '2d'): CanvasRenderingContext2D | null;
}
type CanvasFactory = (w: number, h: number) => CanvasLike;
let canvasFactory: CanvasFactory = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
export function setCanvasFactoryForTests(f: CanvasFactory) {
  canvasFactory = f;
}
export function createCanvas(w: number, h: number): CanvasLike {
  return canvasFactory(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

export interface DocumentSource {
  kind: 'pdf' | 'image';
  fileName: string;
  numPages: number;
  /** Page aspect (height / width) for page index i (0-based). */
  aspect(i: number): Promise<number>;
  textRuns(i: number): Promise<TextRun[]>;
  formFields(i: number): Promise<FormFieldValue[]>;
  /** Renders a page so that its width is `widthPx` pixels. */
  render(i: number, widthPx: number): Promise<CanvasLike>;
  destroy(): void;
}

export class DocumentOpenError extends Error {}

/** Recognizes the file type from its first bytes (not the file name). */
export function sniffType(bytes: Uint8Array): 'pdf' | 'png' | 'jpeg' | 'unknown' {
  const head = String.fromCharCode(...bytes.slice(0, 1024));
  if (head.includes('%PDF-')) return 'pdf';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpeg';
  return 'unknown';
}

export async function openDocument(bytes: Uint8Array, fileName: string): Promise<DocumentSource> {
  const type = sniffType(bytes);
  if (type === 'pdf') return PdfSource.open(bytes, fileName);
  if (type === 'png' || type === 'jpeg') return ImageSource.open(bytes, fileName, type);
  throw new DocumentOpenError('This file is not a PDF or a PNG/JPEG image. Choose a PDF of the assessment.');
}

// ---------------------------------------------------------------- PDF

interface PdfPage {
  rotate: number;
  getViewport(o: { scale: number; rotation?: number }): { width: number; height: number; transform: number[] };
  getTextContent(): Promise<{ items: unknown[]; styles: Record<string, { fontFamily?: string }> }>;
  getAnnotations(): Promise<unknown[]>;
  render(o: Record<string, unknown>): { promise: Promise<void>; cancel(): void };
  cleanup(): void;
}
interface PdfDoc {
  numPages: number;
  getPage(n: number): Promise<PdfPage>;
}

class PdfSource implements DocumentSource {
  kind = 'pdf' as const;
  private constructor(
    private doc: PdfDoc,
    private task: { destroy(): Promise<void> },
    private transformFn: (a: number[], b: number[]) => number[],
    public fileName: string,
  ) {}
  get numPages() {
    return this.doc.numPages;
  }

  static async open(bytes: Uint8Array, fileName: string) {
    const pdfjs = await loadPdfjs();
    // PDF.js takes ownership of (and detaches) the buffer it is given, so pass a copy.
    const task = pdfjs.getDocument({ ...pdfDocumentOptions(), data: bytes.slice() } as never);
    try {
      const doc = (await task.promise) as unknown as PdfDoc;
      return new PdfSource(doc, task as unknown as { destroy(): Promise<void> }, (a, b) => pdfjs.Util.transform(a, b) as number[], fileName);
    } catch (e) {
      void task.destroy().catch(() => undefined);
      const name = (e as { name?: string })?.name;
      if (name === 'PasswordException') throw new DocumentOpenError('This PDF is password-protected. Remove the password (for example by printing it to a new PDF) and try again.');
      if (name === 'InvalidPDFException') throw new DocumentOpenError('This PDF appears to be damaged or incomplete.');
      throw new DocumentOpenError(`The PDF could not be opened: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  private page(i: number) {
    return this.doc.getPage(i + 1);
  }

  async aspect(i: number) {
    const vp = (await this.page(i)).getViewport({ scale: 1 });
    return vp.height / vp.width;
  }

  async textRuns(i: number): Promise<TextRun[]> {
    const page = await this.page(i);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const runs: TextRun[] = [];
    for (const raw of content.items) {
      const it = raw as { str?: string; transform?: number[]; width?: number; height?: number; fontName?: string };
      if (typeof it.str !== 'string' || !it.transform || !it.str.trim()) continue;
      const tx = this.transformFn(vp.transform, it.transform);
      const fontH = Math.hypot(tx[2], tx[3]) || it.height || 0;
      const angle = Math.atan2(tx[1], tx[0]);
      // Width in viewport units: rotate the run's advance width with the text direction.
      const advance = (it.width ?? 0) * (Math.hypot(tx[0], tx[1]) / (Math.hypot(it.transform[0], it.transform[1]) || 1));
      const left = tx[4];
      const baseline = tx[5];
      const isHorizontal = Math.abs(Math.sin(angle)) < 0.2;
      const x = isHorizontal ? left : left - fontH;
      const y = isHorizontal ? baseline - fontH * 0.85 : baseline - advance;
      const w = isHorizontal ? advance : fontH;
      const h = isHorizontal ? fontH : advance;
      const family = (it.fontName && content.styles[it.fontName]?.fontFamily) || '';
      runs.push({
        text: it.str,
        x: x / vp.width,
        y: y / vp.height,
        w: Math.max(w, 0) / vp.width,
        h: Math.max(h, 0) / vp.height,
        size: fontH / vp.height,
        bold: /bold|black|heavy|semibold/i.test(`${it.fontName ?? ''} ${family}`),
      });
    }
    return runs;
  }

  async formFields(i: number): Promise<FormFieldValue[]> {
    const page = await this.page(i);
    const vp = page.getViewport({ scale: 1 });
    const out: FormFieldValue[] = [];
    let annots: unknown[] = [];
    try {
      annots = await page.getAnnotations();
    } catch {
      return out;
    }
    for (const raw of annots) {
      const a = raw as { subtype?: string; fieldType?: string; fieldName?: string; fieldValue?: unknown; buttonValue?: string; checkBox?: boolean; radioButton?: boolean; rect?: number[]; exportValue?: string };
      if (a.subtype !== 'Widget' || !a.rect) continue;
      const [x1, y1, x2, y2] = a.rect;
      // PDF space (origin bottom-left) -> viewport space.
      const p1 = this.transformFn(vp.transform, [1, 0, 0, 1, x1, y1]);
      const p2 = this.transformFn(vp.transform, [1, 0, 0, 1, x2, y2]);
      const nx = Math.min(p1[4], p2[4]) / vp.width;
      const ny = Math.min(p1[5], p2[5]) / vp.height;
      const nw = Math.abs(p2[4] - p1[4]) / vp.width;
      const nh = Math.abs(p2[5] - p1[5]) / vp.height;
      const valueStr = Array.isArray(a.fieldValue) ? a.fieldValue.join(', ') : a.fieldValue == null ? '' : String(a.fieldValue);
      let kind: FormFieldValue['kind'] = 'other';
      let checked: boolean | undefined;
      let option: string | undefined;
      if (a.fieldType === 'Tx') kind = 'text';
      else if (a.fieldType === 'Ch') kind = 'choice';
      else if (a.fieldType === 'Btn' && (a.checkBox || a.radioButton)) {
        kind = a.radioButton ? 'radio' : 'checkbox';
        option = a.buttonValue ?? a.exportValue;
        checked = !!valueStr && valueStr !== 'Off' && (option === undefined || valueStr === option);
      }
      out.push({ name: a.fieldName ?? '', kind, value: valueStr === 'Off' ? '' : valueStr, checked, option, x: nx, y: ny, w: nw, h: nh });
    }
    return out;
  }

  async render(i: number, widthPx: number): Promise<CanvasLike> {
    const page = await this.page(i);
    const base = page.getViewport({ scale: 1 });
    const scale = widthPx / base.width;
    const vp = page.getViewport({ scale });
    const canvas = createCanvas(vp.width, vp.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport: vp, background: '#ffffff' }).promise;
    page.cleanup();
    return canvas;
  }

  destroy() {
    void this.task.destroy().catch(() => undefined);
  }
}

// ---------------------------------------------------------------- Images (PNG / JPEG scans or photos)

class ImageSource implements DocumentSource {
  kind = 'image' as const;
  numPages = 1;
  private constructor(
    private image: ImageBitmap,
    public fileName: string,
  ) {}

  static async open(bytes: Uint8Array, fileName: string, type: 'png' | 'jpeg') {
    try {
      const bmp = await createImageBitmap(new Blob([bytes.slice()], { type: type === 'png' ? 'image/png' : 'image/jpeg' }));
      return new ImageSource(bmp, fileName);
    } catch {
      throw new DocumentOpenError('This image could not be read.');
    }
  }
  async aspect() {
    return this.image.height / this.image.width;
  }
  async textRuns() {
    return [];
  }
  async formFields() {
    return [];
  }
  async render(_i: number, widthPx: number) {
    const w = Math.min(widthPx, Math.max(widthPx, this.image.width));
    const h = (w * this.image.height) / this.image.width;
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(this.image, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
  destroy() {
    this.image.close();
  }
}

// ---------------------------------------------------------------- pixel helpers (pure; work on any RGBA buffer)

export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export function canvasPixels(c: CanvasLike): Pixels {
  const ctx = c.getContext('2d')!;
  const d = ctx.getImageData(0, 0, c.width, c.height);
  return { width: d.width, height: d.height, data: d.data };
}

/** Rotates a canvas by a multiple of 90 degrees. */
export function rotateCanvas(src: CanvasLike, degrees: number): CanvasLike {
  const d = ((degrees % 360) + 360) % 360;
  if (d === 0) return src;
  const swap = d === 90 || d === 270;
  const out = createCanvas(swap ? src.height : src.width, swap ? src.width : src.height);
  const ctx = out.getContext('2d')!;
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((d * Math.PI) / 180);
  ctx.drawImage(src as unknown as CanvasImageSource, -src.width / 2, -src.height / 2);
  return out;
}

/** Rotates a canvas by any angle (degrees, clockwise), keeping the same size and filling corners with white. */
export function rotateCanvasBy(src: CanvasLike, degrees: number): CanvasLike {
  const out = createCanvas(src.width, src.height);
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(src as unknown as CanvasImageSource, -src.width / 2, -src.height / 2);
  return out;
}

/** Copies a normalized region of a canvas into a new canvas, optionally scaled to a target height. */
export function cropCanvas(src: CanvasLike, region: NormBox, pad = 0): CanvasLike {
  const x = Math.max(0, Math.floor((region.x - pad) * src.width));
  const y = Math.max(0, Math.floor((region.y - pad) * src.height));
  const x2 = Math.min(src.width, Math.ceil((region.x + region.w + pad) * src.width));
  const y2 = Math.min(src.height, Math.ceil((region.y + region.h + pad) * src.height));
  const out = createCanvas(Math.max(1, x2 - x), Math.max(1, y2 - y));
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(src as unknown as CanvasImageSource, x, y, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}
