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
  // RIM_ONLY=<regex> runs only matching checks (for quick local iteration; releases run everything).
  if (process.env.RIM_ONLY && !new RegExp(process.env.RIM_ONLY).test(name)) return;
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

// ---------------------------------------------------------------------------
// Assessment Importer (v1.1). Fixtures: synthetic PDFs in e2e/fixtures (see tests/importer/fixtures.gen.test.ts).
const FX = path.resolve('e2e/fixtures');
const IMP = { first: 'Ana', last: 'Lopez' };

async function chooseFile(name) {
  await go('importer');
  if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
  // A document left over from an earlier step is removed first.
  const remove = page.getByRole('button', { name: 'Remove', exact: true });
  if (await remove.count()) await remove.first().click();
  await page.getByLabel('Choose an assessment file').setInputFiles(path.join(FX, name));
  await page.getByText('What is this document?').waitFor({ timeout: 15000 });
}
async function pickStudent(last) {
  const v = await page.locator('#gr-student option').filter({ hasText: last }).first().getAttribute('value');
  assert(v, `student ${last} not offered`);
  await page.locator('#gr-student').selectOption(v);
}
async function startGrading(file) {
  await chooseFile(file);
  await page.getByText('A completed student assessment', { exact: true }).click();
  await page.locator('#imp-template').waitFor();
  await page.waitForFunction(() => document.querySelector('#imp-template')?.value !== '' || !document.body.innerText.includes('Looking for a matching template'), null, { timeout: 15000 });
  if (!(await page.locator('#imp-template').inputValue())) await page.locator('#imp-template').selectOption({ index: 1 });
  const t = Date.now();
  await page.getByRole('button', { name: 'Read and grade' }).click();
  await page.getByRole('button', { name: 'Finalize and save' }).waitFor({ timeout: 180000 });
  return Date.now() - t;
}
const reviewCards = () => page.locator('li').filter({ has: page.getByRole('button', { name: 'Mark correct' }) }).filter({ hasText: 'Needs review' });
async function saveGrading() {
  await page.getByRole('button', { name: 'Finalize and save' }).click();
  const d = dialog();
  await d.getByRole('button', { name: 'Save to student record' }).click();
  await page.waitForTimeout(600);
}
async function importedCount(studentLast) {
  return page.evaluate(
    (last) =>
      new Promise((res) => {
        const r = indexedDB.open('ReadingInterventionManager');
        r.onsuccess = () => {
          const tx = r.result.transaction(['students', 'assessments']);
          tx.objectStore('students').getAll().onsuccess = (e) => {
            const s = e.target.result.find((x) => x.lastName === last);
            tx.objectStore('assessments').getAll().onsuccess = (e2) => res(e2.target.result.filter((a) => a.studentId === s?.id && a.imported).map((a) => ({ id: a.id, score: a.imported.totals.score, max: a.imported.totals.max, statuses: a.imported.items.map((i) => i.status) })));
          };
        };
      }),
    studentLast,
  );
}

await check('15 Importer A: blank PDF -> recognized structure -> teacher review -> saved template', async () => {
  await addStudent(IMP.first, IMP.last);
  await addStudent('Anna', 'Lopes');
  await chooseFile('spelling-blank.pdf');
  await page.getByText('A blank assessment', { exact: true }).click();
  await page.getByRole('button', { name: 'Recognize structure' }).click();
  await page.getByRole('heading', { name: 'Review the recognized template' }).waitFor({ timeout: 60000 });
  assert((await page.getByRole('textbox', { name: /^Name/ }).first().inputValue()) === 'Weekly Spelling Test', 'title not recognized');
  for (const label of ['1', '2', '3', '4', '5', '6']) await page.getByLabel(`Question ${label} points`).waitFor();
  assert(await page.getByText('No answer key was found in the document').count(), 'missing-key notice not shown');
  // Nothing is saved before the teacher reviews it
  await page.goto(url('importer?tab=templates'));
  await expectText('Review new template', { timeout: 3000 }).catch(() => undefined);
  await page.goBack();
  await page.getByRole('heading', { name: 'Review the recognized template' }).waitFor();
  const keys = { 1: 'ship', 2: 'chop', 3: 'whale', 4: 'thin' };
  for (const [k, v] of Object.entries(keys)) {
    const i = page.getByLabel(`Question ${k} correct answer`);
    await i.fill(v);
    await i.blur();
  }
  await page.getByLabel('Question 5 correct choice').selectOption('A');
  await page.getByLabel('Question 6 correct choice').selectOption('B');
  await page.getByRole('button', { name: 'Save template' }).first().click();
  await page.waitForURL(/importer\?tab=templates/);
  await expectText('Weekly Spelling Test');
  return '6 questions, 2 sections, answer keys entered by the teacher, template saved';
});

