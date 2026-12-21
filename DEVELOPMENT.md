# Reading Intervention Manager: development notes

This file is for developers. Customers never need Node.js or any build tools. They receive one HTML file and its documents.

## Quick reference

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies (Node 20+; developed on Node 22) |
| `npm run dev` | Vite dev server with hot reload (http://localhost:5173) |
| `npm run typecheck` | `tsc --noEmit` over `src/` and `tests/` |
| `npm test` | Unit and data-layer tests (Vitest + fake-indexeddb) |
| `npm run build` | Single self-contained file at `build/index.html` |
| `npm run e2e [file]` | Browser tests against the built file over `file://` (default `build/index.html`) |
| `npm run package` | typecheck + tests + build, then `scripts/package.mjs` creates `dist/` and the ZIP |

`scripts/package.mjs` and the E2E suite need Chromium through Playwright (`require('playwright')`), plus `zip` and, optionally, `pdftotext` for a PDF text check.

## Architecture

- **Stack**: React 18, TypeScript (strict), Vite, Tailwind CSS v4, Recharts, lucide-react icons, Dexie (IndexedDB). The Inter font is bundled as base64 woff2.
- **Single file**: `vite-plugin-singlefile` inlines every script, stylesheet and font into `build/index.html`, with `removeViteModuleLoader` enabled and `assetsInlineLimit` set very high. The output makes no external requests. `scripts/package.mjs` rejects any build that references a remote resource.
- **Content Security Policy** (in `index.html`): `connect-src 'none'`, `frame-src 'none'`, `object-src 'none'`. Images and fonts load only from `self`, `data:` and `blob:`. This blocks network access even if a future change tried to add it.
- **Routing**: a hash router (`src/app/router.ts`, URLs like `#/students/<id>?tab=skills`). It works on `file://` and survives reloads.
- **Document engines (1.1)**: PDF.js (legacy build) and Tesseract.js run fully offline. `scripts/embedded-assets.mjs` (a Vite plugin) embeds their workers, wasm decoders, PDF standard fonts, the Tesseract core and the English `best_int` traineddata as inert `<script type="text/plain">` / `application/octet-stream` blocks (`id="rim-asset-…"`). `src/lib/importer/engines.ts` turns them into blob URLs at run time. This is why the 1.1 HTML is about 12.7 MB instead of about 1.5 MB.

### Source layout

```
src/
  main.tsx              entry; mounts <Boot/>
  app/
    Boot.tsx            storage start-up: open DB, ask for persistent storage, recovery prompt,
                        storage-error screen, recovery-snapshot scheduling, error boundary
    App.tsx             route table, onboarding gate
    Shell.tsx           sidebar (10 sections), top bar (save status, backup reminder, New menu)
    context.tsx         settings provider (fmt(), scale()), toasts, confirm dialogs
    data.ts             shared live queries (students, templates, skill catalog)
    router.ts           hash router
  lib/                  framework-free logic (all unit-tested)
    types.ts            domain model
    defaults.ts         built-in assessment templates, skill catalog, rating scales, labels
    calc.ts             fluency (WCPM, accuracy), duration parsing, score percentages, goal progress
    dates.ts            ISO date helpers and formatting
    db.ts               Dexie schema, settings/meta storage, change tracking ("last saved")
    repo.ts             every write operation (cascades, in-use guards, history rules)
    backup.ts           backup create/validate/restore (merge|replace, atomic, undo),
                        recovery snapshot, clear all, remove sample data
    insights.ts         dashboard and progress calculations
    sample.ts           five fictional students, with dates relative to today
    exports.ts, csv.ts  CSV exports (BOM, CRLF, formula-injection guard)
  components/           ui.tsx (design system), domain.tsx, charts.tsx
    importer/           Smart Assessment Importer (1.1), framework-free
      types.ts          ImportTemplate, ImportedDetails, review statuses
      engines.ts        PDF.js + Tesseract loaders from embedded blocks; nothing is fetched
      document.ts       PDF / image sources, page-normalized coordinates
      analyze.ts        page-by-page text or OCR, orientation check, progress, cancellation
      layout.ts         lines and answer blanks from text runs or OCR words
      imageprep.ts      contrast, speck removal, skew estimation
      recognize.ts      draft template from a blank assessment (every element has a certainty)
      extract.ts        reads a completed copy: typed text, form fields, handwriting, marks
      grading.ts        pure grading and calculations (no key = teacher scores it)
      skillSets.ts      the 13 phonics skill sets
      store.ts          template library, stored documents, saving results as Assessments
      selftest.ts       "Test document engines"
  pages/                one folder per section; reports/reportDocs.tsx holds the 8 v1.0 printable
                        reports, reports/importedReports.tsx the 6 importer reports;
                        importer/ holds the importer screens (library, template editor, grading review)
docs/                   customer documents (HTML for the PDFs, and TXT templates)
scripts/package.mjs     builds dist/v<version>/
scripts/embedded-assets.mjs  embeds the offline document engines into the HTML
tests/                  Vitest unit and data tests; tests/importer/ runs the real PDF.js and
                        Tesseract in Node (@napi-rs/canvas) against generated PDFs
e2e/                    run-e2e.mjs (E2E suite) and screens.mjs (screenshot helper);
                        e2e/fixtures/ holds synthetic assessment PDFs (fictional content only)
```

The E2E fixture PDFs are regenerated with
`RIM_FIXTURES_OUT=e2e/fixtures npx vitest run tests/importer/fixtures.gen.test.ts`.
"Handwriting" in them is a handwriting-style font, and "scans" are rendered images with noise,
skew and rotation. They are synthetic; no real student work is in the repository.

```
```

### Data model rules

- **Assessments are append-only history.** Each assessment is its own record. Editing changes only that record. Fluency values (WCPM, accuracy) are computed in `repo.saveAssessment`, never trusted from input.
- **Skill statuses are a history.** Each change adds a `SkillRecord`. The current status is the latest by date, then by creation time. Nothing sets "mastered" automatically.
- **Built-in templates and skills live in code**, so they can be improved in later versions without migrations. Only custom templates, benchmarks, skill categories and skills are stored. Hidden built-in skills are kept in settings.
- **Sample records** have `isSample: true`. Removing sample data deletes only flagged records and cleans group memberships.
- **Deleting a student** is allowed only after archiving and cascades to all of that student's records. Templates and skills in use cannot be deleted.
- **Imported results (1.1)** are normal `Assessment` records with an `imported` block (question-level detail and a snapshot of the template). Each import template has a linked `AssessmentTemplate` with id `imp-<templateId>` (one score field per section plus `total`), so history, charts and the v1.0 reports keep working.
- **Importer safety rules** are enforced in code, not only in the UI: a result cannot be finalized while any item is `uncertain`; an OCR read that disagrees with the key is always `uncertain`; auto-accept uses the stricter of the template's and the settings' threshold; no key means the teacher scores it; skill statuses change only when the teacher ticks them.
- **Database version 2** adds `importTemplates` (included in backups) and `importDocuments` (stored source PDFs, never included in backups). Version 1.0 backups still validate and restore.

## Storage strategy (and what was verified)

The requirement was dependable offline storage for a file opened from disk in Chrome or Edge, without assuming that browser storage behaves the same for every `file://` URL.

### Findings

Tested with Playwright's Chromium (headless, Linux) and a **persistent profile**, loading the packaged file over `file://`:

| Check | Result |
| --- | --- |
| `location.origin` | `"file://"` |
| `isSecureContext` | `true` (IndexedDB and the Storage API are available) |
| IndexedDB data after a full browser restart (same profile) | Persisted |
| localStorage data after a restart | Persisted |
| Same data visible after **moving or renaming** the HTML file | Yes. Chromium uses one storage origin for all `file://` pages. |
| `navigator.storage.persist()` | Requested at start-up; `persisted()` reported `false` in headless mode |
| Console errors or blocked inline module script on `file://` | None |

Not verified here: branded Chrome and Edge on Windows and macOS. Chromium's `file://` storage behavior is shared by both, but the release checklist below includes a manual pass on real machines. Firefox uses stricter per-file origin rules for `file://`, and Safari restricts local-file storage, so both are documented as unsupported.

Because every `file://` page shares one origin in Chromium, another local HTML application could in principle read the same IndexedDB database. The database name (`ReadingInterventionManager`) and localStorage key (`rim.recoverySnapshot.v1`) are specific to this application. Customer documentation keeps the wording simple ("records belong to the browser on this computer").

### Design

1. **Primary store: IndexedDB through Dexie.** Every write is a transaction; multi-record operations (cascading deletes, group sessions, restores) run in one transaction, so they apply completely or not at all.
2. **Persistent storage**: `navigator.storage.persist()` is requested on boot to reduce the chance of eviction. Data management shows usage and quota.
3. **Recovery snapshot**: about 2.5 s after any change (`Dexie.on('storagemutated')`), and on `pagehide`, a complete backup JSON is written to localStorage (up to about 4 MB). This gives a second copy in a separate storage area.
4. **Start-up checks** (`Boot.tsx`):
   - If IndexedDB cannot be opened, a storage-error screen explains the problem and offers to download the recovery snapshot. The application never runs in a mode where changes are silently lost.
   - If the database is empty but a snapshot exists, the user is asked whether to restore it.
5. **Backups**: JSON backup files (`formatVersion: 1`, app id, timestamp, settings, all tables). Before import, files are validated for structure, required fields, date formats, duplicate ids and references, and the user sees a summary. Restore modes:
   - *merge* adds only missing ids and never overwrites;
   - *replace* swaps everything in one transaction.

   A pre-restore copy is kept in the database for **Undo last restore**.
6. **User-visible state**: a "Saved on this computer · just now" indicator, the last-backup date, a backup-due reminder (default 7 days), storage usage, and recovery-copy status.

## Printing

Reports render real DOM at 8.5 in wide with print CSS (`src/styles/index.css`):

- `@page { size: letter }` with a `counter(page) of counter(pages)` footer;
- `.no-print` hides the app shell;
- `print-color-adjust: exact`;
- headings use `break-after: avoid`, and rows and cards `break-inside: avoid`;
- dark-theme variables are forced to light colors.

Charts in reports use a fixed width with animation off, so the first print frame is complete. The browser print dialog creates the PDF.

## Release checklist

1. `npm run package`. It stops on any typecheck, test, self-containment, sample-data validation, console-error, network-request or folder-content problem.
2. `npm run e2e dist/v<version>/Reading-Intervention-Manager/ReadingInterventionManager.html`.
3. Manual pass on real **Windows + Chrome**, **Windows + Edge** and **macOS + Chrome**:
   - open by double-click / Open with;
   - complete onboarding with sample data;
   - close the browser fully, reopen, and confirm the data is still there;
   - move the folder, reopen, and confirm the data is still there;
   - print a report to PDF (Letter, page numbers);
   - download a backup, clear all data, then restore it;
   - export a CSV and open it in Excel.
4. Update `docs/CHANGELOG.txt`, the `version` in `package.json` (used for document and ZIP names) and `APP_VERSION` in `src/lib/backup.ts` (shown in the app and written into backups). Keep them the same.
5. Run the E2E suite against the packaged HTML and check the new screenshots in the USER-GUIDE.pdf.
6. Upload `dist/v<version>/Reading-Intervention-Manager-v<version>.zip`. Never rebuild into an earlier version's folder; `scripts/package.mjs` refuses to package 1.0.0, so the 1.0 release in `dist/` stays as shipped.

## Conventions

- Strict TypeScript with `noUnusedLocals` and `noUnusedParameters`.
- All writes go through `src/lib/repo.ts` or `src/lib/backup.ts`, so rules live in one tested place.
- Sample data uses only fictional names and original text.
- No wording may claim standardized or validated assessment, diagnosis, prescribed interventions, or legal compliance.
