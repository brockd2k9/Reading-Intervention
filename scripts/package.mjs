// Builds the customer download from build/index.html (run `npm run build` first; `npm run package` does everything).
//
// Output:
//   dist/v<version>/Reading-Intervention-Manager/
//     ReadingInterventionManager.html  START-HERE.pdf  USER-GUIDE.pdf  README.txt
//     PRIVACY-AND-LICENSE.txt  SAMPLE-DATA.json  CHANGELOG.txt
//   dist/v<version>/Reading-Intervention-Manager-v<version>.zip
//
// Needs Chromium via Playwright (for PDFs and user-guide screenshots) and the `zip` command.
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const VERSION = pkg.version;
const NAME = 'Reading-Intervention-Manager';
// Each release is written to its own folder, dist/v<version>/, so earlier releases are never
// overwritten. (Version 1.0.0 was released from dist/Reading-Intervention-Manager/ and
// dist/Reading-Intervention-Manager-v1.0.0.zip; those files are left untouched.)
const DIST = path.join(root, 'dist', `v${VERSION}`);
const OUT = path.join(DIST, NAME);
const ZIP = path.join(DIST, `${NAME}-v${VERSION}.zip`);
// Released versions are never rebuilt or overwritten.
const RELEASED = ['1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.3.1'];
if (RELEASED.includes(VERSION) || fs.existsSync(ZIP)) {
  console.error(`[package] Refusing to rebuild version ${VERSION}: it has already been released. Bump the version first.`);
  process.exit(1);
}
const BUILD_HTML = path.join(root, 'build', 'index.html');
const DOCS = path.join(root, 'docs');
const MAX_ZIP_BYTES = 20 * 1024 * 1024;
const today = new Date().toISOString().slice(0, 10);

const log = (...a) => console.log('[package]', ...a);
function fail(msg) {
  console.error('[package] FAILED:', msg);
  process.exit(1);
}

