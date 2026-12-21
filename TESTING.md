# Testing

This file records what is tested, how to run it, and the results of the latest runs. Nothing is listed as tested unless it was run.

## How to run

```bash
npm run typecheck     # TypeScript, strict
npm test              # unit + data-layer tests (Vitest, fake-indexeddb)
npm run package       # typecheck + tests + build + package checks (see below)
npm run e2e -- dist/v1.1.0/Reading-Intervention-Manager/ReadingInterventionManager.html
```

`npm run e2e` with no argument tests `build/index.html`. The suite copies the file under test to a temporary folder, uses fresh persistent Chromium profiles, writes `e2e/artifacts/e2e-results.json`, and saves a screenshot for any failure. It exits non-zero if any check fails.

## Latest results (2026-12-21, version 1.1.0)

Environment: Linux container, Node 22, Playwright's bundled headless Chromium.

| Suite | Result |
| --- | --- |
| `npm run typecheck` | Clean |
| `npm test` | 9 files, **86 passed**, 1 skipped (the skipped file is the fixture generator, which runs only with `RIM_FIXTURES_OUT`) |
| `npm run package` checks | All passed; HTML 12.7 MB, ZIP 7.44 MB (limit 20 MB) |
| E2E against the **packaged** `dist/v1.1.0/.../ReadingInterventionManager.html` | **24/24 passed**, 69.4 s, 0 external requests, 0 console errors |

Version 1.0.0 results (2026-12-20): 37/37 unit tests, 15/15 E2E checks; those checks are still part of the suite above.

### Unit and data tests (`tests/`)

**calc.test.ts** covers fluency calculations with known values:

| Words attempted | Errors | Time | WCPM | Accuracy |
| --- | --- | --- | --- | --- |
| 50 | 4 | 60 s | 46 | 92% |
| 100 | 10 | 90 s | 60 | |
| 87 | 5 | 75 s | 65.6 | 94.3% |

It also covers:

- **Invalid inputs**: zero, negative and missing time; errors greater than words attempted; negatives; fractions; NaN. Each returns invalid results and never NaN or Infinity.
- **Edge cases**: zero words attempted, and all errors (0 WCPM, 0% accuracy).
- **Helpers**: duration parsing (`1:30`, `90`), rounding, score percentages, goal direction and percent, averages.

**csv-dates.test.ts** covers:

- CSV escaping of commas, quotes and newlines.
- The spreadsheet formula-injection guard, which keeps negative numbers intact.
- BOM and CRLF output.
- Strict ISO date validation, the 4 date formats, date arithmetic, and age and relative time.

**data.test.ts** runs against IndexedDB via fake-indexeddb.

- **Students**
  - Add, edit, archive and restore.
  - Permanent delete cascades to all of that student's records and group memberships.
- **Assessments**
  - Stored fluency is recalculated on save.
  - A second assessment never overwrites the first.
  - Invalid fluency input is stored as null, not NaN.
  - A custom template cannot be deleted while it is in use.
- **Skills and insights**
  - The latest skill status follows date order, and history is kept.
  - Review, goal and progress insights are derived only from recorded data.
  - Weekly session summaries exclude absences.
  - A group session creates one record per student.
- **Backup**
  - Full round trip.
  - Merge adds without overwriting.
  - Replace with undo.
  - Malformed and foreign files are rejected with messages.
  - An orphan warning is raised.
  - A failed restore leaves the existing data untouched (atomic).
- **Sample data**
  - Load and remove leave the user's own records untouched.
  - Sample references are consistent and valid as a backup.

### Importer tests (`tests/importer/`, version 1.1)

These run the **real** PDF.js and Tesseract engines in Node (`@napi-rs/canvas`, local traineddata), against PDFs generated in the test itself. Handwriting is simulated with a handwriting-style font (Patrick Hand); scans are rendered page images with noise, blur, skew and rotation. All content is fictional.