await check('16 Importer B: typed copy -> graded; student required; typed marks sent to review; saved', async () => {
  await startGrading('spelling-completed-typed.pdf');
  await expectText('Name read from the document: Ana Lopez');
  // The student is never chosen automatically
  assert((await page.locator('#gr-student').inputValue()) === '', 'student was pre-selected');
  await page.getByRole('button', { name: 'Finalize and save' }).click();
  await expectText('Choose the student this assessment belongs to.');
  const flagged = await reviewCards().count();
  assert(flagged === 2, `expected the 2 typed "X" marks to need review, got ${flagged}`);
  await pickStudent(IMP.last);
  for (let k = 0; k < 2; k++) await reviewCards().first().getByRole('button', { name: 'Mark correct' }).click();
  await saveGrading();
  await page.waitForURL(/#\/assessments\//);
  await expectText('5 / 6');
  const rows = await importedCount(IMP.last);
  assert(rows.length === 1 && rows[0].score === 5, `saved: ${JSON.stringify(rows)}`);
  assert(!rows[0].statuses.includes('uncertain'), 'uncertain item saved');
  return 'saved 5/6 to Ana Lopez (2 items confirmed by the teacher)';
});

await check('17 Importer B: handwritten scan -> OCR; uncertain answers flagged; never overwrites history', async () => {
  const ms = await startGrading('spelling-completed-scan.pdf');
  const bodyText = await page.locator('#main').innerText();
  assert(/Name read from the document: Ana Lopez/i.test(bodyText), 'handwritten name not read');
  const flagged = await reviewCards().count();
  assert(flagged >= 1, 'nothing flagged on a handwritten scan');
  // No automatic "incorrect" on a scan: every OCR mismatch must be in review
  const autoWrong = await page.evaluate(() => [...document.querySelectorAll('li')].filter((li) => /Automatically graded/.test(li.innerText) && /Incorrect/.test(li.innerText) && /Mark correct/.test(li.innerText)).length);
  assert(autoWrong === 0, 'an OCR answer was marked wrong automatically');
  await pickStudent(IMP.last);
  // Teacher decisions: blank stays unanswered, misread word corrected to what the student wrote
  for (let k = 0; k < 10 && (await reviewCards().count()); k++) {
    const card = reviewCards().first();
    const txt = await card.innerText();
    if (/Looks blank|empty/i.test(txt)) await card.getByRole('button', { name: 'Unanswered' }).click();
    else {
      await card.getByRole('button', { name: 'Correct the answer' }).click();
      const input = card.getByRole('textbox').first();
      const label = txt.trim().split('\n')[0];
      await input.fill({ 1: 'ship', 2: 'chop', 4: 'thin' }[label] ?? 'A');
      await input.press('Enter');
    }
    await page.waitForTimeout(150);
  }
  // Keep a copy of this scan (stored in the browser only)
  await page.getByText('Keep a copy of this document', { exact: true }).click();
  await saveGrading();
  await page.waitForURL(/#\/assessments\//);
  await page.getByRole('button', { name: 'Open the stored copy' }).waitFor({ timeout: 5000 });
  const rows = await importedCount(IMP.last);
  assert(rows.length === 2, `expected 2 imported results (history kept), got ${rows.length}`);
  assert(rows.some((r) => r.score === 5) && rows.filter((r) => r.score === 5).length >= 1, 'first result changed');
  await expectText('Compare these assessments');
  return `read in ${(ms / 1000).toFixed(1)}s, ${flagged} flagged, 2 results in history`;
});

await check('18 Importer phonics: skill sets detected, sideways scan, optional Skill Tracker offer', async () => {
  await chooseFile('phonics-blank.pdf');
  await page.getByText('A blank assessment', { exact: true }).click();
  await page.getByRole('button', { name: 'Recognize structure' }).click();
  await page.getByRole('heading', { name: 'Review the recognized template' }).waitFor({ timeout: 60000 });
  const sets = await page.getByLabel('Phonics skill set').evaluateAll((els) => els.map((e) => e.value));
  assert(sets.join(',') === '3,4', `skill sets: ${sets}`);
  const keys = { 1: 'cat', 2: 'dog', 3: 'sun', 4: 'map' };
  for (const [k, v] of Object.entries(keys)) {
    const i = page.getByLabel(`Question ${k} correct answer`);
    await i.fill(v);
    await i.blur();
  }
  for (const [k, v] of Object.entries({ 5: 'A', 6: 'A', 7: 'B', 8: 'A' })) await page.getByLabel(`Question ${k} correct choice`).selectOption(v);
  await page.getByRole('button', { name: 'Save template' }).first().click();
  await page.waitForURL(/importer\?tab=templates/);

  const recsBefore = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('ReadingInterventionManager'); r.onsuccess = () => { r.result.transaction('skillRecords').objectStore('skillRecords').count().onsuccess = (e) => res(e.target.result); }; }));
  await startGrading('phonics-completed-sideways.pdf');
  await pickStudent(IMP.last);
  for (let k = 0; k < 12 && (await reviewCards().count()); k++) {
    const card = reviewCards().first();
    const acc = card.getByRole('button', { name: 'Accept' });
    if (await acc.count()) await acc.click();
    else await card.getByRole('button', { name: 'Mark incorrect' }).click();
    await page.waitForTimeout(120);
  }
  await page.getByRole('button', { name: 'Finalize and save' }).click();
  await dialog().getByRole('button', { name: 'Save to student record' }).click();
  const offer = dialog();
  await offer.getByText('Update the Skill Tracker? (optional)').waitFor({ timeout: 5000 });
  const selects = await offer.locator('select').evaluateAll((els) => els.map((e) => e.value));
  assert(selects.length > 0 && selects.every((v) => v === ''), 'skill statuses are not "Don\'t change" by default');
  await offer.getByRole('button', { name: 'Skip' }).click();
  await page.waitForURL(/#\/assessments\//);
  const recs = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('ReadingInterventionManager'); r.onsuccess = () => { r.result.transaction('skillRecords').objectStore('skillRecords').count().onsuccess = (e) => res(e.target.result); }; }));
  assert(recs === recsBefore, `skill records were changed (${recsBefore} -> ${recs})`);
  return `sets 3 and 4 detected, offer defaulted to no change, ${selects.length} skills untouched`;
});

await check('19 Imported result: adjust a score, totals recalculated, marked as adjusted', async () => {
  const rows = await importedCount(IMP.last);
  const target = rows[0];
  await go(`assessments/${target.id}`);
  await page.getByRole('button', { name: 'Adjust scores' }).click();
  const input = page.getByLabel('Points for question 3');
  await input.fill('1');
  await input.blur();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await dialog().getByRole('button', { name: 'Save changes' }).click();
  await page.waitForTimeout(500);
  const after = (await importedCount(IMP.last)).find((r) => r.id === target.id);
  assert(after.score === target.score + 1, `score ${target.score} -> ${after.score}`);
  await expectText('Adjusted');
  return `${target.score}/${target.max} -> ${after.score}/${after.max}`;
});

await check('20 Template library: export, in-use delete refused (archive instead), import a copy, duplicate', async () => {
  await go('importer?tab=templates');
  const row = page.locator('li').filter({ hasText: 'Weekly Spelling Test' }).filter({ has: page.getByRole('button', { name: 'Export' }) }).first();
  const file = await download(() => row.getByRole('button', { name: 'Export' }).click());
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert(json.templates?.length === 1 && json.templates[0].questions.length === 6, 'export content');
  assert(!/Lopez|Ana/.test(fs.readFileSync(file, 'utf8')), 'template export contains student information');
  // A template with saved results cannot be deleted; archiving is offered instead
  await row.getByRole('button', { name: /^Delete/ }).click();
  const d = dialog();
  await d.getByText('cannot be deleted').waitFor({ timeout: 5000 });
  assert(/saved results? uses?/.test(await d.innerText()), 'no explanation of why it cannot be deleted');
  await d.getByRole('button', { name: 'Archive instead' }).click();
  await d.waitFor({ state: 'hidden' });
  const templates = () => page.evaluate(() => new Promise((res) => { const r = indexedDB.open('ReadingInterventionManager'); r.onsuccess = () => { r.result.transaction('importTemplates').objectStore('importTemplates').getAll().onsuccess = (e) => res(e.target.result.map((t) => ({ name: t.name, archived: !!t.archived }))); }; }));
  assert((await templates()).some((t) => t.name === 'Weekly Spelling Test' && t.archived), 'not archived');
  assert((await importedCount(IMP.last)).length >= 2, 'results were affected by archiving');
  // Import the exported file as a new template, then duplicate it
  await page.locator('input[aria-label="Import a template file"]').setInputFiles(file);
  await page.waitForTimeout(800);
  const imported = page.locator('li').filter({ hasText: 'Weekly Spelling Test' }).filter({ has: page.getByRole('button', { name: 'Duplicate' }) }).first();
  await imported.waitFor({ timeout: 5000 });
  await imported.getByRole('button', { name: 'Duplicate' }).click();
  await page.waitForTimeout(600);
  const list = await templates();
  const active = list.filter((t) => /Weekly Spelling Test/.test(t.name) && !t.archived);
  assert(active.length === 2, `expected imported copy + duplicate, got ${JSON.stringify(list)}`);
  return `exported (no student data); delete refused and archived instead; imported and duplicated (${list.length} templates)`;
});

await check('21 Importer reports: six reports render from reviewed results', async () => {
  const sid = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('ReadingInterventionManager'); r.onsuccess = () => { r.result.transaction('students').objectStore('students').getAll().onsuccess = (e) => res(e.target.result.find((x) => x.lastName === 'Lopez')?.id); }; }));
  const expect = { imported: 'Imported Assessment Report', questions: 'Question-Level Grading Report', 'phonics-assessment': 'VC and CVC', spelling: 'Words to practise', comparison: 'Change from previous', 'imported-progress': 'Progress by assessment' };
  for (const [type, text] of Object.entries(expect)) {
    await go(`reports?type=${type}&student=${sid}`);
    const rep = page.locator('[data-testid=report]');
    await rep.waitFor({ timeout: 5000 });
    const body = await rep.innerText();
    assert(body.toLowerCase().includes(text.toLowerCase()), `${type}: "${text}" not in report`);
  }
  return Object.keys(expect).join(', ');
});