// ---------------------------------------------------------------- 1. Check the build
{
  const m = fs.readFileSync(path.join(root, 'src/lib/backup.ts'), 'utf8').match(/APP_VERSION = '([^']+)'/);
  if (!m || m[1] !== VERSION) fail(`APP_VERSION in src/lib/backup.ts (${m?.[1]}) does not match package.json version (${VERSION})`);
}
if (!fs.existsSync(BUILD_HTML)) fail('build/index.html not found. Run `npm run build` first.');
const html = fs.readFileSync(BUILD_HTML, 'utf8');
{
  // Embedded engine blocks are inert text (never parsed as markup); scan the page without them.
  const markup = html.replace(/<script type="(?:text\/plain|application\/octet-stream|application\/x-base64-text)" id="rim-asset-[^"]+">[\s\S]*?<\/script>/g, '');
  // The app must be fully self-contained: no external scripts, styles, fonts or images.
  const external = [...markup.matchAll(/<(script|link|img|iframe|source)\b[^>]*\b(?:src|href)\s*=\s*["']?(https?:)?\/\//gi)];
  if (external.length) fail(`build references external resources: ${external.map((m) => m[0].slice(0, 80)).join(', ')}`);
  const cssUrls = [...markup.matchAll(/url\(\s*["']?(https?:)?\/\//gi)];
  if (cssUrls.length) fail('build contains CSS url() pointing to a remote host');
  if (!/connect-src 'none'/.test(html)) fail('Content-Security-Policy with connect-src none is missing');
  log(`build/index.html OK (${(html.length / 1024).toFixed(0)} KB, self-contained)`);
}

// ---------------------------------------------------------------- 2. Fresh output folder
fs.rmSync(OUT, { recursive: true, force: true });
fs.rmSync(ZIP, { force: true });
fs.mkdirSync(OUT, { recursive: true });
const APP = path.join(OUT, 'ReadingInterventionManager.html');
fs.copyFileSync(BUILD_HTML, APP);

// ---------------------------------------------------------------- 3. SAMPLE-DATA.json (from the app's own sample builder)
{
  const { createServer } = await import('vite');
  const server = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const sample = await server.ssrLoadModule('/src/lib/sample.ts');
    const backup = await server.ssrLoadModule('/src/lib/backup.ts');
    const text = JSON.stringify(sample.buildSampleBackup(today), null, 2);
    const v = backup.validateBackupText(text);
    if (!v.ok) fail(`SAMPLE-DATA.json does not validate: ${(v.errors ?? []).join('; ')}`);
    fs.writeFileSync(path.join(OUT, 'SAMPLE-DATA.json'), text + '\n');
    const students = JSON.parse(text).data.students.length;
    log(`SAMPLE-DATA.json OK (${students} fictional students, validates as a backup)`);
  } finally {
    await server.close();
  }
}

// ---------------------------------------------------------------- 4. Text documents
const fill = (s) => s.replaceAll('{{VERSION}}', VERSION).replaceAll('{{DATE}}', today);
fs.writeFileSync(path.join(OUT, 'README.txt'), crlf(fill(fs.readFileSync(path.join(DOCS, 'README.txt'), 'utf8'))));
fs.writeFileSync(path.join(OUT, 'CHANGELOG.txt'), crlf(fill(fs.readFileSync(path.join(DOCS, 'CHANGELOG.txt'), 'utf8'))));
fs.writeFileSync(path.join(OUT, 'PRIVACY-AND-LICENSE.txt'), crlf(fill(fs.readFileSync(path.join(DOCS, 'PRIVACY-AND-LICENSE.txt'), 'utf8')).replace('{{THIRD_PARTY}}', thirdPartyNotices())));
log('README.txt, CHANGELOG.txt, PRIVACY-AND-LICENSE.txt written');

// Windows Notepad copes with LF today, but CRLF is the safest choice for customers.
function crlf(s) {
  return s.replace(/\r?\n/g, '\r\n');
}

/** License texts of every production dependency (the packages that can end up in the bundle). */
function thirdPartyNotices() {
  const out = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { cwd: root, encoding: 'utf8' });
  const seen = new Map();
  for (const dir of out.split(/\r?\n/).filter(Boolean)) {
    if (path.resolve(dir) === root) continue;
    const pj = path.join(dir, 'package.json');
    if (!fs.existsSync(pj)) continue;
    const p = JSON.parse(fs.readFileSync(pj, 'utf8'));
    if (p.name.startsWith('@types/')) continue;
    const key = `${p.name}@${p.version}`;
    if (seen.has(key)) continue;
    const licFile = fs.readdirSync(dir).find((f) => /^(licen[sc]e|copying)(\.(md|txt))?$/i.test(f));
    const license = typeof p.license === 'string' ? p.license : p.license?.type ?? 'See package';
    const text = licFile ? fs.readFileSync(path.join(dir, licFile), 'utf8').trim() : `License: ${license} (no license file included in the package).`;
    seen.set(key, { name: p.name, version: p.version, license, url: typeof p.repository === 'string' ? p.repository : p.repository?.url, text });
  }
  const list = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  const summary = list.map((x) => `  ${x.name} ${x.version} (${x.license})`).join('\n');
  const full = list.map((x) => `${'-'.repeat(70)}\n${x.name} ${x.version}\nLicense: ${x.license}${x.url ? `\nSource: ${x.url.replace(/^git\+/, '')}` : ''}\n\n${x.text}\n`).join('\n');
  log(`third-party notices: ${list.length} packages`);
  // Parts of packages embedded in the application that carry their own license files.
  const extraFiles = [
    ['pdfjs-dist/wasm/LICENSE_OPENJPEG', 'OpenJPEG image decoder (embedded in PDF.js)'],
    ['pdfjs-dist/wasm/LICENSE_PDFJS_OPENJPEG', 'PDF.js OpenJPEG build'],
    ['pdfjs-dist/wasm/LICENSE_JBIG2', 'JBIG2 image decoder (embedded in PDF.js)'],
    ['pdfjs-dist/wasm/LICENSE_PDFJS_JBIG2', 'PDF.js JBIG2 build'],
    ['pdfjs-dist/wasm/LICENSE_QCMS', 'qcms color management (embedded in PDF.js)'],
    ['pdfjs-dist/wasm/LICENSE_PDFJS_QCMS', 'PDF.js qcms build'],
    ...fs
      .readdirSync(path.join(root, 'node_modules/pdfjs-dist/standard_fonts'))
      .filter((f) => /^LICENSE/i.test(f))
      .map((f) => [`pdfjs-dist/standard_fonts/${f}`, `PDF.js standard fonts (${f.replace(/^LICENSE_?/i, '').replace(/\..*$/, '') || 'fonts'})`]),
  ];
  const lept = `${'-'.repeat(70)}\nLeptonica image library (compiled into tesseract.js-core)\n\n${fs.readFileSync(path.join(DOCS, 'third-party/LEPTONICA-LICENSE.txt'), 'utf8').trim()}\n`;
  const extras = lept + '\n' + extraFiles
    .filter(([f]) => fs.existsSync(path.join(root, 'node_modules', f)))
    .map(([f, title]) => `${'-'.repeat(70)}\n${title}\n(${f.replace(/^.*\//, '')})\n\n${fs.readFileSync(path.join(root, 'node_modules', f), 'utf8').trim()}\n`)
    .join('\n');
  const notes = [
    'The Inter typeface is used under the SIL Open Font License 1.1 (see @fontsource/inter below).',
    'Text recognition uses Tesseract OCR (Apache License 2.0) compiled to WebAssembly by tesseract.js-core, together with the Leptonica image library (BSD 2-clause license, reproduced below).',
    'The English recognition data (eng.traineddata, "best_int" model) distributed in @tesseract.js-data/eng comes from the Tesseract OCR project\'s tessdata, licensed under the Apache License 2.0.',
  ].join('\n');
  return `Components:\n${summary}\n\n${notes}\n\n${full}\n${extras}`;
}

// ---------------------------------------------------------------- 5. Screenshots + PDFs
const { chromium } = require('playwright');
const fontCss = ['400', '500', '600', '700']
  .map((w) => {
    const f = path.join(root, 'node_modules/@fontsource/inter/files', `inter-latin-${w}-normal.woff2`);
    return `@font-face{font-family:'Inter';font-style:normal;font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(f).toString('base64')}) format('woff2');}`;
  })
  .join('\n');
const guideCss = fs.readFileSync(path.join(DOCS, 'guide.css'), 'utf8');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'rim-package-'));
const ctx = await chromium.launchPersistentContext(profile, { headless: true, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
const consoleErrors = [];
const remoteRequests = [];
try {
  const shots = await takeScreenshots(ctx);
  const docPage = await ctx.newPage();
  for (const [src, dest, title] of [
    ['start-here.html', 'START-HERE.pdf', 'Start Here'],
    ['user-guide.html', 'USER-GUIDE.pdf', 'User Guide'],
  ]) {
    let doc = fill(fs.readFileSync(path.join(DOCS, src), 'utf8')).replace('/*FONTS*/', fontCss).replace('/*GUIDE_CSS*/', guideCss);
    doc = doc.replace(/\{\{SHOT:([a-z]+)\}\}/g, (_, k) => {
      if (!shots[k]) fail(`missing screenshot ${k}`);
      return `<img alt="" src="data:image/jpeg;base64,${shots[k].toString('base64')}" />`;
    });
    if (/\{\{[A-Z_:a-z]+\}\}/.test(doc)) fail(`unfilled placeholder in ${src}`);
    await docPage.setContent(doc, { waitUntil: 'load' });
    await docPage.evaluate(() => document.fonts.ready);
    await docPage.pdf({
      path: path.join(OUT, dest),
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: `<div style="width:100%;font-family:Arial,Helvetica,sans-serif;font-size:7.5pt;color:#7B858D;padding:0 0.8in;display:flex;justify-content:space-between"><span>Reading Intervention Manager · ${title}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
    });
    log(`${dest} written`);
  }
} finally {
  await ctx.close();
  fs.rmSync(profile, { recursive: true, force: true });
}
if (consoleErrors.length) fail(`console errors while running the packaged app: ${consoleErrors.join(' | ')}`);
if (remoteRequests.length) fail(`the packaged app made network requests: ${remoteRequests.join(', ')}`);

async function takeScreenshots(context) {
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  page.on('request', (r) => {
    if (!/^(file|data|blob|about):/.test(r.url())) remoteRequests.push(r.url());
  });
  const url = 'file://' + APP;
  await page.goto(url);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Explore with sample data/ }).click();
  await page.getByText('Sample data is loaded').first().waitFor();
  const dismissToasts = async () => {
    for (const b of await page.getByRole('button', { name: 'Dismiss' }).all()) await b.click().catch(() => undefined);
  };
  const shot = async (route, prepare) => {
    await page.goto(`${url}#/${route}`);
    await page.waitForTimeout(700);
    if (prepare) await prepare();
    await dismissToasts();
    await page.waitForTimeout(1400); // let chart animations finish
    return page.screenshot({ type: 'jpeg', quality: 82 });
  };
  const shots = {};
  shots.dashboard = await shot('dashboard');
  shots.student = await shot('students/sample-student-marcus');
  shots.assessment = await shot('assessments/new?template=tpl-fluency&student=sample-student-marcus', async () => {
    await page.getByLabel('Passage name').fill('The Rainy Day');
    await page.getByLabel('Reading time').fill('1:30');
    await page.getByLabel('Words attempted').fill('90');
    await page.getByLabel('Errors').fill('4');
    await page.getByText('57.3').first().waitFor(); // (90-4)/1.5
  });
  shots.skills = await shot('skills?student=sample-student-marcus');
  shots.plan = await shot('plans/sample-plan-marcus');
  shots.progress = await shot('progress?student=sample-student-theo');
  shots.reports = await shot('reports?type=student&student=sample-student-marcus');

  // Fluency Passage Library (1.2)
  shots.library = await shot('fluency', async () => {
    await page.getByRole('radio', { name: /Grade 3 check-ins/ }).click();
    await page.getByTestId('passage-row').first().waitFor();
  });
  shots.fluencyread = await shot('fluency/assess?student=sample-student-theo&passage=flp-3-05', async () => {
    await page.getByRole('button', { name: 'Open the passage' }).click();
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    for (const [w, key] of [[4, '1'], [11, '4'], [18, '1'], [18, 's'], [26, '2']]) {
      await page.locator(`[data-word="${w}"]`).click();
      await page.keyboard.press(key);
    }
    await page.getByRole('button', { name: 'Pause' }).click();
  });
  shots.fluencyresult = await shot('fluency/progress?student=sample-student-theo', async () => {
    await page.getByTestId('formal-table').locator('a').first().click();
    await page.getByTestId('score-stats').waitFor();
  });
  shots.practice = await shot('fluency/practice?student=sample-student-theo');
  shots.fluencyprogress = await shot('fluency/progress?student=sample-student-theo');
  shots.passageprint = await shot('fluency/passages/flp-3-05/print?layout=teacher');

  // Quick Phonics Assessment (1.3)
  shots.qpastart = await shot('phonics?student=sample-student-marcus', async () => {
    await page.getByRole('radio', { name: 'Selected skill sets' }).click();
  });
  shots.qpascore = await shot('phonics?student=sample-student-marcus', async () => {
    await page.getByRole('radio', { name: 'Selected skill sets' }).click();
    await page.getByTestId('qpa-start').click();
    await page.getByTestId('qpa-task-score').waitFor();
    for (const k of ['1', '1', '1', '1', '1', '2', '1', '3', '1']) await page.keyboard.press(k);
    await page.getByLabel('Student response for item 6').fill('p');
    await page.getByLabel('Student response for item 6').blur();
    await page.getByText('All responses saved').waitFor();
    await page.evaluate(() => document.getElementById('main')?.scrollTo({ top: 0 }));
  });
  shots.qpastudent = await shot('phonics', async () => {
    await page.getByTestId('qpa-draft-row').first().getByRole('button', { name: 'Resume' }).click();
    await page.getByTestId('qpa-task-score').waitFor();
    await page.getByRole('radio', { name: 'One item at a time' }).click();
    await page.getByTestId('qpa-student-view').click();
  });
  // Example teacher levels for the remaining pictures (the application has none until the teacher sets them)
  await shot('settings?tab=phonics', async () => {
    await page.getByLabel('Strong at or above (%)').fill('90');
    await page.getByLabel('Developing at or above (%)').fill('75');
    await page.getByTestId('qpa-save-levels').click();
  });
  shots.qparesult = await shot('phonics/results?student=sample-student-marcus', async () => {
    await page.getByTestId('qpa-result-link').first().click();
    await page.getByTestId('qpa-set-table').waitFor();
  });
  shots.qpadash = await shot('students/sample-student-marcus?tab=phonics', async () => {
    await page.getByTestId('qpa-dashboard').getByText('Most recent assessment').waitFor();
  });
  shots.qpaprint = await shot('phonics/print?layout=teacher&form=qpa-a&sets=1,3&student=sample-student-marcus', async () => {
    await page.getByTestId('qpa-record-form').waitFor();
    await page.getByTestId('report').evaluate((el) => el.scrollIntoView({ block: 'start' }));
  });
  shots.qpareport = await shot('phonics/reports?type=progress&student=sample-student-marcus', async () => {
    await page.getByTestId('report').waitFor();
    await page.getByTestId('report').scrollIntoViewIfNeeded();
  });

  // Assessment Importer: recognize a blank (synthetic) phonics check, then grade a scanned copy.
  const FX = path.join(root, 'e2e/fixtures');
  const choose = async (file) => {
    await page.goto(`${url}#/importer`);
    await page.getByLabel('Choose an assessment file').setInputFiles(path.join(FX, file));
    await page.getByText('What is this document?').waitFor({ timeout: 20000 });
  };
  await choose('phonics-blank.pdf');
  await page.getByText('A blank assessment', { exact: true }).click();
  await page.getByRole('button', { name: 'Recognize structure' }).click();
  await page.getByRole('heading', { name: 'Review the recognized template' }).waitFor({ timeout: 60000 });
  for (const [k, v] of Object.entries({ 1: 'cat', 2: 'dog', 3: 'sun', 4: 'map' })) {
    const i = page.getByLabel(`Question ${k} correct answer`);
    await i.fill(v);
    await i.blur();
  }
  for (const [k, v] of Object.entries({ 5: 'A', 6: 'A', 7: 'B', 8: 'A' })) await page.getByLabel(`Question ${k} correct choice`).selectOption(v);
  await dismissToasts();
  await page.waitForTimeout(500);
  shots.template = await page.screenshot({ type: 'jpeg', quality: 82 });
  await page.getByRole('button', { name: 'Save template' }).first().click();
  await page.waitForURL(/importer\?tab=templates/);
  await choose('phonics-completed-scan.pdf');
  await page.getByText('A completed student assessment', { exact: true }).click();
  await page.locator('#imp-template').waitFor();
  await page.waitForTimeout(1500);
  if (!(await page.locator('#imp-template').inputValue())) await page.locator('#imp-template').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Read and grade' }).click();
  await page.getByRole('button', { name: 'Finalize and save' }).waitFor({ timeout: 180000 });
  await dismissToasts();
  await page.waitForTimeout(500);
  shots.grading = await page.screenshot({ type: 'jpeg', quality: 82 });
  await page.close();
  log(`screenshots taken (${Object.keys(shots).length})`);
  return shots;
}

// ---------------------------------------------------------------- 6. Check folder contents, then zip
const EXPECTED = ['ReadingInterventionManager.html', 'START-HERE.pdf', 'USER-GUIDE.pdf', 'README.txt', 'PRIVACY-AND-LICENSE.txt', 'SAMPLE-DATA.json', 'CHANGELOG.txt'];
const present = fs.readdirSync(OUT).sort();
const missing = EXPECTED.filter((f) => !present.includes(f));
const extra = present.filter((f) => !EXPECTED.includes(f));
if (missing.length || extra.length) fail(`unexpected folder contents. Missing: ${missing.join(', ') || 'none'}; extra: ${extra.join(', ') || 'none'}`);
for (const f of EXPECTED) if (fs.statSync(path.join(OUT, f)).size === 0) fail(`${f} is empty`);

execFileSync('zip', ['-r', '-X', '-q', '-9', path.basename(ZIP), NAME], { cwd: DIST });
const zipSize = fs.statSync(ZIP).size;
if (zipSize > MAX_ZIP_BYTES) fail(`ZIP is ${(zipSize / 1048576).toFixed(1)} MB, over the 20 MB limit`);

console.log(`\nContents of dist/v${VERSION}/${NAME}/`);
for (const f of EXPECTED) {
  const p = path.join(OUT, f);
  const size = fs.statSync(p).size;
  const sha = crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 16);
  console.log(`  ${f.padEnd(34)} ${(size / 1024).toFixed(0).padStart(6)} KB  sha256:${sha}…`);
}
console.log(`\nZIP: dist/v${VERSION}/${path.basename(ZIP)}  ${(zipSize / 1048576).toFixed(2)} MB (limit 20 MB)`);