- **analyze / recognize**: text PDFs and scanned PDFs give the expected title, form, sections, question count, kinds, options and printed point values; unprinted points are flagged as assumed; the phonics skill sets are detected from headings; the Date field picks the closest blank on its own line (regression test).
- **extract**: typed answers and PDF form fields are read exactly; handwritten answers on a clean scan are read and auto-graded only when they match the key above the threshold; a mismatch read by OCR is always `uncertain`; blank answers on scans are never scored as wrong without review; a typed mark *beside* a choice is never treated as unanswered (regression test for a silent wrong grade found during development); a poor scan auto-grades nothing wrong; a sideways scan is rotated and read.
- **grading**: multiple choice, true/false, spelling (case and punctuation options, accepted alternatives, never fuzzy), numeric tolerance and fractions, partial credit; no grading without a key, for written responses or oral items; confident OCR matching the key is automatic, mismatches and low confidence are flagged, the review-all setting flags everything; blank-answer rules; teacher actions (correct, accept, mark incorrect, partial, skip, manual score); totals, sections, tasks, exclusions and percentage rounding. Rubric scoring and the "stricter of template and settings threshold" rule have no unit test of their own.
- **store**: template validation, save/duplicate/archive/delete, JSON export/import with new ids, in-use delete refused, results saved as new assessments (never overwrite), adjust scores (recalculated, marked adjusted, refused while uncertain), stored-document delete keeps results, a 1.0 backup without the new tables validates and restores.

### Package checks (`scripts/package.mjs`)

Each check stops the build if it fails:

- The version in package.json matches `APP_VERSION`.
- The build has no remote `src`/`href` and no remote CSS `url()`.
- A CSP with `connect-src 'none'` is present.
- SAMPLE-DATA.json passes the app's own backup validator.
- The packaged app runs through onboarding and 7 screens with **zero console errors** and **zero non-local requests** (these screens provide the user-guide screenshots).
- The folder contains exactly the 7 expected, non-empty files.
- The ZIP is under 20 MB.

### End-to-end checks (`e2e/run-e2e.mjs`), against the packaged file over `file://`

| # | Check |
| --- | --- |
| 01 | First run shows onboarding. "Start with my own students" gives empty states on the dashboard, students, assessments and sessions. |
| 02 | Add a student (first name, last name, grade only), edit, archive, restore. Search finds the student, and a no-match search shows the empty state. |
| 03 | Fluency: 90 words, 4 errors, 1:30 shows **57.3 WCPM and 95.6%**, both live and on the detail page. A phonics score of 20/26 is saved. Both assessments are listed (no overwrite). |
| 04 | Skill Tracker status set to Developing. The history dialog shows it. |
| 05 | Plan with one goal (5 → 15). Progress value 9 is recorded and displayed. |
| 06 | An individual session is logged. A group is created and a group session recorded. |
| 07 | The student report preview contains the student's data. The printed PDF has 3 pages with "Page 1 of N" (checked with pdftotext). |
| 08 | The JSON backup downloads and is valid (app id, format version, the student and assessments). All 6 CSV exports download with data rows. |
| 09 | Malformed and foreign files are rejected with "No changes were made". Replace restore requires typing REPLACE. Clear all requires "DELETE ALL". Restoring into the empty workspace brings the data back. |
| 10 | Data persists after a full browser restart, and when a renamed copy of the HTML file is opened from another folder. |
| 11 | Loading sample data adds 5 fictional students. Removing them keeps the user's own student. |
| 12 | Zero requests other than file:, data:, blob: or about:. No remote assets in the HTML. |
| 13 | Zero console errors or page errors during the whole run. |
| 14 | Tab reaches the sidebar links with a visible focus indicator. Escape closes a dialog. |
| 15 | Importer workflow A: a blank spelling PDF is recognized (6 questions, 2 sections), the teacher enters the answer keys on the review screen, and the template is saved. Nothing is saved before Save. |
| 16 | Workflow B, typed copy: graded; finalizing is impossible until a student is chosen; two typed marks placed beside choices are sent to review, confirmed by the teacher; saved 5/6. |
| 17 | Workflow B, handwriting-style scan: read by OCR in about 3 s; 2 uncertain answers flagged; saving a second result keeps the first (2 results in history); the PDF is kept when asked. |
| 18 | Phonics: skill sets 3 and 4 detected; a sideways scan is rotated and read; the Skill Tracker offer defaults to "no change" and the 17 existing skill statuses are untouched. |
| 19 | Adjust scores on a saved result: 5/8 → 6/8, totals recalculated, marked as adjusted. |
| 20 | Template library: export (contains no student data), delete of an in-use template refused with "Archive instead", import a copy, duplicate. |
| 21 | The six importer reports render from reviewed results. |
| 22 | Settings: "Test document engines" passes inside the packaged file with the network blocked; deleting stored documents removes the kept PDF and keeps the results. |
| 23 | A long read can be cancelled, and no result is created. |

