// Embeds the PDF and OCR engines into index.html as inert <script> blocks, so the
// single-file application can process documents completely offline.
//
// Why inert blocks instead of bundling:
// - Workers cannot be loaded from file:// URLs, and blob: workers created by a file:// page
//   cannot importScripts() other blob URLs. Each worker therefore has to be one self-contained
//   script, assembled at runtime from these blocks (see src/lib/importer/engines.ts).
// - The engines (about 11 MB) are only read when the Assessment Importer is used, so they do not
//   slow down normal start-up: the browser treats these blocks as plain text.
//
// Block types:
//   type="text/plain"                  JavaScript source, embedded verbatim (checked to be safe)
//   type="application/octet-stream"    binary data, base64
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nm = (p) => path.join(root, 'node_modules', p);

/** Asset id -> how to produce it. Ids are read by src/lib/importer/engines.ts. */
export function embeddedAssets() {
  const text = (p, transform = (s) => s) => ({ kind: 'text', value: transform(fs.readFileSync(nm(p), 'utf8')) });
  const bin = (p) => ({ kind: 'base64', value: fs.readFileSync(nm(p)).toString('base64') });

  const assets = {
    // PDF.js display library (ES module, imported from a blob URL when needed).
    'pdf-lib': text('pdfjs-dist/legacy/build/pdf.min.mjs'),
    // PDF.js worker, converted to a classic worker script: module workers cannot be created from
    // blob URLs of a file:// page in Chromium.
    'pdf-worker': text('pdfjs-dist/legacy/build/pdf.worker.min.mjs', (s) => {
      const out = s.replaceAll('import.meta.url', '"file:///rim-embedded/"').replace(/export\s*\{\s*WorkerMessageHandler\s*\};?\s*$/, '');
      if (/\bexport\s*\{/.test(out.slice(-300)) || out.includes('import.meta')) throw new Error('pdf.worker: unexpected module syntax; update scripts/embedded-assets.mjs');
      return out;
    }),
    // Image decoders used by PDF.js for scanned documents (JBIG2, JPEG 2000) and ICC colour.
    'pdf-wasm-jbig2.wasm': bin('pdfjs-dist/wasm/jbig2.wasm'),
    'pdf-wasm-openjpeg.wasm': bin('pdfjs-dist/wasm/openjpeg.wasm'),
    'pdf-wasm-qcms_bg.wasm': bin('pdfjs-dist/wasm/qcms_bg.wasm'),
    // Tesseract.js (OCR) main library, worker script and WebAssembly core (LSTM engine, SIMD).
    'ocr-lib': text('tesseract.js/dist/tesseract.esm.min.js'),
    'ocr-worker': text('tesseract.js/dist/worker.min.js'),
    'ocr-core': text('tesseract.js-core/tesseract-core-simd-lstm.wasm.js'),
    // English language model (tessdata "best" integer model, gzip).
    'ocr-eng': bin('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'),
  };
  // Standard PDF fonts, for documents that use Helvetica/Times/Courier without embedding them.
  for (const f of fs.readdirSync(nm('pdfjs-dist/standard_fonts'))) {
    if (/\.(pfb|ttf)$/.test(f)) assets[`pdf-font-${f}`] = bin(`pdfjs-dist/standard_fonts/${f}`);
  }
  for (const [id, a] of Object.entries(assets)) {
    if (a.kind === 'text' && (/<\/script/i.test(a.value) || a.value.includes('<!--'))) {
      // Cannot be embedded verbatim inside a <script> element; fall back to base64.
      assets[id] = { kind: 'base64', value: Buffer.from(a.value, 'utf8').toString('base64'), textAsBase64: true };
    }
  }
  return assets;
}

/** Vite plugin: append the asset blocks to the end of <body>. */
export function embedAssetsPlugin() {
  let cache = null;
  return {
    name: 'rim-embed-assets',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        cache ??= embeddedAssets();
        const blocks = Object.entries(cache)
          .map(([id, a]) => {
            const type = a.kind === 'text' ? 'text/plain' : a.textAsBase64 ? 'application/x-base64-text' : 'application/octet-stream';
            return `<script type="${type}" id="rim-asset-${id}">${a.value}</script>`;
          })
          .join('\n');
        // A replacer function, not a string: the engine code contains "$'" and "$`" sequences that
        // String.replace would otherwise interpret as substitution patterns.
        const at = html.lastIndexOf('</body>');
        if (at < 0) throw new Error('index.html has no </body>');
        return `${html.slice(0, at)}<!-- Embedded offline engines (PDF.js, Tesseract.js); see PRIVACY-AND-LICENSE.txt -->\n${blocks}\n${html.slice(at)}`;
      },
    },
  };
}
