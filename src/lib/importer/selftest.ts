/**
 * Engine self-test: proves on the customer's own browser that the embedded PDF and OCR engines
 * work offline. Used by the "Test document engines" button and by automated tests.
 */
import { OcrEngine } from './engines';
import { createCanvas, openDocument } from './document';

/** Builds a minimal one-page PDF (US Letter) with the given lines of Helvetica text. */
export interface PdfLine {
  text: string;
  x: number;
  y: number;
  size: number;
  bold?: boolean;
}

/** Minimal PDF writer (Helvetica, US Letter). Accepts one page of lines or an array of pages. */
export function makeTextPdf(input: PdfLine[] | PdfLine[][]): Uint8Array {
  const pages: PdfLine[][] = Array.isArray(input[0]) ? (input as PdfLine[][]) : [input as PdfLine[]];
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const n = pages.length;
  // 1 catalog, 2 pages, 3 font regular, 4 font bold, then (page, content) pairs.
  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] /Count ${n} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  pages.forEach((lines, i) => {
    const stream = lines.map((l) => `BT /${l.bold ? 'F2' : 'F1'} ${l.size} Tf ${l.x} ${792 - l.y} Td (${esc(l.text)}) Tj ET`).join('\n');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

export interface SelfTestResult {
  ok: boolean;
  steps: { name: string; ok: boolean; detail: string; ms: number }[];
}

export async function runEngineSelfTest(onStep?: (s: string) => void): Promise<SelfTestResult> {
  const steps: SelfTestResult['steps'] = [];
  const step = async (name: string, fn: () => Promise<string>) => {
    onStep?.(name);
    const t = performance.now();
    try {
      const detail = await fn();
      steps.push({ name, ok: true, detail, ms: Math.round(performance.now() - t) });
      return true;
    } catch (e) {
      steps.push({ name, ok: false, detail: e instanceof Error ? e.message : String(e), ms: Math.round(performance.now() - t) });
      return false;
    }
  };

  const pdf = makeTextPdf([
    { text: 'Engine Check', x: 72, y: 90, size: 24 },
    { text: 'Spelling Test Form B', x: 72, y: 140, size: 14 },
  ]);
  let pageCanvas: ReturnType<typeof createCanvas> | null = null;
  const pdfOk = await step('Read a PDF', async () => {
    const doc = await openDocument(pdf, 'engine-check.pdf');
    const text = (await doc.textRuns(0)).map((r) => r.text).join(' ');
    if (!text.includes('Engine Check') || !text.includes('Form B')) throw new Error(`Unexpected text: "${text}"`);
    pageCanvas = await doc.render(0, 1000);
    doc.destroy();
    return `Text extracted and page rendered (${pageCanvas.width}×${pageCanvas.height}).`;
  });
  await step('Recognize printed text (OCR)', async () => {
    let canvas = pageCanvas;
    if (!pdfOk || !canvas) {
      canvas = createCanvas(900, 200);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 900, 200);
      ctx.fillStyle = '#000';
      ctx.font = '48px sans-serif';
      ctx.fillText('Engine Check', 40, 110);
    }
    const ocr = await OcrEngine.create();
    try {
      const r = await ocr.recognize(canvas);
      if (!/engine\s*check/i.test(r.text)) throw new Error(`Unexpected text: "${r.text.trim()}"`);
      return `Read "Engine Check" with ${r.confidence}% confidence.`;
    } finally {
      await ocr.terminate();
    }
  });
  return { ok: steps.every((s) => s.ok), steps };
}
