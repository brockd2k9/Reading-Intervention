READING INTERVENTION MANAGER
Version 1.4.0
======================================================================

An offline application for organizing reading intervention records:
students, assessments, phonics skills, intervention plans, session
logs, reading groups, progress monitoring and printable reports.
Version 1.1 added the Assessment Importer. Version 1.2 added a Fluency
Passage Library of 100 original passages with timed oral reading
assessments. Version 1.3 added the Quick Phonics Assessment: an
item-by-item phonics assessment across 13 skill sets with original
items, a student display, drafts, error analysis, progress tracking
and printable reports. Version 1.4 adds a new look, a card-style
Passage Library and passage collections.

For the full guide, open USER-GUIDE.pdf. For a one-page introduction,
open START-HERE.pdf.


WHAT IS IN THIS FOLDER
----------------------------------------------------------------------
  ReadingInterventionManager.html   The application. Open this file.
  START-HERE.pdf                    One-page introduction.
  USER-GUIDE.pdf                    Complete user guide.
  README.txt                        This file.
  PRIVACY-AND-LICENSE.txt           Privacy, license, third-party notices.
  SAMPLE-DATA.json                  Optional sample backup (fictional).
  CHANGELOG.txt                     Version history.


INSTALLING
----------------------------------------------------------------------
There is nothing to install and no account to create.

  1. Unzip the download.
       Windows: right-click the ZIP file > Extract All.
       Mac: double-click the ZIP file.
     Do not open the application from inside the ZIP preview.
  2. Move the extracted folder somewhere permanent, such as Documents.


OPENING THE APPLICATION
----------------------------------------------------------------------
  1. Right-click ReadingInterventionManager.html > Open with >
     Google Chrome or Microsoft Edge. (If one of them is your default
     browser, just double-click the file.)
  2. Bookmark the page (Ctrl + D, or Cmd + D on a Mac).
  3. On first use, choose "Start with my own students" or
     "Explore with sample data". You can skip the welcome tour.


SUPPORTED BROWSERS
----------------------------------------------------------------------
  Supported:     Google Chrome and Microsoft Edge (current versions)
                 on Windows and macOS.
  Not supported: Firefox, Safari and other browsers.
  Not tested:    Chromebooks.


WORKING OFFLINE
----------------------------------------------------------------------
The application is a single self-contained file. It loads nothing from
the internet and works with no connection at all. It never sends your
information anywhere.


ASSESSMENT IMPORTER (NEW IN 1.1)
----------------------------------------------------------------------
Open "Assessment Importer" in the sidebar and drop in a PDF.

  1. A blank assessment: the importer recognizes the title, sections,
     questions, points and answer spaces. Check them beside the page,
     add or correct the answer key, and save the template.
  2. A completed copy: choose the matching template. The importer reads
     the name, date and answers (typed, form fields, scans or
     handwriting) and proposes scores. Review every answer marked
     "Needs review", choose the student, and save.

Good to know:
  - Everything is processed on this computer. Nothing is uploaded.
  - Handwriting recognition is an estimate. Uncertain answers must be
    reviewed before a result can be saved, and the student is always
    chosen by you.
  - Answer keys are never invented: a question without a key is scored
    by you. Written answers are always scored by you.
  - For scans, use 300 dpi, keep pages straight, and scan each student
    as a separate PDF. Up to 20 pages per document are processed by
    default (Settings > Assessment Importer).
  - Uploaded PDFs are not kept unless you choose to keep a copy. Kept
    copies are not included in backups.
  - Use Settings > Assessment Importer > Test document engines to check
    that the PDF reader and text recognition work in your browser.


FLUENCY PASSAGES AND ASSESSMENTS (NEW IN 1.2)
----------------------------------------------------------------------
Open "Fluency" in the sidebar.

  - Passage Library: 100 original passages (K-1: 25, grade 2: 20,
    grade 3: 20, grade 4: 15, grade 5: 10, grade 6: 10) with filters,
    search, favorites, printable student and teacher copies, and
    comprehension questions.
  - Fluency Assessment: choose a student, a passage and a length (30,
    60, 90, 120 seconds or custom). Start the timer, select words to
    mark errors (keys 1-6, S for self-correction, I for insertion),
    then select the last word read. WCPM and accuracy are calculated
    from the time actually read. Check the results and save; earlier
    results are never replaced.
  - Practice Sessions: assign a passage for repeated reading (1, 3, 5
    or a custom number of readings). Practice is kept separate and is
    never mixed into formal progress trends.
  - My Passages: add your own passages by typing, pasting or importing
    a TXT or PDF file. Text read from a scan must be checked before it
    can be saved.
  - Student Fluency Progress and Fluency Reports show charts, history,
    comparisons and printable reports.

Good to know:
  - The passages are original practice and progress-monitoring
    passages. They are NOT standardized, norm-referenced or equated for
    difficulty, and grade labels are guidance, not reading-level
    placements. Results on different passages are not directly
    comparable; the application says so when you compare them.
  - Suggested passages list their reasons and are never assigned
    automatically. WCPM alone never sets a passage level.
  - Scoring rules (which marks count as errors) are in
    Settings > Fluency. Each result keeps the rules it was scored with.
  - No audio is recorded.


PASSAGE LIBRARY AND COLLECTIONS (NEW IN 1.4)
----------------------------------------------------------------------
Version 1.4 gives the application a new look and shows the Passage
Library as cards.

  - Search, choose a grade or genre, select topic tags, or open "More
    filters" for every filter and the sort order.
  - The ••• button on a card adds the passage to favorites or a
    collection, starts a fluency assessment or prints it.
  - Collections are named groups of passages you make. Select "New
    collection", then tick it in a passage's ••• menu (or "Add to
    collection" on the passage page). Choose a collection above the
    cards to see only its passages. Deleting a collection never deletes
    passages or results. Collections are included in backups.


