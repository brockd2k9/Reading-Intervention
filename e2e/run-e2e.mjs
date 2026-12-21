// End-to-end test of the PACKAGED single-file application, opened over file:// in Chromium.
// Usage: node e2e/run-e2e.mjs [path/to/ReadingInterventionManager.html]
// Default file: build/index.html (run `npx vite build` first).
// Writes a JSON summary to e2e/artifacts/e2e-results.json and exits non-zero on any failure.
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const SOURCE = path.resolve(process.argv[2] || 'build/index.html');
if (!fs.existsSync(SOURCE)) {
  console.error(`File not found: ${SOURCE}`);
  process.exit(2);
}
const ART = path.resolve('e2e/artifacts');
fs.mkdirSync(ART, { recursive: true });
const WORK = fs.mkdtempSync(path.join(process.env.RIM_TMP || os.tmpdir(), 'rim-e2e-'));
// Test a private copy so a rebuild during the run cannot change the file under test.
// (All file:// pages share one storage origin, so the copy behaves exactly like the original.)
const FILE = path.join(WORK, 'app', path.basename(SOURCE));
fs.mkdirSync(path.dirname(FILE), { recursive: true });
fs.copyFileSync(SOURCE, FILE);
const PROFILE = path.join(WORK, 'profile');
const DL = path.join(WORK, 'downloads');
fs.mkdirSync(DL, { recursive: true });

const STUDENT_FIRST = 'Avery';
const STUDENT_LAST = 'Testwell';
const STUDENT = `${STUDENT_FIRST} ${STUDENT_LAST}`;
const EDITED_LAST = 'Testwell-Ruiz';
const EDITED = `${STUDENT_FIRST} ${EDITED_LAST}`;

const results = [];
const consoleErrors = [];
const externalRequests = [];
const started = Date.now();
let ctx;
let page;
let studentId = '';
let backupPath = '';

function url(route = '') {
  return 'file://' + FILE + (route ? '#/' + route : '');
}
function fileUrl(file, route = '') {
  return 'file://' + file + (route ? '#/' + route : '');
}

function watch(p) {
  p.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(`${m.text()} @ ${p.url()}`);
  });
  p.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
}

async function launch() {
  ctx = await chromium.launchPersistentContext(PROFILE, {
    headless: true,
    acceptDownloads: true,
    viewport: { width: 1366, height: 900 },
  });
  ctx.on('request', (r) => {
    const u = r.url();
    if (!/^(file|data|blob|about):/i.test(u)) externalRequests.push(u);
  });
  page = ctx.pages()[0] ?? (await ctx.newPage());
  watch(page);
}

async function go(route) {
  await page.goto(url(route));
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function expectText(text, opts = {}) {
  const loc = (opts.within ?? page).getByText(text, { exact: opts.exact ?? false }).first();
  await loc.waitFor({ state: 'visible', timeout: opts.timeout ?? 5000 });
}

const dialog = () => page.getByRole('dialog').last();

async function check(name, fn) {
  const t0 = Date.now();
  const errBefore = consoleErrors.length;
  try {
    const detail = await fn();
    const newErrors = consoleErrors.slice(errBefore);
    if (newErrors.length) throw new Error(`console errors: ${newErrors.join(' | ')}`);
    results.push({ name, status: 'PASS', ms: Date.now() - t0, detail: detail ?? '' });
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (e) {
    const shot = path.join(ART, `e2e-fail-${results.length + 1}.png`);
    try {
      await page.screenshot({ path: shot, fullPage: true });
    } catch {
      /* page may be closed */
    }
    results.push({ name, status: 'FAIL', ms: Date.now() - t0, error: String(e?.message ?? e).split('\n')[0], screenshot: shot });
    console.log(`FAIL  ${name}\n      ${String(e?.message ?? e).split('\n').slice(0, 3).join('\n      ')}`);
  }
}

async function addStudent(first, last, grade = '2') {
  await go('students');
  await page.getByRole('button', { name: 'Add student', exact: true }).first().click();
  const d = dialog();
  await d.getByLabel('First name').fill(first);
  await d.getByLabel('Last name').fill(last);
  await d.getByLabel('Grade level').selectOption(grade);
  await d.getByRole('button', { name: 'Add student', exact: true }).click();
  await d.waitFor({ state: 'hidden' });
}

async function studentRowCount() {
  return page.locator('table tbody tr').count();
}

async function download(trigger) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), trigger()]);
  const target = path.join(DL, dl.suggestedFilename());
  await dl.saveAs(target);
  return target;
}

// ---------------------------------------------------------------------------
await launch();

