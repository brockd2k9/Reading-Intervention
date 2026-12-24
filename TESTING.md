# Testing

This file records what is tested, how to run it, and the results of the latest runs. Nothing is listed as tested unless it was run.

## How to run

```bash
npm run typecheck     # TypeScript, strict
npm test              # unit + data-layer tests (Vitest, fake-indexeddb)
npm run package       # typecheck + tests + build + package checks (see below)
npm run e2e -- dist/v1.2.0/Reading-Intervention-Manager/ReadingInterventionManager.html
RIM_ONLY='^(01|2[4-9]|30) ' node e2e/run-e2e.mjs   # quick local run of selected checks only (releases run all)
```

`npm run e2e` with no argument tests `build/index.html`. The suite copies the file under test to a temporary folder, uses fresh persistent Chromium profiles, writes `e2e/artifacts/e2e-results.json`, and saves a screenshot for any failure. It exits non-zero if any check fails.

## Latest results (2026-12-24, version 1.2.0)

Environment: Linux container, Node 22, Playwright's bundled headless Chromium.

| Suite | Result |
| --- | --- |
| `npm run typecheck` | Clean |
| `npm test` | 13 files passed, 1 skipped; **156 tests passed**, 1 skipped (the skipped file is the fixture generator, which runs only with `RIM_FIXTURES_OUT`) |
| `scripts/check-passages.mts` on all six passage files | 100 passages, **0 problems** |
| `npm run package` checks | All passed; HTML 13.0 MB, ZIP 8.46 MB (limit 20 MB); 15 screenshots taken with 0 console errors and 0 network requests |
| E2E against the **packaged** `dist/v1.2.0/.../ReadingInterventionManager.html` | **31/31 passed**, 97 s, 0 external requests, 0 console errors |
| Release guard | `node scripts/package.mjs` refuses to rebuild 1.0.0, 1.1.0, or a version whose ZIP exists (checked for 1.2.0 after packaging); `git diff` shows the 1.0 and 1.1 release files unchanged |

Earlier results: 1.1.0 (2026-12-21) 86 unit tests and 24/24 E2E checks; 1.0.0 (2026-12-20) 37 unit tests and 15/15 E2E checks. Those checks are all still part of the suites above.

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

### Fluency tests (`tests/fluency/`, version 1.2)

- **wordcount.test.ts** (10): spaces and line breaks, contractions and possessives, hyphenated words, dashes and ellipses, punctuation alone, numbers, paragraphs, display tokens, normalization.
- **scoring.test.ts** (20): words attempted stop at the last word read; WCPM and accuracy for 60 s, custom lengths and early finishes (actual elapsed time); identical results to the 1.0 calculator; zero words, zero time and bad input never divide by zero; errors capped at words attempted; default and configurable error rules; insertions, repetitions and self-corrections recorded but not counted; marks after the last word ignored; undo; the timer with an injected clock (pause, resume, stop at the planned time, finish early, custom lengths); comprehension auto-grading of multiple choice and true/false, teacher scoring and overrides.
- **passages.test.ts** (8): the 25/20/20/15/10/10 distribution; every stored word count equals the word counter's; counts within each grade's range; unique ids and titles; no empty text, title or questions; valid grade, difficulty, genre, topic, phonics and length values; every vocabulary word appears in its passage; valid questions with answers; a near-duplicate check (shared 6-word sequences under 5% for every pair, and no repeated sentence of 7+ words).
- **library.test.ts** (18): filters (OR within a group, AND across groups, source, favorites, other topic), search, sorting; suggestions (grade, accuracy below 90% suggests one grade lower with a reason, WCPM alone never changes the level, phonics from the Skill Tracker and plans, cautions for passages already read); comparability notes; latest change; practice excluded from formal history; 1.0 fluency assessments included; practice grouped by passage; TXT decoding and PDF layout to paragraphs.
- **store.test.ts** (14, fake-indexeddb): a formal save keeps a snapshot (59 WCPM, 98.3%); a second reading never overwrites, edits change only that record; zero-word and zero-time readings; practice kept out of formal history with numbered readings; assignment progress, completion and limits; a formal assignment completes on save; deleting a student removes their practice and assignments; custom passage validation, editing and deletion (results kept, favorite removed); favorites; backup round trip of every fluency table, merge keeps favorites unique; a 1.1 backup restores with fluency defaults; malformed fluency records rejected; sample-data removal; CSV export.

### Passage review (version 1.2)

- `scripts/check-passages.mts` (automated): counts, grade ranges, vocabulary, questions, missing content.
- Originality and accuracy were reviewed by reading all 100 passages (an AI review, not a human editor or a plagiarism service). It found no copied or lightly rewritten published passages. It found factual imprecision in 12 passages, unclear questions in 2, grammar slips in 8, and topic overlaps between grades. All were fixed and 8 passages were replaced; the checker, the count script and the passage tests were run again afterwards.

### Package checks (`scripts/package.mjs`)

Each check stops the build if it fails:

- The version in package.json matches `APP_VERSION`.
- The build has no remote `src`/`href` and no remote CSS `url()`.
- A CSP with `connect-src 'none'` is present.
- SAMPLE-DATA.json passes the app's own backup validator.
- The version is not 1.0.0 or 1.1.0 and no ZIP exists for it yet (released versions are never rebuilt).
- The packaged app runs through onboarding and 15 screens, including six fluency screens, with **zero console errors** and **zero non-local requests** (these screens provide the user-guide screenshots).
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
| 24 | Fluency library shows 100 passages; Grade 2 gives 20, Grade 2 or 3 gives 40, adding Informational narrows the list; title search; a favorite is saved and filtered. |
| 25 | Timed 60 s assessment on a controlled clock: the timer counts down; substitution, omission, a self-corrected error and an insertion are marked and one mark is undone; 30 s of pause are excluded; last word 60 gives **58 WCPM and 96.7%** with the right breakdown; saved; a second reading on another passage keeps both, and the comparison note appears. |
| 26 | Custom 75 s length; finishing at 45 s after 60 words gives **80 WCPM** (actual time); the early-stop note appears; the reading is discarded unsaved. |
| 27 | Practice: assign 3 readings, complete 2 (50 → 70 WCPM), "2 of 3 readings", mark complete; the formal history still has 2 results. |
| 28 | My Passages: the live count shows 13 words in 2 paragraphs; a TXT import gives 11 words in 2 paragraphs; save, edit the title, find it in the library, delete. |
| 29 | Student and teacher copies and a student fluency report printed to PDF; pdftotext confirms the title, the teacher-only content only on the teacher copy, the "not standardized" note and the practice section. |
| 30 | The backup contains the 2 practice readings, the assignment, the favorite and both formal readings with their marks; the two fluency CSVs download with the right values; a scoring-rule change in Settings > Fluency is saved. |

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

- **Passages with real students.** Grade labels, difficulty and length were set by the author and checked only for word counts and ranges. They are not field-tested, standardized or equated, and readability was not measured with students.
- The passage originality review was done by AI reading, not by a plagiarism-detection service or a human editor.
- PDF import into My Passages was tested with text-layer PDFs in unit tests and a TXT file end to end. Scanned PDFs use the 1.1 OCR engine, which was tested in 1.1; scanned passage import was not tested end to end in 1.2.
- The reading timer was tested with a controlled clock. Real-time behavior over long sessions, sleep or a backgrounded tab was not tested.
- Touch input on tablets for word marking was not tested.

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