QUICK PHONICS ASSESSMENT (NEW IN 1.3)
----------------------------------------------------------------------
Open "Quick Phonics" in the sidebar, or "Quick phonics assessment" on a
student's profile.

  - New Assessment: choose the student, date, form (A or B, or your own
    item set) and mode (full, one skill set, or selected skill sets or
    a saved custom assessment).
  - Show the items in the Student window (drag it to a second screen)
    or in Full-screen student view. The student sees only the items.
  - Score each item: 1 correct, 2 incorrect, 3 self-corrected, 4 not
    attempted, 5 part credit, 0 clear, arrow keys to move. Add the
    student's response, an error category and a note where useful.
  - Responses are saved as you go. Pause, then resume from Unfinished
    assessments. Finish and save adds a new result; earlier results are
    never replaced.
  - Results, Student Phonics Progress, the student's Phonics Assessment
    tab and Quick Phonics reports show task scores, error patterns,
    suggestions with their reasons, comparisons and history.
  - Item Library and Custom Assessments let you make your own item sets
    and saved skill set choices. Built-in forms are never changed.

Good to know:
  - The items are original to this application. The assessment is
    informal: it is NOT standardized or norm-referenced, and it is not
    identical to or validated against any published assessment. It
    does not diagnose a learning disability.
  - There are no built-in mastery levels. Set your own in
    Settings > Quick Phonics; until then, results show scores and
    percentages only.
  - Suggestions explain why they were made and are never assigned
    automatically. The Skill Tracker changes only if you choose to.
  - If the Student window does not open, allow pop-ups for the file or
    use Full-screen student view.
  - Printable Forms (new in 1.3.1) prints a teacher record form and
    student item sheets to give the assessment on paper. Enter the
    marks afterwards in New Assessment to keep the result.


WHERE YOUR RECORDS ARE KEPT
----------------------------------------------------------------------
Every change is saved automatically inside the browser on this
computer (the browser's IndexedDB database, plus a small recovery copy).

  - Records belong to the BROWSER, not to the application file. Use the
    same browser and browser profile each time. Records saved in Chrome
    do not appear in Edge or on another computer.
  - Moving or renaming the application file does not affect records.
  - Clearing browsing data ("cookies and other site data") ERASES
    records. Private, incognito and guest windows do not keep records.


BACKUPS (PLEASE READ)
----------------------------------------------------------------------
Download a backup at least once a week:

  Settings > Data & backups > Download backup file

The backup is a .json file in your Downloads folder, named like
RIM-Backup-2026-09-15-1530.json. Move it to a safe location approved by
your school. The top bar reminds you when a backup is due.

To restore: Settings > Data & backups > Choose backup file. The file is
checked before anything changes. "Add missing records" never changes
existing records. "Replace all records" asks you to type REPLACE, and
"Undo last restore" puts your previous records back.

To move to a new computer or browser: download a backup, copy this
folder and the backup file to the new computer, open the application
in Chrome or Edge, and restore the backup.

CSV exports of students, assessments, results, session logs, skills,
and plans are also available in Settings > Data & backups.


TROUBLESHOOTING
----------------------------------------------------------------------
My records are missing
  Open the application in the same browser and profile as before, not
  in a private window. If browser data was cleared, the application may
  offer a recovery copy when it opens; otherwise restore your latest
  backup.

"Local storage is not available"
  The browser is blocking storage. Use a normal Chrome or Edge window
  and check that the browser does not block site data or clear it on
  exit. Download the recovery copy if one is offered.

The file opens in the wrong program
  Right-click > Open with > Chrome or Edge.

A blank page appears
  Make sure the folder was extracted from the ZIP and that JavaScript
  is allowed, then open the file in Chrome or Edge again.

Reports print with extra headers or the wrong size
  In the print dialog: More settings > turn off Headers and footers,
  Paper size Letter, Margins Default, turn on Background graphics.
  Choose "Save as PDF" as the destination to create a PDF.

The importer finds the wrong structure or misses questions
  Correct it on the review screen before saving: rename, add, delete
  or reorder sections and questions and change the points. PDFs made
  from a word processor work best; scans of blank forms are read with
  text recognition and need more checking.

Many answers are marked "Needs review" on a scan
  Rescan at 300 dpi in grayscale, keep the page straight and avoid
  shadows. Faint pencil and joined-up handwriting are hard to read;
  correct those answers yourself. Typed or filled-in PDFs are read
  exactly.

Importing a large document is slow
  Text recognition runs on this computer and takes a few seconds per
  scanned page. Close other tabs, import one student per PDF, and use
  Cancel if you need to stop.

A backup will not restore
  Use an unedited Reading Intervention Manager backup (.json). The
  on-screen message explains the problem. Try an earlier backup.

Records disappear when I sign out of a school computer
  Some managed computers clear browser data on sign-out. Restore your
  backup at the start of each session and download a new backup before
  signing out, or ask your IT team.


PRIVACY
----------------------------------------------------------------------
No accounts, no cloud, no analytics, no tracking and no network
connections. All records stay in your browser on your computer.
Imported documents are read on your computer and are not uploaded. Follow
your school or district's policies for student information; the
application makes no claims of compliance with any privacy law or
regulation. See PRIVACY-AND-LICENSE.txt.


LICENSE
----------------------------------------------------------------------
Single-user license: one purchaser may use the application on the
computers they use for their own teaching or intervention work. Do not
share, resell or upload the application. Full terms and third-party
open-source notices are in PRIVACY-AND-LICENSE.txt.

Reading Intervention Manager is a record-keeping tool. It does not
provide standardized or validated assessments, diagnose, or recommend
interventions.
