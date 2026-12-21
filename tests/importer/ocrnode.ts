/**
 * Test helper: real Tesseract (tesseract.js in Node, same English model as the app) and a Node
 * canvas, plus synthetic "scans" of generated PDFs with handwriting-style answers, noise and rotation.
 * The handwriting font (Patrick Hand, SIL OFL) is a stand-in for real handwriting; real handwriting
 * is harder to read, which is why the app treats every OCR answer as an estimate.
 */
import { createCanvas as napiCanvas, GlobalFonts, type Canvas } from '@napi-rs/canvas';
import { createWorker } from 'tesseract.js';
import { setOcrWorkerFactoryForTests, OcrEngine } from '../../src/lib/importer/engines';
import { setCanvasFactoryForTests, type CanvasLike, type DocumentSource } from '../../src/lib/importer/document';
import { openDocument } from '../../src/lib/importer/document';
import './pdfnode';

const here = (p: string) => decodeURIComponent(new URL(p, import.meta.url).pathname);
GlobalFonts.registerFromPath(here('../fixtures/fonts/PatrickHand-Regular.ttf'), 'Hand');

setCanvasFactoryForTests((w, h) => napiCanvas(w, h) as unknown as CanvasLike);
setOcrWorkerFactoryForTests(async () => {
  const w = await createWorker('eng', 1, { langPath: here('../../node_modules/@tesseract.js-data/eng/4.0.0_best_int'), gzip: true, cacheMethod: 'none' });
  return {
    setParameters: (p) => w.setParameters(p as never),
    recognize: (image, o, out) => w.recognize((image as Canvas).toBuffer('image/png'), o as never, out as never) as never,
    terminate: () => w.terminate(),
  };
});

let shared: Promise<OcrEngine> | null = null;
export const getOcr = () => (shared ??= OcrEngine.create());
export async function closeOcr() {
  if (shared) await (await shared).terminate();
  shared = null;
}

export interface Writing {
  page?: number;
  text: string;
  /** Position in PDF points from the top-left of a 612 x 792 page (where the answer is written). */
  x: number;
  y: number;
  size?: number;
  /** Draw a circle around this point instead of writing (marking a choice). */
  circle?: boolean;
}

export interface ScanOptions {
  rotate?: 0 | 90 | 180 | 270;
  /** Small skew in degrees (scanner misalignment). */
  skew?: number;
  noise?: number; // 0-1 share of speckled pixels
  fade?: number; // 0-1 lighten everything (poor contrast)
  width?: number;
}

/** Renders a PDF, writes "handwritten" answers on it and degrades it like a scan. Returns a scan-like DocumentSource. */
export async function scanOf(pdfBytes: Uint8Array, writing: Writing[] = [], opts: ScanOptions = {}): Promise<DocumentSource> {
  const doc = await openDocument(pdfBytes, 'scan.pdf');
  const width = opts.width ?? 1700;
  const pages: Canvas[] = [];
  for (let i = 0; i < doc.numPages; i++) {
    const c = (await doc.render(i, width)) as unknown as Canvas;
    const k = c.width / 612;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1a237e';
    ctx.strokeStyle = '#1a237e';
    for (const wr of writing.filter((w) => (w.page ?? 0) === i)) {
      if (wr.circle) {
        ctx.lineWidth = 2.2 * k;
        ctx.beginPath();
        ctx.ellipse(wr.x * k, wr.y * k, 9 * k, 8 * k, 0.2, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.font = `${(wr.size ?? 16) * k}px Hand`;
        ctx.fillText(wr.text, wr.x * k, wr.y * k);
      }
    }
    let out = c;
    if (opts.skew || opts.rotate) {
      const deg = (opts.rotate ?? 0) + (opts.skew ?? 0);
      const swap = opts.rotate === 90 || opts.rotate === 270;
      const r = napiCanvas(swap ? c.height : c.width, swap ? c.width : c.height);
      const rc = r.getContext('2d');
      rc.fillStyle = '#fff';
      rc.fillRect(0, 0, r.width, r.height);
      rc.translate(r.width / 2, r.height / 2);
      rc.rotate((deg * Math.PI) / 180);
      rc.drawImage(c, -c.width / 2, -c.height / 2);
      out = r;
    }
    if (opts.noise || opts.fade) {
      const octx = out.getContext('2d');
      const img = octx.getImageData(0, 0, out.width, out.height);
      let seed = 12345;
      const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
      for (let j = 0; j < img.data.length; j += 4) {
        for (let ch = 0; ch < 3; ch++) {
          let v = img.data[j + ch];
          if (opts.fade) v = v + (255 - v) * opts.fade;
          img.data[j + ch] = v;
        }
        if (opts.noise && rand() < opts.noise) {
          const v = rand() < 0.5 ? 60 : 255;
          img.data[j] = img.data[j + 1] = img.data[j + 2] = v;
        }
      }
      octx.putImageData(img, 0, 0);
    }
    pages.push(out);
  }
  doc.destroy();
  return {
    kind: 'image',
    fileName: 'scan.png',
    numPages: pages.length,
    aspect: async (i) => pages[i].height / pages[i].width,
    textRuns: async () => [],
    formFields: async () => [],
    render: async (i, w) => {
      const src = pages[i];
      const c = napiCanvas(Math.round(w), Math.round((src.height * w) / src.width));
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      return c as unknown as CanvasLike;
    },
    destroy: () => undefined,
  };
}