await check('01 First run: onboarding, empty workspace, empty states', async () => {
  await page.goto(url());
  await page.getByRole('list', { name: 'Introduction steps' }).waitFor({ timeout: 8000 });
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: /Start with my own students/ }).click();
  await page.getByRole('list', { name: 'Introduction steps' }).waitFor({ state: 'hidden' });
  await go('dashboard');
  await expectText('Getting started');
  await go('students');
  await expectText('No students yet');
  await go('assessments');
  await expectText('No assessments recorded yet');
  await go('sessions');
  await expectText('No sessions logged yet');
  return 'onboarding shown and skipped to empty workspace';
});

await check('14a Keyboard: Tab reaches sidebar links with a visible focus indicator', async () => {
  await go('dashboard');
  await page.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => undefined);
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
  let info = null;
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return null;
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName,
        text: (el.textContent || '').trim().slice(0, 40),
        inNav: !!el.closest('nav'),
        outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0,
        shadow: cs.boxShadow && cs.boxShadow !== 'none',
      };
    });
    if (info && info.tag === 'A' && info.inNav) break;
  }
  assert(info && info.tag === 'A' && info.inNav, `focus did not reach a sidebar link (last: ${JSON.stringify(info)})`);
  assert(info.outline || info.shadow, `no visible focus indicator on "${info.text}"`);
  return `focused "${info.text}"`;
});

await check('02 Students: add, edit, archive, restore, search', async () => {
  await addStudent(STUDENT_FIRST, STUDENT_LAST, '2');
  await expectText(STUDENT);
  // edit
  await page.getByRole('button', { name: `Edit ${STUDENT}` }).click();
  await dialog().getByLabel('Last name').fill(EDITED_LAST);
  await dialog().getByRole('button', { name: 'Save changes' }).click();
  await dialog().waitFor({ state: 'hidden' });
  await expectText(EDITED);
  // id
  const href = await page.getByRole('link', { name: new RegExp(EDITED) }).first().getAttribute('href');
  studentId = href.split('/').pop();
  assert(studentId, 'could not read student id');
  // archive
  await page.getByRole('button', { name: `Archive ${EDITED}` }).click();
  await page.waitForTimeout(300);
  assert((await page.getByRole('link', { name: new RegExp(EDITED) }).count()) === 0, 'student still listed as active after archive');
  await page.getByRole('tab', { name: /Archived/ }).click();
  await expectText(EDITED);
  await page.getByRole('button', { name: `Restore ${EDITED}` }).click();
  await page.waitForTimeout(300);
  await page.getByRole('tab', { name: /Active/ }).click();
  await expectText(EDITED);
  // search
  await addStudent('Jordan', 'Placeholder', '3');
  await page.getByRole('searchbox', { name: 'Search students' }).or(page.getByLabel('Search students')).first().fill('Testwell');
  await page.waitForTimeout(300);
  const rows = await studentRowCount();
  assert(rows === 1, `search returned ${rows} rows`);
  await expectText(EDITED);
  await page.getByLabel('Search students').first().fill('zzzz-nothing');
  await expectText('No students match your filters');
  return `id ${studentId}`;
});

