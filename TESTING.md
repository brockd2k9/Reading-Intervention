# Testing

This file records what is tested, how to run it, and the results of the latest runs. Nothing is listed as tested unless it was run.

## How to run

```bash
npm run typecheck     # TypeScript, strict
npm test              # unit + data-layer tests (Vitest, fake-indexeddb)
npm run package       # typecheck + tests + build + package checks (see below)
npm run e2e -- dist/Reading-Intervention-Manager/ReadingInterventionManager.html
```

`npm run e2e` with no argument tests `build/index.html`. The suite copies the file under test to a temporary folder, uses fresh persistent Chromium profiles, writes `e2e/artifacts/e2e-results.json`, and saves a screenshot for any failure. It exits non-zero if any check fails.

## Latest results (2026-12-20)

Environment: Linux container, Node 22, Playwright's bundled headless Chromium.

| Suite | Result |
| --- | --- |
| `npm run typecheck` | Clean |
| `npm test` | 3 files, **37/37 passed** |
| `npm run package` checks | All passed (details below); ZIP 1.47 MB |
| E2E against the **packaged** `dist/.../ReadingInterventionManager.html` | **15/15 passed**, 24.6 s |
| E2E against `build/index.html` | 15/15 passed on 7 consecutive runs (one under heavy CPU load), so no flakiness was observed |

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

## Not tested (known gaps)

- Branded **Google Chrome and Microsoft Edge on Windows and macOS**. Only Playwright's Chromium on Linux was used. See the manual release checklist in DEVELOPMENT.md.
- The real browser print dialog. Chromium's `page.pdf` with print media was used instead.
- The recovery-copy prompt after IndexedDB is wiped, and the storage-error screen. Their underlying functions are unit-tested, but the screens were not exercised end to end.
- Dark theme was checked visually only, not by the E2E suite.
- Screen-reader output and automated accessibility audits.
- Chromebooks, Firefox and Safari. Firefox and Safari are documented as unsupported.
- Very large datasets (performance with thousands of records).