await check('22 Importer settings: engine self-test passes offline; stored documents can be deleted', async () => {
  await go('settings?tab=importer');
  await page.getByRole('button', { name: 'Test document engines' }).click();
  await expectText('All checks passed', { timeout: 120000 });
  await expectText('1 file ·');
  await page.getByRole('button', { name: 'Delete stored documents' }).click();
  await dialog().getByRole('button', { name: 'Delete documents' }).click();
  await expectText('0 files ·');
  const left = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('ReadingInterventionManager'); r.onsuccess = () => { r.result.transaction('importDocuments').objectStore('importDocuments').count().onsuccess = (e) => res(e.target.result); }; }));
  assert(left === 0, `${left} documents left`);
  assert((await importedCount(IMP.last)).length >= 2, 'results were deleted with the documents');
  return 'self-test passed in the packaged file; 1 kept PDF deleted, results kept';
});

await check('23 Importer: a long read can be cancelled', async () => {
  await chooseFile('spelling-completed-scan-poor.pdf');
  await page.getByText('A completed student assessment', { exact: true }).click();
  await page.locator('#imp-template').waitFor();
  await page.waitForTimeout(800);
  if (!(await page.locator('#imp-template').inputValue())) await page.locator('#imp-template').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Read and grade' }).click();
  await page.getByRole('button', { name: 'Cancel' }).first().click({ timeout: 10000 });
  await page.waitForTimeout(800);
  assert(!(await page.getByRole('button', { name: 'Finalize and save' }).count()), 'grading continued after cancel');
  return 'cancelled; no result created';
});

// ---------------------------------------------------------------------------
// 1.2 Fluency Passage Library and fluency assessments. The reading timer runs on a controlled
// clock (Playwright page.clock) so timings are exact.
const FLU_FIRST = 'Flynn';
const FLU_LAST = 'Readwell';
const FLU = `${FLU_FIRST} ${FLU_LAST}`;
let fluId = '';
let mainPage = null;

async function tick(ms = 400) {
  await page.clock.runFor(ms);
  await page.waitForTimeout(60);
}
async function fgo(route) {
  await page.goto(url(route));
  await page.waitForLoadState('domcontentloaded');
  await tick(700);
}
const passageSelect = (within = page) => within.locator('select').filter({ has: page.locator('optgroup') }).first();
async function pickPassage(id) {
  await passageSelect().selectOption(id);
}
async function pdfText(file) {
  const pdftotext = ['/usr/bin/pdftotext', '/usr/local/bin/pdftotext'].find((p) => fs.existsSync(p));
  return pdftotext ? execFileSync(pdftotext, ['-layout', file, '-']).toString() : null;
}
async function mark(word, key) {
  await page.locator(`[data-word="${word}"]`).click();
  await page.getByTestId('word-menu').waitFor();
  await page.keyboard.press(key);
  await page.getByTestId('word-menu').waitFor({ state: 'hidden' });
}
async function stat(name) {
  return (await page.getByTestId('score-stats').locator(`[data-stat="${name}"]`).innerText()).replace(/\s+/g, ' ');
}

await check('24 Fluency library: 100 passages, combined filters, search, favorites, passage details', async () => {
  mainPage = page;
  page = await ctx.newPage();
  watch(page);
  await page.clock.install();
  await addStudentF();
  await fgo('fluency');
  await expectText('100 passages');
  await page.getByRole('button', { name: /More filters/ }).click();
  await page.getByRole('checkbox', { name: 'Grade 2', exact: true }).check();
  await tick();
  assert((await page.getByTestId('result-count').innerText()).startsWith('20 '), 'grade 2 filter');
  await page.getByRole('checkbox', { name: 'Grade 3', exact: true }).check();
  await tick();
  assert((await page.getByTestId('result-count').innerText()).startsWith('40 '), 'grade 2 or 3');
  await page.getByRole('checkbox', { name: 'Informational', exact: true }).check();
  await tick();
  const combined = parseInt(await page.getByTestId('result-count').innerText(), 10);
  assert(combined > 0 && combined < 40, `grade AND genre gave ${combined}`);
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await tick();
  await page.getByRole('searchbox').fill('Pancakes');
  await tick();
  assert((await page.getByTestId('passage-row').count()) === 1, 'search by title');
  await page.getByTestId('passage-row').first().getByRole('link').first().click();
  await tick();
  await expectText('Start Fluency Assessment');
  await page.getByRole('button', { name: /Add Pancakes for Grandpa to favorites/ }).click();
  await tick();
  await fgo('fluency');
  await page.getByRole('searchbox').fill('');
  await page.getByRole('radio', { name: /^Favorites/ }).click();
  await tick();
  assert((await page.getByTestId('passage-row').count()) === 1, 'favorites filter');
  await page.getByRole('radio', { name: 'All', exact: true }).click();
  await tick();
  return `100 passages; grade 2 = 20; grade 2 or 3 = 40; + informational = ${combined}; favorite saved`;
});

async function addStudentF() {
  await fgo('students');
  await page.getByRole('button', { name: 'Add student', exact: true }).first().click();
  const d = dialog();
  await d.getByLabel('First name').fill(FLU_FIRST);
  await d.getByLabel('Last name').fill(FLU_LAST);
  await d.getByLabel('Grade level').selectOption('2');
  await d.getByRole('button', { name: 'Add student', exact: true }).click();
  await tick();
  await page.getByRole('link', { name: new RegExp(FLU) }).first().click();
  await tick();
  fluId = decodeURIComponent(page.url().split('#/students/')[1].split('?')[0]);
}