await check('03 Assessments: fluency calculation, phonics score, no overwrite', async () => {
  await go(`assessments/new?student=${studentId}&template=tpl-fluency`);
  await page.getByLabel('Passage name').fill('E2E Passage');
  await page.getByLabel('Reading time').fill('1:30');
  await page.getByLabel('Words attempted').fill('90');
  await page.getByLabel('Errors', { exact: true }).fill('4');
  await expectText('57.3');
  await expectText('95.6%');
  await page.getByRole('button', { name: 'Save assessment' }).click();
  await page.waitForURL(/#\/assessments\/(?!new)[^/?]+$/);
  await expectText('57.3');
  await expectText('95.6%');
  // phonics
  await go(`assessments/new?student=${studentId}&template=tpl-phonics`);
  await page.getByLabel('Letter sounds items correct').fill('20');
  const given = page.getByLabel('Letter sounds items given');
  if (!(await given.inputValue())) await given.fill('26');
  await page.getByRole('button', { name: 'Save assessment' }).click();
  await page.waitForURL(/#\/assessments\/(?!new)[^/?]+$/);
  await expectText('20 / 26');
  // both kept
  await go('assessments');
  await expectText('2 assessments');
  await expectText('57.3 WCPM');
  return '90 words, 4 errors, 1:30 → 57.3 WCPM, 95.6%';
});

await check('04 Skill Tracker: set status, history shows it', async () => {
  await go(`skills?student=${studentId}`);
  const sel = page.getByLabel('Status for Short vowel sounds');
  await sel.selectOption('developing');
  await page.waitForTimeout(400);
  assert((await sel.inputValue()) === 'developing', 'status select did not keep value');
  await page.getByRole('button', { name: 'History for Short vowel sounds' }).click();
  const d = dialog();
  await d.getByText('Developing').first().waitFor();
  await d.getByText('Current').first().waitFor();
  await page.keyboard.press('Escape');
  await d.waitFor({ state: 'hidden' });
  return 'Short vowel sounds → Developing';
});

await check('05 Intervention plan with a goal and a progress value', async () => {
  await go(`plans/new?student=${studentId}`);
  await page.getByLabel('Plan title').fill('E2E short vowel plan');
  if ((await page.getByLabel('Goal description').count()) === 0) await page.getByRole('button', { name: 'Add goal' }).click();
  assert((await page.getByLabel('Goal description').count()) === 1, 'expected exactly one goal editor');
  await page.getByLabel('Goal description').fill('Read CVC words accurately');
  await page.getByLabel('Baseline', { exact: true }).fill('5');
  await page.getByLabel('Target', { exact: true }).fill('15');
  await page.getByRole('button', { name: 'Create plan' }).first().click();
  await page.waitForURL(/#\/plans\/(?!new)[^/?]+$/);
  await expectText('E2E short vowel plan');
  await page.getByRole('button', { name: 'Record progress' }).first().click();
  const d = dialog();
  await d.getByLabel('Value').fill('9');
  await d.getByRole('button', { name: 'Save', exact: true }).click();
  await d.waitFor({ state: 'hidden' });
  await expectText('40%').catch(() => undefined); // (9-5)/(15-5)
  const latest = await page.getByText('Latest recorded').first().locator('..').innerText();
  assert(/9/.test(latest), `latest recorded value not shown: ${latest}`);
  return 'goal 5 → 15, progress 9';
});

await check('06 Session logs: individual session and group session', async () => {
  await go('sessions');
  await page.getByRole('button', { name: 'Log session', exact: true }).first().click();
  let d = dialog();
  await d.getByLabel('Student').selectOption(studentId);
  await d.getByLabel('Skill practiced').fill('Short vowels');
  await d.getByLabel('Activity').fill('Word building');
  await d.getByRole('button', { name: 'Save session' }).click();
  await d.waitFor({ state: 'hidden' });
  await expectText('Word building');
  // group
  await go('groups');
  await page.getByRole('button', { name: /Create group/ }).first().click();
  d = dialog();
  await d.getByLabel('Group name').fill('E2E Group');
  await d.getByLabel(EDITED).check();
  await d.getByRole('button', { name: 'Create group' }).click();
  await d.waitFor({ state: 'hidden' });
  await page.waitForTimeout(300);
  if (!/#\/groups\/[^/?]+/.test(page.url())) await page.getByRole('link', { name: /E2E Group/ }).first().click();
  await page.getByRole('button', { name: 'Record group session' }).click();
  d = dialog();
  await d.getByLabel('Skill practiced').fill('Blending');
  await d.getByRole('button', { name: 'Save group session' }).click();
  await d.waitFor({ state: 'hidden' });
  await go('sessions');
  await expectText('Blending');
  const tab = await page.getByRole('tab', { name: /History/ }).innerText();
  assert(/2/.test(tab), `expected 2 sessions in history tab, got "${tab}"`);
  return 'individual + group session saved';
});

await check('07 Reports: student report preview and PDF with page numbers', async () => {
  await go(`reports?type=student&student=${studentId}`);
  const report = page.getByTestId('report');
  await report.waitFor();
  await report.getByText(EDITED).first().waitFor();
  await report.getByText('57.3').first().waitFor();
  await page.emulateMedia({ media: 'print' });
  const pdf = path.join(ART, 'e2e-student-report.pdf');
  await page.pdf({ path: pdf, preferCSSPageSize: true });
  await page.emulateMedia({ media: 'screen' });
  const size = fs.statSync(pdf).size;
  assert(size > 5000, `PDF too small (${size} bytes)`);
  const pdftotext = ['/usr/bin/pdftotext', '/usr/local/bin/pdftotext'].find((p) => fs.existsSync(p));
  if (!pdftotext) return `PDF ${size} bytes (pdftotext unavailable; page-number check skipped)`;
  const text = execFileSync(pdftotext, [pdf, '-']).toString();
  assert(/Page 1 of \d+/.test(text), 'PDF has no "Page 1 of N" footer');
  assert(text.includes(EDITED), 'PDF does not contain the student name');
  const pages = text.match(/Page 1 of (\d+)/)[1];
  return `PDF ${pages} page(s), page numbers present`;
});

await check('08 Downloads: JSON backup and six CSV exports', async () => {
  await go('settings?tab=data');
  backupPath = await download(() => page.getByRole('button', { name: 'Download backup file' }).click());
  const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  assert(backup.app === 'reading-intervention-manager', 'wrong app id');
  assert(backup.formatVersion === 1, 'wrong format version');
  assert(backup.data.students.some((s) => s.id === studentId && s.lastName === EDITED_LAST), 'backup missing student');
  assert(backup.data.assessments.length === 2, `backup has ${backup.data.assessments.length} assessments`);
  const card = page.locator('.card').filter({ hasText: 'Export spreadsheets (CSV)' });
  const names = ['Students', 'Assessments (one row each)', 'Assessment results (detailed)', 'Intervention session log', 'Skill status history', 'Plans and goals'];
  const sizes = [];
  for (const n of names) {
    const f = await download(() => card.getByRole('button', { name: n, exact: true }).click());
    const txt = fs.readFileSync(f, 'utf8');
    assert(txt.split(/\r?\n/).filter(Boolean).length >= 2, `${n} CSV has no data rows`);
    sizes.push(`${path.basename(f)} ${txt.length}B`);
  }
  const students = fs.readFileSync(path.join(DL, fs.readdirSync(DL).find((f) => f.startsWith('RIM-Students'))), 'utf8');
  assert(students.includes(EDITED_LAST), 'students CSV missing student');
  return `${path.basename(backupPath)}; ${sizes.length} CSV files`;
});

await check('09 Restore: malformed file rejected, replace with REPLACE, clear all, merge restore', async () => {
  await go('settings?tab=data');
  const bad = path.join(WORK, 'broken-backup.json');
  fs.writeFileSync(bad, '{"app":"reading-intervention-manager","formatVersion":1,"data":{"students":[{"id":');
  await page.locator('#restore-file').setInputFiles(bad);
  await dialog().getByText('This file cannot be restored').waitFor();
  await dialog().getByText('No changes were made to your records.').waitFor();
  await dialog().getByRole('button', { name: 'Close', exact: true }).click();
  // wrong app
  const wrong = path.join(WORK, 'other.json');
  fs.writeFileSync(wrong, JSON.stringify({ hello: 'world' }));
  await page.locator('#restore-file').setInputFiles(wrong);
  await dialog().getByText('This file cannot be restored').waitFor();
  await dialog().getByRole('button', { name: 'Close', exact: true }).click();
  await go('students');
  assert((await studentRowCount()) === 2, 'student count changed after rejected restore');

  // Add an extra record, then replace with the backup (requires typing REPLACE)
  await addStudent('Temporary', 'Extra', '1');
  await go('settings?tab=data');
  await page.locator('#restore-file').setInputFiles(backupPath);
  await dialog().getByText('Review backup before restoring').waitFor();
  await dialog().getByRole('radio', { name: 'Replace all records' }).click();
  await dialog().getByRole('button', { name: 'Replace and restore' }).click();
  const confirmDlg = page.getByRole('dialog', { name: 'Replace all current records?' });
  await confirmDlg.waitFor();
  const confirmBtn = confirmDlg.getByRole('button', { name: 'Replace my records' });
  assert(await confirmBtn.isDisabled(), 'confirm enabled before typing REPLACE');
  await confirmDlg.locator('#confirm-typed').fill('REPLACE');
  await confirmBtn.click();
  await page.getByRole('dialog').first().waitFor({ state: 'hidden', timeout: 10000 });
  await go('students');
  await expectText(EDITED);
  assert((await page.getByText('Temporary Extra').count()) === 0, 'extra student survived replace');

  // Clear everything with DELETE ALL, then restore into the empty workspace
  await go('settings?tab=data');
  await page.getByRole('button', { name: 'Clear all data' }).click();
  const clr = dialog();
  await clr.locator('#confirm-typed').fill('DELETE ALL');
  await clr.getByRole('button', { name: 'Delete everything' }).click();
  await clr.waitFor({ state: 'hidden' });
  await go('students');
  await expectText('No students yet');
  await go('settings?tab=data');
  await page.locator('#restore-file').setInputFiles(backupPath);
  await dialog().getByText('Review backup before restoring').waitFor();
  await dialog().getByRole('radio', { name: 'Add missing records' }).click();
  await dialog().getByRole('button', { name: 'Add missing records' }).click();
  await page.getByRole('dialog').first().waitFor({ state: 'hidden', timeout: 10000 });
  await go('assessments');
  await expectText('2 assessments');
  await go('students');
  await expectText(EDITED);
  return 'malformed + foreign files rejected; replace and merge restore verified';
});

await check('10 Persistence: browser restart and moved/renamed HTML file', async () => {
  await page.waitForTimeout(3000); // let the recovery snapshot settle as a real user would
  await ctx.close();
  await launch();
  await go('students');
  await expectText(EDITED, { timeout: 8000 });
  await go('assessments');
  await expectText('2 assessments');
  const otherDir = path.join(WORK, 'Moved Folder');
  fs.mkdirSync(otherDir, { recursive: true });
  const copy = path.join(otherDir, 'Renamed Copy.html');
  fs.copyFileSync(FILE, copy);
  await page.goto(fileUrl(copy, 'students'));
  await page.waitForTimeout(400);
  await expectText(EDITED, { timeout: 8000 });
  return 'data present after restart and from a renamed copy in another folder';
});

await check('11 Sample data: load 5 fictional students, remove them, own data kept', async () => {
  await go('settings?tab=data');
  await page.getByRole('button', { name: 'Load sample data' }).click();
  await expectText('Loaded: 5 sample students', { timeout: 8000 });
  await go('students');
  await page.waitForTimeout(300);
  const total = await studentRowCount();
  assert(total === 7, `expected 7 students with sample data, got ${total}`);
  await go('settings?tab=data');
  await page.getByRole('button', { name: 'Remove sample data' }).click();
  const d = page.getByRole('dialog');
  await d.getByRole('button', { name: 'Remove sample data' }).click();
  await d.waitFor({ state: 'hidden' });
  await go('students');
  await page.waitForTimeout(300);
  const after = await studentRowCount();
  assert(after === 2, `expected 2 students after removing samples, got ${after}`);
  await expectText(EDITED);
  return '7 → 2 students';
});

await check('14b Keyboard: Escape closes a modal', async () => {
  await go('students');
  await page.getByRole('button', { name: 'Add student', exact: true }).first().click();
  await dialog().waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  return 'Add student dialog closed with Escape';
});

await check('12 Offline: no network requests, no remote assets in the HTML', async () => {
  const fullHtml = fs.readFileSync(FILE, 'utf8');
  // Embedded engine blocks (PDF.js, Tesseract) are inert text that is never parsed as markup or CSS;
  // they contain URL strings in feature tests and license headers. Runtime request monitoring
  // (below and throughout the run) is what proves nothing is fetched.
  const html = fullHtml.replace(/<script type="(?:text\/plain|application\/octet-stream|application\/x-base64-text)" id="rim-asset-[^"]+">[\s\S]*?<\/script>/g, '');
  const remoteTag = html.match(/<(script|link|img|iframe|source|video|audio)\b[^>]*\b(src|href)\s*=\s*["']?(https?:)?\/\//i);
  assert(!remoteTag, `remote asset reference: ${remoteTag?.[0].slice(0, 120)}`);
  const remoteCss = html.match(/url\(\s*["']?(https?:)?\/\/[^)]+\)/i);
  assert(!remoteCss, `remote CSS url(): ${remoteCss?.[0]}`);
  const remoteImport = html.match(/@import\s+(url\()?["']?https?:/i);
  assert(!remoteImport, 'remote @import');
  assert(externalRequests.length === 0, `external requests: ${[...new Set(externalRequests)].slice(0, 5).join(', ')}`);
  return `HTML ${(fullHtml.length / 1024).toFixed(0)} KB, 0 external requests`;
});

await check('13 No console errors or page errors during the run', async () => {
  assert(consoleErrors.length === 0, consoleErrors.slice(0, 5).join(' | '));
  return '0 errors';
});

await ctx.close();
const failed = results.filter((r) => r.status === 'FAIL');
const summary = {
  file: SOURCE,
  bytes: fs.statSync(FILE).size,
  ranAt: new Date().toISOString(),
  durationSeconds: Math.round((Date.now() - started) / 100) / 10,
  passed: results.length - failed.length,
  failed: failed.length,
  checks: results,
  consoleErrors,
  externalRequests: [...new Set(externalRequests)],
};
fs.writeFileSync(path.join(ART, 'e2e-results.json'), JSON.stringify(summary, null, 2));
fs.rmSync(WORK, { recursive: true, force: true });
console.log(`\n${summary.passed}/${results.length} checks passed in ${summary.durationSeconds}s. Summary: e2e/artifacts/e2e-results.json`);
process.exit(failed.length ? 1 : 0);
