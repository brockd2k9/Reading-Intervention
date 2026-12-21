/**
 * Scan clean-up before OCR: contrast stretch (faded copies), removal of isolated specks (noisy
 * scans) and skew estimation (pages fed into the scanner at a slight angle). Pure functions on
 * RGBA buffers so they can be tested without a browser.
 */
import type { Pixels } from './document';

/** Stretches contrast so the darkest ink is near black and the paper is white. Returns the gray buffer. */
export function normalizeContrast(p: Pixels): Uint8Array {
  const n = p.width * p.height;
  const gray = new Uint8Array(n);
  const hist = new Uint32Array(256);
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const v = (p.data[j] * 299 + p.data[j + 1] * 587 + p.data[j + 2] * 114) / 1000;
    gray[i] = v;
    hist[gray[i]]++;
  }
  // Ink level: 1st percentile; paper level: median of the brighter half.
  let acc = 0;
  let lo = 0;
  for (; lo < 255 && acc + hist[lo] < n * 0.01; lo++) acc += hist[lo];
  acc = 0;
  let hi = 255;
  for (; hi > 0 && acc + hist[hi] < n * 0.25; hi--) acc += hist[hi];
  if (hi - lo < 40) return gray; // blank or already extreme; leave alone
  const scale = 255 / (hi - lo);
  for (let i = 0; i < n; i++) gray[i] = Math.max(0, Math.min(255, (gray[i] - lo) * scale));
  return gray;
}

/** Removes isolated dark pixels (1-2 dark neighbours) and isolated light holes. In place. */
export function despeckle(gray: Uint8Array, width: number, height: number, threshold = 140) {
  const dark = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) dark[i] = gray[i] < threshold ? 1 : 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const nb = dark[i - width - 1] + dark[i - width] + dark[i - width + 1] + dark[i - 1] + dark[i + 1] + dark[i + width - 1] + dark[i + width] + dark[i + width + 1];
      if (dark[i] && nb <= 1) gray[i] = 255;
      else if (!dark[i] && nb >= 7) gray[i] = Math.min(gray[i], 90);
    }
  }
}

/**
 * Estimates the skew angle in degrees (positive = text lines go down to the right) using
 * projection profiles of dark pixels on a reduced copy. Returns 0 when there is too little text.
 */
export function estimateSkew(gray: Uint8Array, width: number, height: number, maxDeg = 5): number {
  const step = Math.max(1, Math.round(width / 600));
  const pts: number[] = [];
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) if (gray[y * width + x] < 128) pts.push(x / step, y / step);
  }
  if (pts.length < 400) return 0;
  const rows = Math.ceil(height / step) + Math.ceil(width / step) + 4;
  const offset = Math.ceil(width / step) + 2;
  const hist = new Float64Array(rows);
  const scoreAt = (deg: number) => {
    hist.fill(0);
    const t = Math.tan((deg * Math.PI) / 180);
    for (let k = 0; k < pts.length; k += 2) {
      const r = Math.round(pts[k + 1] - pts[k] * t) + offset;
      if (r >= 0 && r < rows) hist[r]++;
    }
    let s = 0;
    for (let r = 0; r < rows; r++) s += hist[r] * hist[r];
    return s;
  };
  let best = 0;
  let bestScore = scoreAt(0);
  for (let d = -maxDeg; d <= maxDeg + 1e-9; d += 0.25) {
    const s = scoreAt(d);
    if (s > bestScore) {
      bestScore = s;
      best = d;
    }
  }
  for (let d = best - 0.2; d <= best + 0.2 + 1e-9; d += 0.05) {
    const s = scoreAt(d);
    if (s > bestScore) {
      bestScore = s;
      best = d;
    }
  }
  return Math.abs(best) < 0.15 ? 0 : Math.round(best * 100) / 100;
}

/** Writes a gray buffer back into an RGBA buffer. */
export function grayToRgba(gray: Uint8Array, out: Uint8ClampedArray | Uint8Array) {
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
    out[j] = out[j + 1] = out[j + 2] = gray[i];
    out[j + 3] = 255;
  }
}