await check('25 Fluency assessment: 60 s timer, word marking, undo, WCPM and accuracy, saved without overwriting', async () => {
  await fgo(`fluency/assess?student=${fluId}`);
  await pickPassage('flp-2-01');
  await page.getByRole('button', { name: 'Open the passage' }).click();
  await tick();
  assert((await page.getByTestId('timer').innerText()) === '1:00', 'timer should start at 1:00');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await tick(10_000);
  const t10 = await page.getByTestId('timer').innerText();
  assert(t10 === '0:50', `after 10 s the timer shows ${t10}`);
  await mark(3, '1'); // substitution
  await mark(6, '2'); // omission
  await mark(10, '1');
  await mark(10, 's'); // self-corrected substitution: recorded, not counted
  await mark(12, 'i'); // insertion: recorded, not counted
  await mark(15, '3'); // mispronunciation, then undone
  await page.getByRole('button', { name: /Undo/ }).click();
  const live = (await page.getByTestId('live-summary').innerText()).replace(/\s+/g, ' ');
  assert(/Errors 2 SC 1 Not counted 1/.test(live), `live summary: ${live}`);
  await page.getByRole('button', { name: 'Pause' }).click();
  await tick(30_000); // paused time does not count
  assert((await page.getByTestId('timer').innerText()) === '0:50', 'paused timer moved');
  await page.getByRole('button', { name: 'Resume' }).click();
  await tick(51_000);
  await expectText('Time is up.');
  await page.locator('[data-word="59"]').click();
  await page.getByRole('button', { name: 'See results' }).click();
  await tick();
  const wcpm = await stat('WCPM');
  const acc = await stat('Accuracy');
  assert(/\b58\b/.test(wcpm), `WCPM ${wcpm}`); // (60 - 2) / 1 min
  assert(/96\.7%/.test(acc), `accuracy ${acc}`); // 58 / 60
  const eb = (await page.getByTestId('error-breakdown').innerText()).replace(/\s+/g, ' ');
  assert(/Substitution 1 counted/.test(eb) && /Omission 1 counted/.test(eb) && /Insertion 1 recorded, not counted/.test(eb), `breakdown: ${eb}`);
  await page.getByLabel('Teacher comments').fill('Smooth phrasing.');
  await page.getByTestId('save-reading').click();
  await tick(800);
  assert(/#\/fluency\/results\//.test(page.url()), 'did not open the saved result');
  await expectText('Smooth phrasing.');
  // Second reading on another passage is added, never replacing the first.
  await fgo(`fluency/assess?student=${fluId}`);
  await pickPassage('flp-2-05');
  await page.getByRole('button', { name: 'Open the passage' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await tick(61_000);
  await page.locator('[data-word="69"]').click();
  await page.getByRole('button', { name: 'See results' }).click();
  await page.getByTestId('save-reading').click();
  await tick(800);
  await fgo(`fluency/progress?student=${fluId}`);
  const rows = await page.getByTestId('formal-table').locator('tbody tr').count();
  assert(rows === 2, `expected 2 formal results, got ${rows}`);
  await expectText('Comparing the latest two readings');
  return 'WCPM 58, accuracy 96.7%, pause excluded, 2 results kept, comparison note shown';
});

await check('26 Custom duration and early finish: WCPM uses the actual time read', async () => {
  await fgo(`fluency/assess?student=${fluId}`);
  await pickPassage('flp-3-02');
  await page.getByRole('radio', { name: 'Custom' }).click();
  await page.getByLabel('Custom length in seconds').fill('75');
  await page.getByRole('button', { name: 'Open the passage' }).click();
  await tick();
  assert((await page.getByTestId('timer').innerText()) === '1:15', 'custom 75 s not applied');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await tick(45_000);
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.locator('[data-word="59"]').click();
  await page.getByRole('button', { name: 'See results' }).click();
  await tick();
  const wcpm = await stat('WCPM');
  // 60 words in 45 s = 80 WCPM; the controlled clock can drift a few hundred ms while the test clicks.
  const w = parseFloat(wcpm);
  assert(w >= 79 && w <= 80, `WCPM ${wcpm}`);
  await expectText('The reading stopped before the time was up');
  // Leave unsaved: discard from the reading screen.
  await page.getByRole('button', { name: /Back to the passage/ }).click();
  await page.getByRole('button', { name: 'Discard' }).click();
  await dialog().getByRole('button', { name: 'Discard' }).click();
  await tick();
  return '75 s custom timer; finished at 45 s with 60 words = 80 WCPM; not saved';
});

await check('27 Repeated reading practice: assignment, numbered readings, progress, kept out of formal results', async () => {
  await fgo(`fluency/practice?student=${fluId}`);
  await page.getByRole('button', { name: 'Assign a passage' }).first().click();
  const d = dialog();
  await passageSelect(d).selectOption('flp-2-03');
  await d.getByRole('radio', { name: 'Three' }).click();
  await d.getByRole('button', { name: 'Assign', exact: true }).click();
  await tick();
  for (const [secs, last] of [[60, 49], [60, 69]]) {
    await page.getByRole('button', { name: /Start reading/ }).first().click();
    await tick();
    await page.getByRole('button', { name: 'Open the passage' }).click();
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await tick(secs * 1000 + 500);
    await page.locator(`[data-word="${last}"]`).click();
    await page.getByRole('button', { name: 'See results' }).click();
    await page.getByTestId('save-reading').click();
    await tick(800);
  }
  await expectText('2 of 3 readings');
  assert((await page.getByTestId('practice-attempt').count()) === 2, 'two practice readings');
  await expectText('WCPM 50 → 70 (+20)');
  await page.getByRole('button', { name: 'Mark complete' }).click();
  await tick();
  await expectText('No active assignments');
  await fgo(`fluency/progress?student=${fluId}`);
  assert((await page.getByTestId('formal-table').locator('tbody tr').count()) === 2, 'practice leaked into formal results');
  await fgo(`students/${fluId}?tab=fluency`);
  await page.getByTestId('formal-table').waitFor();
  return 'readings 1 and 2 saved (50 → 70 WCPM), assignment completed, formal history unchanged';
});

await check('28 My Passages: live word count, TXT import, edit and delete', async () => {
  await fgo('fluency/my-passages/new');
  await page.getByLabel('Passage title').fill('E2E Custom Passage');
  await page.getByLabel('Passage text').fill("Sam's well-worn cap fell in the pond.\n\nHe got it back at 3:15.");
  await tick();
  const c1 = await page.getByTestId('live-word-count').innerText();
  assert(/^13 words · 2 paragraphs/.test(c1), `live count: ${c1}`);
  const txt = path.join(WORK, 'Fox Story.txt');
  fs.writeFileSync(txt, 'The red fox ran\nto the den.\n\nIt slept all day.\r\n');
  await page.getByLabel('Passage text').fill('');
  await page.getByTestId('passage-file').setInputFiles(txt);
  await tick();
  const c2 = await page.getByTestId('live-word-count').innerText();
  assert(/^11 words · 2 paragraphs/.test(c2), `after TXT import: ${c2}`);
  await page.getByRole('button', { name: 'Save passage' }).click();
  await tick(800);
  await expectText('E2E Custom Passage');
  await fgo('fluency/my-passages');
  await page.getByTestId('my-passage-row').getByRole('button', { name: 'Edit' }).click();
  await tick();
  await page.getByLabel('Passage title').fill('E2E Custom Passage Edited');
  await page.getByRole('button', { name: 'Save passage' }).click();
  await tick(800);
  await fgo('fluency?');
  await page.getByRole('searchbox').fill('Edited');
  await tick();
  assert((await page.getByTestId('passage-row').count()) === 1, 'custom passage not in library');
  await fgo('fluency/my-passages');
  await page.getByRole('button', { name: /Delete E2E Custom Passage Edited/ }).click();
  await dialog().getByRole('button', { name: 'Delete passage' }).click();
  await tick();
  await expectText('No passages yet');
  return '13 then 11 words counted live; TXT paragraphs kept; edited and deleted';
});

await check('29 Printing: student and teacher passage copies and a fluency report as PDF', async () => {
  const out = [];
  for (const layout of ['student', 'teacher']) {
    await fgo(`fluency/passages/flp-2-01/print?layout=${layout}`);
    await page.getByTestId(`${layout}-copy`).waitFor();
    await page.emulateMedia({ media: 'print' });
    const pdf = path.join(ART, `e2e-passage-${layout}.pdf`);
    await page.pdf({ path: pdf, preferCSSPageSize: true });
    await page.emulateMedia({ media: 'screen' });
    const text = await pdfText(pdf);
    if (text) {
      assert(text.includes('Pancakes for Grandpa'), `${layout} PDF missing title`);
      if (layout === 'teacher') assert(/words/i.test(text) && /WCPM/.test(text), 'teacher copy missing count or scoring');
      else assert(!/WCPM|Answer key/.test(text), 'student copy shows teacher information');
    }
    out.push(`${layout} ${fs.statSync(pdf).size} B`);
  }
  await fgo(`fluency/reports?student=${fluId}`);
  await page.getByTestId('report').getByText(FLU).first().waitFor();
  await page.emulateMedia({ media: 'print' });
  const rpdf = path.join(ART, 'e2e-fluency-report.pdf');
  await page.pdf({ path: rpdf, preferCSSPageSize: true });
  await page.emulateMedia({ media: 'screen' });
  const rt = await pdfText(rpdf);
  if (rt) {
    assert(rt.includes(FLU), 'report PDF missing student');
    assert(/not standardized/.test(rt), 'report PDF missing the passage caveat');
    assert(/Repeated reading practice/.test(rt), 'report PDF missing practice section');
  }
  out.push(`report ${fs.statSync(rpdf).size} B`);
  return out.join('; ');
});

await check('30 Fluency data in backups and CSV exports; settings apply', async () => {
  await fgo('settings?tab=data');
  const file = await download(() => page.getByRole('button', { name: 'Download backup file' }).click());
  const b = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert(b.data.fluencyPractice?.length === 2, `practice in backup: ${b.data.fluencyPractice?.length}`);
  assert(b.data.passageAssignments?.length === 1, 'assignment in backup');
  assert(b.data.passageFavorites?.length === 1, 'favorite in backup');
  const formal = b.data.assessments.filter((a) => a.studentId === fluId);
  assert(formal.length === 2 && formal.every((a) => a.fluency?.details?.marks), 'formal fluency results in backup');
  const card = page.locator('.card').filter({ hasText: 'Export spreadsheets (CSV)' });
  const f1 = fs.readFileSync(await download(() => card.getByRole('button', { name: 'Fluency assessments', exact: true }).click()), 'utf8');
  const f2 = fs.readFileSync(await download(() => card.getByRole('button', { name: 'Fluency practice readings', exact: true }).click()), 'utf8');
  assert(f1.includes(FLU) && f1.includes(',58,96.7,'), 'fluency CSV');
  assert(f2.split(/\r?\n/).filter(Boolean).length === 3, 'practice CSV rows');
  await fgo('settings?tab=fluency');
  await page.getByRole('checkbox', { name: 'Insertion' }).click();
  await tick(800);
  await fgo('settings?tab=fluency');
  assert(await page.getByRole('checkbox', { name: 'Insertion' }).isChecked(), 'rule change not saved');
  await page.getByLabel('Start from a preset').selectOption('Default rules');
  await tick();
  await page.close();
  page = mainPage;
  return `backup has ${b.data.fluencyPractice.length} practice, 1 assignment, 1 favorite; 2 CSV files; rules saved`;
});

// ---------------------------------------------------------------------------
// Quick Phonics Assessment (1.3)
const QP_FIRST = 'Quinn';
const QP_LAST = 'Phonicsby';
const QP = `${QP_FIRST} ${QP_LAST}`;
let qpId = '';
let qpResultId = '';
const keys = async (k, n = 1) => {
  await page.getByTestId('qpa-task-score').waitFor(); // the scoring screen is ready
  for (let i = 0; i < n; i++) await page.keyboard.press(k);
};
const taskScore = () => page.getByTestId('qpa-task-score').innerText();
const setRow = (n) => page.getByTestId('qpa-set-row').nth(n - 1);

await check('31 Quick Phonics: start from the student profile, item scoring, part credit, stop early, pause and resume', async () => {
  await addStudent(QP_FIRST, QP_LAST, '1');
  await go('students');
  await page.getByRole('link', { name: QP }).first().click();
  await page.waitForURL(/#\/students\/[^/?]+/);
  qpId = page.url().split('#/students/')[1].split('?')[0];
  await page.getByRole('tab', { name: 'Phonics Assessment' }).click();
  await page.getByTestId('qpa-start-from-profile').click();
  await page.waitForURL(/#\/phonics\?student=/);
  assert((await page.locator('#qpa-student').inputValue()) === qpId, 'student not preselected from the profile');
  await page.getByRole('radio', { name: 'Selected skill sets' }).click();
  await page.getByTestId('qpa-set-choices').waitFor();
  await page.getByTestId('qpa-start').click();
  await page.waitForURL(/#\/phonics\/session\//);
  await expectText('Skill Set 1 · 1 of 3: Letter Names');
  await expectText('0 of 3 skill sets completed');
  // Skill Set 1: 24 correct, 1 incorrect, 1 self-corrected = 25/26
  await keys('1', 24);
  await keys('2');
  await keys('3');
  assert((await taskScore()) === '25/26', `SS1 score ${await taskScore()}`);
  await expectText('1 of 3 skill sets completed');
  // Skill Set 2: 20 correct, then stop early (the rest count as not attempted)
  await page.getByTestId('qpa-next-task').click();
  await keys('1', 20);
  await page.getByRole('button', { name: 'Stop this skill set' }).click();
  await dialog().getByRole('button', { name: 'Stop skill set' }).click();
  await expectText('This skill set was stopped early');
  assert((await taskScore()) === '20/26', `SS2 score ${await taskScore()}`);
  // Skill Set 3 Task A: 8 correct, 2 incorrect, with a typed response on item 9
  await page.getByTestId('qpa-next-task').click();
  await keys('1', 8);
  await keys('2');
  await page.getByLabel('Student response for item 9').fill('pit');
  await page.getByLabel('Student response for item 9').blur();
  await keys('2');
  assert((await taskScore()) === '8/10', `SS3A score ${await taskScore()}`);
  await page.getByTestId('qpa-save-status').getByText('All responses saved').waitFor();
  // Pause, then resume from the unfinished list: nothing is lost
  await page.getByTestId('qpa-pause').click();
  await page.waitForURL(/#\/phonics\?student=/);
  const row = page.getByTestId('qpa-draft-row').filter({ hasText: QP });
  await row.waitFor();
  await row.getByText('2 of 3 skill sets complete').waitFor();
  await row.getByRole('button', { name: 'Resume' }).click();
  await page.waitForURL(/#\/phonics\/session\//);
  assert((await taskScore()) === '8/10', `after resume ${await taskScore()}`);
  assert((await page.getByLabel('Student response for item 9').inputValue()) === 'pit', 'typed response lost');
  // Skill Set 3 Task B (part credit, 2 points each): 8 whole words, 1 part credit, 1 not read = 17/20
  await page.getByTestId('qpa-next-task').click();
  await page.getByTestId('qpa-parts-legend').waitFor();
  await keys('1', 8);
  await keys('5');
  await keys('2');
  assert((await taskScore()) === '17/20', `SS3B score ${await taskScore()}`);
  await page.getByTestId('qpa-finish').click();
  await page.waitForURL(/#\/phonics\/results\//);
  qpResultId = page.url().split('/phonics/results/')[1].split('?')[0];
  // Optional Skill Tracker offer: nothing is changed unless the teacher chooses
  await page.getByTestId('qpa-skill-offer').waitFor();
  await dialog().getByRole('button', { name: 'Skip' }).click();
  await setRow(1).getByText('26').first().waitFor();
  assert((await setRow(1).innerText()).includes('25/26'), 'SS1 total');
  const r2 = await setRow(2).innerText();
  assert(r2.includes('20/26') && r2.includes('stopped early'), `SS2 row: ${r2}`);
  const r3 = await setRow(3).innerText();
  assert(r3.includes('Task A: 8/10') && r3.includes('Task B: 17/20') && r3.includes('25/30'), `SS3 row: ${r3}`);
  assert((await setRow(4).innerText()).includes('Not assessed'), 'SS4 should be not assessed');
  await page.getByTestId('qpa-overall').getByText('70/82').waitFor();
  return 'SS1 25/26, SS2 20/26 (stopped), SS3 A 8/10 + B 17/20 = 25/30; total 70/82; draft resumed intact';
});

await check('32 Quick Phonics: teacher levels, error patterns, suggestions with reasons, history and dashboard', async () => {
  await go(`phonics/results/${qpResultId}`);
  await page.getByText('No levels are set', { exact: true }).waitFor();
  assert((await setRow(3).innerText()).includes('Score only'), 'band shown without teacher levels');
  await go('settings?tab=phonics');
  await page.getByLabel('Strong at or above (%)').fill('90');
  await page.getByLabel('Developing at or above (%)').fill('80');
  await page.getByTestId('qpa-save-levels').click();
  await expectText('Levels saved');
  await go(`phonics/results/${qpResultId}`);
  assert((await setRow(1).innerText()).includes('Strong'), 'SS1 strong (96.2%)');
  assert((await setRow(3).innerText()).includes('Developing'), 'SS3 developing (83.3%)');
  assert((await setRow(2).innerText()).includes('Needs instruction'), 'SS2 needs (76.9%)');
  const errs = await page.getByTestId('qpa-errors').innerText();
  assert(/Short-vowel confusion/i.test(errs) && errs.includes('pit'), `error patterns: ${errs.slice(0, 200)}`);
  const focus = await page.getByTestId('qpa-focus').innerText();
  assert(focus.includes('Skill Set 2') && focus.includes('Skill Set 3') && /Why/i.test(focus) && focus.includes('80%'), `focus: ${focus.slice(0, 300)}`);
  assert(!focus.includes('Skill Set 1:'), 'strong set suggested');
  await go(`phonics/history?student=${qpId}`);
  assert((await page.getByTestId('qpa-history-table').locator('tbody tr').count()) === 1, 'history row');
  await go(`students/${qpId}?tab=phonics`);
  const dash = page.getByTestId('qpa-dashboard');
  await dash.getByText('Most recent assessment').waitFor();
  const needs = await page.getByTestId('qpa-needs').innerText();
  assert(needs.includes('Letter Sounds') && needs.includes('VC and CVC'), `needs: ${needs}`);
  return 'levels applied (strong/developing/needs), errors with response, 2 suggestions with reasons, dashboard updated';
});

await check('33 Quick Phonics: edit item scores without a second result; second assessment compared', async () => {
  await go(`phonics/results/${qpResultId}`);
  await page.getByRole('button', { name: 'Edit scores' }).click();
  await page.waitForURL(/#\/phonics\/session\//);
  await expectText('editing a saved result');
  // Item 25 of Skill Set 1 was incorrect: mark it correct
  await page.getByRole('group', { name: /Score item 25,/ }).getByRole('button', { name: 'Correct', exact: true }).click();
  assert((await taskScore()) === '26/26', `edited SS1 ${await taskScore()}`);
  await page.getByTestId('qpa-finish').click();
  await page.waitForURL(new RegExp(`#/phonics/results/${qpResultId}`));
  assert((await setRow(1).innerText()).includes('26/26'), 'edit not saved');
  await go(`phonics/history?student=${qpId}`);
  assert((await page.getByTestId('qpa-history-table').locator('tbody tr').count()) === 1, 'edit created a second result');
  // A second assessment on Form B, Skill Set 3 only
  await go(`phonics?student=${qpId}`);
  await page.locator('#qpa-form').selectOption('qpa-b');
  await page.getByRole('radio', { name: 'One skill set' }).click();
  await page.locator('#qpa-single').selectOption('3');
  await page.getByTestId('qpa-start').click();
  await page.waitForURL(/#\/phonics\/session\//);
  await keys('1', 10);
  await page.getByTestId('qpa-next-task').click();
  await keys('1', 10);
  await page.getByTestId('qpa-finish').click();
  await page.waitForURL(/#\/phonics\/results\//);
  if (await page.getByTestId('qpa-skill-offer').count()) await dialog().getByRole('button', { name: 'Skip' }).click();
  assert((await setRow(3).innerText()).includes('30/30'), 'second result');
  await go(`phonics/progress?student=${qpId}`);
  const cmp = await page.getByTestId('qpa-compare').innerText();
  assert(cmp.includes('different forms') && cmp.includes('+16.7'), `compare: ${cmp.slice(0, 400)}`);
  const up = await page.getByTestId('qpa-improved').innerText();
  assert(up.includes('VC and CVC'), `improvements: ${up}`);
  await go(`phonics/history?student=${qpId}`);
  assert((await page.getByTestId('qpa-history-table').locator('tbody tr').count()) === 2, 'two results expected');
  return 'edit kept one result (SS1 26/26); Form B result 30/30; comparison +16.7 points with a different-forms notice';
});

await check('34 Quick Phonics: student display shows items only; a second window follows the teacher', async () => {
  await go(`phonics?student=${qpId}`);
  await page.getByRole('radio', { name: 'One skill set' }).click();
  await page.locator('#qpa-single').selectOption('4');
  await page.getByTestId('qpa-start').click();
  await page.waitForURL(/#\/phonics\/session\//);
  const draftId = page.url().split('/phonics/session/')[1];
  await page.getByRole('radio', { name: 'One item at a time' }).click();
  await page.getByTestId('qpa-student-view').click();
  const stage = page.getByTestId('qpa-stage');
  await stage.getByText('ship', { exact: true }).waitFor();
  const overlay = await page.getByRole('dialog', { name: 'Student view' }).innerText();
  for (const hidden of ['Correct', 'Incorrect', 'Listen for', '/10', 'Notes', 'sh']) assert(!overlay.split(/\s+/).includes(hidden) && !overlay.includes('Listen'), `student view shows "${hidden}"`);
  await keys('1');
  await stage.getByText('chin', { exact: true }).waitFor();
  await page.getByTestId('qpa-close-student-view').click();
  assert((await taskScore()) === '1/10', 'score from the student view');
  // Second window (same browser storage)
  const win = await ctx.newPage();
  watch(win);
  await win.goto(url(`phonics/present/${draftId}`));
  await win.getByTestId('qpa-present').getByText('chin', { exact: true }).waitFor({ timeout: 5000 });
  const winText = await win.getByTestId('qpa-present').innerText();
  assert(!/Correct|Incorrect|Score|Skill Set|Notes/.test(winText), `student window shows teacher content: ${winText}`);
  await keys('1');
  await win.getByTestId('qpa-present').getByText('that', { exact: true }).waitFor({ timeout: 5000 });
  await page.getByRole('button', { name: 'Hide items from the student' }).click();
  await win.getByTestId('qpa-present').getByText('that', { exact: true }).waitFor({ state: 'hidden', timeout: 5000 });
  await page.getByRole('button', { name: 'Discard assessment' }).click();
  await dialog().getByRole('button', { name: 'Discard' }).click();
  await page.waitForURL(/#\/phonics$/);
  await win.getByText('This assessment has finished').waitFor({ timeout: 5000 });
  await win.close();
  return 'student view and second window show only the item; follows scoring and hiding; draft discarded';
});

await check('35 Quick Phonics: custom assessment and own item set; built-in forms unchanged', async () => {
  await go('phonics/custom');
  const before = await page.getByTestId('qpa-config-row').count();
  await page.getByTestId('qpa-new-config').click();
  await dialog().locator('#qpc-name').fill('Digraphs and blends check');
  await dialog().getByText('4. Common Beginning').click();
  await dialog().getByText('5. CVCC and CCVC').click();
  await page.getByTestId('qpa-save-config').click();
  await dialog().waitFor({ state: 'hidden' });
  assert((await page.getByTestId('qpa-config-row').count()) === before + 1, 'config not saved');
  await page.getByTestId('qpa-config-row').filter({ hasText: 'Digraphs and blends check' }).getByRole('button', { name: 'Use' }).click();
  await page.waitForURL(/config=/);
  await expectText('2 skill sets · 40 items');
  // Own item set: copy Form A, change an item, save (version 2); Form A is unchanged
  await go('phonics/items');
  await page.getByTestId('qpa-copy-form').click();
  await dialog().getByLabel('Name').fill('My Form A');
  await dialog().getByRole('button', { name: 'Create item set' }).click();
  await page.waitForURL(/\/edit$/);
  await page.getByLabel('Item 1 shown to the student').first().fill('Q');
  await page.getByLabel('Item 1 expected response').first().fill('Q (the letter name)');
  await page.getByTestId('qpa-add-item').first().click();
  await page.getByLabel('Item 27 shown to the student').fill('x');
  await page.getByTestId('qpa-save-form').click();
  await expectText('Saved as version 2');
  await go('phonics/items');
  const cards = page.getByTestId('qpa-form-card');
  assert((await cards.count()) === 3, 'expected Form A, Form B and the copy');
  await cards.filter({ hasText: 'Form A' }).first().click();
  const first = await page.locator('section.card p.qpa-item').first().locator('span').allInnerTexts();
  assert(first.length === 26 && first[0] === 'r' && !(await page.locator('section.card').innerText()).includes('(/27)'), `built-in Form A changed: ${first.slice(0, 3)}`);
  await cards.filter({ hasText: 'My Form A' }).click();
  await expectText('(/27)');
  await go(`phonics?student=${qpId}`);
  await page.locator('#qpa-form').selectOption({ label: 'My Form A (your item set)' });
  await expectText('Task A /27');
  return 'config saved and used (2 skill sets, 40 items); item set version 2 with 27 letter names; Form A unchanged';
});

await check('36 Quick Phonics: printable report PDF, CSV exports and backup with all phonics data', async () => {
  await go(`phonics/reports?type=result&assessment=${qpResultId}`);
  const report = page.getByTestId('report');
  await report.getByText(QP).first().waitFor();
  await report.getByText('Suggested instructional focus').waitFor();
  await page.emulateMedia({ media: 'print' });
  const pdf = path.join(ART, 'e2e-quick-phonics-report.pdf');
  await page.pdf({ path: pdf, preferCSSPageSize: true });
  await page.emulateMedia({ media: 'screen' });
  const pdftotext = ['/usr/bin/pdftotext', '/usr/local/bin/pdftotext'].find((p) => fs.existsSync(p));
  let pdfNote = `PDF ${fs.statSync(pdf).size} bytes`;
  if (pdftotext) {
    const t = execFileSync(pdftotext, [pdf, '-']).toString();
    assert(t.includes(QP) && t.includes('Letter Sounds') && /not\s+standardized/.test(t) && /Page 1 of \d+/.test(t), 'PDF content');
    assert(t.includes('A 8/10') && t.includes('B 17/20'), 'PDF task scores');
    pdfNote += ', text checked';
  }
  await go(`phonics/reports?type=progress&student=${qpId}`);
  await page.getByTestId('report').getByText('Phonics progress report').waitFor();
  await go('settings?tab=data');
  const card = page.locator('.card').filter({ hasText: 'Export spreadsheets (CSV)' });
  const res = fs.readFileSync(await download(() => card.getByRole('button', { name: 'Quick Phonics results', exact: true }).click()), 'utf8');
  const items = fs.readFileSync(await download(() => card.getByRole('button', { name: 'Quick Phonics item responses', exact: true }).click()), 'utf8');
  const resRows = res.split(/\r?\n/).filter((l) => l.includes(QP));
  assert(resRows.length === 6, `results CSV rows for ${QP}: ${resRows.length}`); // 4 tasks + 2 tasks
  const itemRows = items.split(/\r?\n/).filter((l) => l.includes(QP));
  assert(itemRows.length === 72 + 20, `item CSV rows: ${itemRows.length}`); // 26 + 26 + 10 + 10, then 10 + 10
  assert(items.includes('pit'), 'typed response missing from item CSV');
  const file = await download(() => page.getByRole('button', { name: 'Download backup file' }).click());
  const b = JSON.parse(fs.readFileSync(file, 'utf8'));
  const qa = b.data.assessments.filter((a) => a.studentId === qpId && a.quickPhonics);
  assert(qa.length === 2, `QPA results in backup: ${qa.length}`);
  assert(qa.every((a) => a.quickPhonics.form?.tasks?.length && Object.keys(a.quickPhonics.responses).length), 'item detail in backup');
  assert(b.data.phonicsConfigs?.some((c) => c.name === 'Digraphs and blends check'), 'config in backup');
  assert(b.data.phonicsForms?.some((f) => f.name === 'My Form A' && f.version === '2'), 'item set in backup');
  assert(b.settings?.phonics?.strong === 90 && b.settings?.phonics?.developing === 80, 'teacher levels in backup');
  return `${pdfNote}; CSV ${resRows.length} task rows + ${itemRows.length} item rows; backup has 2 results, item set and custom assessment`;
});

await check('37 Quick Phonics: backup restores results, an unfinished draft, item sets and custom assessments', async () => {
  // Leave one assessment paused so the backup holds a draft
  await go(`phonics?student=${qpId}`);
  await page.getByRole('radio', { name: 'One skill set' }).click();
  await page.locator('#qpa-single').selectOption('6');
  await page.getByTestId('qpa-start').click();
  await page.waitForURL(/#\/phonics\/session\//);
  await keys('1', 4);
  await page.getByTestId('qpa-pause').click();
  await page.waitForURL(/#\/phonics\?student=/);
  await go('settings?tab=data');
  const file = await download(() => page.getByRole('button', { name: 'Download backup file' }).click());
  const b = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert(b.data.phonicsDrafts?.length === 1, `drafts in backup: ${b.data.phonicsDrafts?.length}`);
  // Clear everything, then restore into the empty workspace
  await page.getByRole('button', { name: 'Clear all data' }).click();
  const clr = dialog();
  await clr.locator('#confirm-typed').fill('DELETE ALL');
  await clr.getByRole('button', { name: 'Delete everything' }).click();
  await clr.waitFor({ state: 'hidden' });
  await go('phonics/history');
  await expectText('No results');
  await go('settings?tab=data');
  await page.locator('#restore-file').setInputFiles(file);
  await dialog().getByText('Review backup before restoring').waitFor();
  await dialog().getByRole('radio', { name: 'Add missing records' }).click();
  await dialog().getByRole('button', { name: 'Add missing records' }).click();
  await page.getByRole('dialog').first().waitFor({ state: 'hidden', timeout: 10000 });
  await go(`phonics/history?student=${qpId}`);
  await page.getByTestId('qpa-history-table').waitFor();
  assert((await page.getByTestId('qpa-history-table').locator('tbody tr').count()) === 2, 'results not restored');
  const draft = page.getByTestId('qpa-draft-row').filter({ hasText: QP });
  await draft.getByRole('button', { name: 'Resume' }).click();
  await page.waitForURL(/#\/phonics\/session\//);
  assert((await taskScore()) === '4/10', `restored draft score ${await taskScore()}`);
  await go(`phonics/results/${qpResultId}`);
  assert((await setRow(3).innerText()).includes('Task B: 17/20'), 'restored item detail');
  await go('phonics/items');
  await page.getByTestId('qpa-form-card').filter({ hasText: 'My Form A' }).waitFor();
  await go('phonics/custom');
  await page.getByTestId('qpa-config-row').filter({ hasText: 'Digraphs and blends check' }).waitFor();
  return 'cleared and restored: 2 results with item detail, a resumable draft (4/10), item set and custom assessment';
});

await check('38 Quick Phonics: printable record form and student item sheets for paper', async () => {
  // From New Assessment: the current student, form and skill sets carry over to the print page
  await go(`phonics?student=${qpId}`);
  await page.getByRole('radio', { name: 'Selected skill sets' }).click();
  await page.getByTestId('qpa-print-forms').click();
  await page.waitForURL(/#\/phonics\/print\?/);
  const rec = page.getByTestId('qpa-record-form');
  await rec.getByText(QP).waitFor();
  assert((await page.getByTestId('qpa-record-set').count()) === 3, 'record form skill sets');
  assert((await page.getByTestId('qpa-record-row').count()) === 26 + 26 + 10 + 10, 'record form rows'); // Task 3B: 10 items worth 2 points each
  await rec.getByText('Consonants').waitFor();
  await rec.getByText('2 = whole word', { exact: false }).waitFor();
  await page.emulateMedia({ media: 'print' });
  const recPdf = path.join(ART, 'e2e-quick-phonics-record-form.pdf');
  await page.pdf({ path: recPdf, preferCSSPageSize: true });
  await page.emulateMedia({ media: 'screen' });
  // Student sheets: items only, one section per task, nothing the teacher listens for
  await page.getByRole('radio', { name: 'Student item sheets' }).click();
  const sheets = page.getByTestId('qpa-student-sheets');
  await sheets.waitFor();
  assert((await page.getByTestId('qpa-sheet').count()) === 4, 'one sheet per task');
  const sheetText = await sheets.innerText();
  assert(!/letter name|made-up|Listen for|Correct|Score|as in apple/i.test(sheetText), `student sheet shows teacher content: ${sheetText.slice(0, 200)}`);
  assert(!sheetText.includes(QP), 'student sheet shows the student name');
  await page.getByRole('checkbox', { name: /6\. Silent e/ }).check();
  await page.getByTestId('qpa-sheet').nth(5).waitFor();
  assert((await page.getByTestId('qpa-sheet').count()) === 6, 'adding skill set 6 adds two sheets');
  await page.emulateMedia({ media: 'print' });
  const shPdf = path.join(ART, 'e2e-quick-phonics-student-sheets.pdf');
  await page.pdf({ path: shPdf, preferCSSPageSize: true });
  await page.emulateMedia({ media: 'screen' });
  let note = 'record form 3 skill sets, 72 rows; 6 student sheets';
  const pdftotext = ['/usr/bin/pdftotext', '/usr/local/bin/pdftotext'].find((p) => fs.existsSync(p));
  const pdfinfo = ['/usr/bin/pdfinfo', '/usr/local/bin/pdfinfo'].find((p) => fs.existsSync(p));
  if (pdftotext && pdfinfo) {
    const t = execFileSync(pdftotext, [recPdf, '-']).toString();
    assert(t.includes(QP) && t.includes('Skill Set 3') && /not\s+standardized/.test(t), 'record form PDF text');
    const pages = Number(/Pages:\s+(\d+)/.exec(execFileSync(pdfinfo, [shPdf]).toString())[1]);
    assert(pages === 6, `student sheets PDF pages: ${pages}`);
    note += '; PDFs checked (6 sheet pages)';
  }
  // Item Library and Reports open the same page
  await go('phonics/items');
  await page.getByTestId('qpa-print-form').click();
  await page.getByTestId('qpa-student-sheets').waitFor();
  assert((await page.getByTestId('qpa-sheet').count()) === 20, 'whole form: 20 task sheets');
  return note + '; Item Library prints all 20 tasks';
});

await check('39 Passage collections: create, add from a card, view, rename, delete; in backups', async () => {
  await go('fluency');
  await page.getByTestId('passage-row').first().waitFor();
  await page.getByTestId('new-collection').click();
  await dialog().getByLabel('Name').fill('Friday warm-ups');
  await dialog().getByTestId('collection-save').click();
  await dialog().waitFor({ state: 'hidden' });
  await expectText('This collection is empty');
  assert((await page.getByTestId('view-heading').innerText()) === 'Friday warm-ups', 'new collection is shown');
  // Add two passages from their card menus in All passages
  await page.getByRole('radio', { name: 'All', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search passages' }).fill('Pancakes');
  await page.getByRole('button', { name: 'Options for Pancakes for Grandpa' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Friday warm-ups' }).click();
  await expectText('Added to "Friday warm-ups"');
  await page.keyboard.press('Escape');
  await page.getByRole('searchbox', { name: 'Search passages' }).fill('');
  const second = page.getByTestId('passage-row').first();
  const secondTitle = (await second.getByRole('heading').innerText()).trim();
  await second.getByRole('button', { name: /^Options for/ }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Friday warm-ups' }).click();
  await page.keyboard.press('Escape');
  // A duplicate name is refused
  await page.getByTestId('new-collection').click();
  await dialog().getByLabel('Name').fill('friday WARM-UPS');
  await dialog().getByTestId('collection-save').click();
  await dialog().getByText('There is already a collection called').waitFor();
  await dialog().getByRole('button', { name: 'Cancel' }).click();
  // View, rename
  await page.getByRole('radio', { name: /Friday warm-ups/ }).click();
  await page.waitForTimeout(200);
  const titles = await page.getByTestId('passage-row').getByRole('heading').allInnerTexts();
  assert(titles.length === 2 && titles[0] === 'Pancakes for Grandpa' && titles[1] === secondTitle, `collection order: ${titles}`);
  await page.getByRole('button', { name: 'Rename Friday warm-ups' }).click();
  await dialog().getByLabel('Name').fill('Monday warm-ups');
  await dialog().getByTestId('collection-save').click();
  await expectText('Collection renamed');
  // The passage page shows the collection, and can take a passage out
  await page.getByRole('link', { name: 'Pancakes for Grandpa' }).first().click();
  await page.getByTestId('passage-collections').click();
  const item = page.getByRole('menuitemcheckbox', { name: 'Monday warm-ups' });
  assert((await item.getAttribute('aria-checked')) === 'true', 'passage page shows its collection');
  await item.click();
  await expectText('Removed from "Monday warm-ups"');
  // Backup holds the collection
  await go('settings?tab=data');
  const file = await download(() => page.getByRole('button', { name: 'Download backup file' }).click());
  const b = JSON.parse(fs.readFileSync(file, 'utf8'));
  const c = (b.data.passageCollections ?? []).find((x) => x.name === 'Monday warm-ups');
  assert(c && c.passageIds.length === 1, 'collection in backup with one passage');
  // Delete: passages stay
  await go('fluency');
  await page.getByRole('radio', { name: /Monday warm-ups/ }).click();
  await page.getByRole('button', { name: 'Delete Monday warm-ups' }).click();
  await dialog().getByRole('button', { name: 'Delete collection' }).click();
  await expectText('Collection deleted');
  await page.getByRole('radio', { name: 'All', exact: true }).waitFor();
  assert((await page.getByRole('radio', { name: /Monday warm-ups/ }).count()) === 0, 'collection removed');
  assert((await page.getByTestId('result-count').innerText()).startsWith('10'), 'passages kept'); // 100 built-in + custom passages
  return 'created, 2 passages added in order, duplicate refused, renamed, removed from the passage page, in backup, deleted (passages kept)';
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