### Manual and visual checks performed

Screenshots of the packaged build were reviewed at 1440 px (all sections), at 820 px tablet width (dashboard, sessions) and in the dark theme (dashboard, student profile, skills).

All 8 report types were rendered to PDF and reviewed page by page. Problems found and fixed during this review:

- Orphaned headings.
- Status color swatches missing in print.
- The default plan selection.
- The user-guide contents numbering.

### Bugs found by the E2E suite and fixed

- A dialog's delayed initial focus could steal focus from a field the user was already typing in.
- Session forms could reset text typed immediately after opening.
- Switching between "new assessment" or "new plan" links kept the previous form.
- Pluralization in group screens.

- (1.1) A typed "X" beside a multiple-choice option was read as unanswered and auto-scored 0 at high confidence. Fixed: marks outside the option areas and extra text on the option line now send the item to review.
- (1.1) A blank typed multiple-choice item was reported as a faint mark (printed letters counted as ink). Fixed by masking printed words.
- (1.1) The phonics Date field picked up the "Score: ____" blank on the next line. Fixed (closest blank on the same line).
- (1.1) After saving a template the importer kept the file, hiding the upload box. Fixed.
- (1.1) "Form Form A" in result headings, and spelling results shown as "Custom". Fixed.

## Not tested (known gaps)

- **Real handwriting.** Handwriting recognition was tested only with a handwriting-style font on synthetic scans, not with real children's handwriting, pencil, phone photos or real scanners. Real accuracy will be lower and will vary; the importer is designed to send doubtful answers to the teacher, and the documents say so.
- Real-world assessment PDFs from publishers. Structure recognition was tested on the synthetic fixtures; unusual layouts will need more correction on the review screen. Image-only (scanned) blank assessments are recognized less reliably than text PDFs.
- On the synthetic phonics scan used for the user-guide screenshot, the copy could not be lined up with the template from printed text ("only 2 printed lines matched"), so the importer shows a "Points to check" warning. The answers were still read correctly because the scan was not shifted; a shifted or scaled scan with few printed lines may put answer areas off, which is what the warning tells the teacher.
- Documents longer than the page limit (default 20) and very large scans were not timed beyond the fixtures.

- Branded **Google Chrome and Microsoft Edge on Windows and macOS**. Only Playwright's Chromium on Linux was used. See the manual release checklist in DEVELOPMENT.md.
- The real browser print dialog. Chromium's `page.pdf` with print media was used instead.
- The recovery-copy prompt after IndexedDB is wiped, and the storage-error screen. Their underlying functions are unit-tested, but the screens were not exercised end to end.
- Dark theme was checked visually only, not by the E2E suite.
- Screen-reader output and automated accessibility audits.
- Chromebooks, Firefox and Safari. Firefox and Safari are documented as unsupported.
- Very large datasets (performance with thousands of records).
