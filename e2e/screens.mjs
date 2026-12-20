// Screenshot tour of the packaged build (file://). Usage: node e2e/screens.mjs <outDir> [route ...]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const out = process.argv[2] || 'e2e/artifacts/screens';
const routes = process.argv.slice(3);
const file = process.env.RIM_FILE || path.resolve('build/index.html');
const dark = process.env.RIM_DARK === '1';
fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync('/tmp/claude-0/s/603055793250/scratchpad/prof-');
const ctx = await chromium.launchPersistentContext(profile, { headless: true, viewport: { width: Number(process.env.W || 1440), height: Number(process.env.H || 900) } });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('file://' + file);
await page.getByRole('button', { name: 'Continue' }).click();
await page.getByRole('button', { name: 'Continue' }).click();
await page.getByRole('button', { name: 'Continue' }).click();
await page.getByRole('button', { name: /Explore with sample data/ }).click();
await page.waitForTimeout(800);
if (dark) {
  await page.goto('file://' + file + '#/settings');
  await page.getByRole('radio', { name: /Dark/ }).click();
}
const list = routes.length ? routes : ['dashboard'];
for (const r of list) {
  await page.goto('file://' + file + '#/' + r);
  await page.waitForTimeout(900);
  const name = r.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'root';
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: process.env.FULL === '1' });
  if (process.env.PDF === '1') { await page.emulateMedia({ media: 'print' }); await page.pdf({ path: `${out}/${name}.pdf`, preferCSSPageSize: true }); await page.emulateMedia({ media: 'screen' }); }
}
console.log('errors:', JSON.stringify(errors));
await ctx.close();
