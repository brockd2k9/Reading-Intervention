import { useMemo, useState, type ReactNode } from 'react';
import { CircleHelp } from 'lucide-react';
import { Card, EmptyState, PageHeader, SearchInput } from '../../components/ui';
import { APP_VERSION } from '../../lib/backup';

interface Topic {
  id: string;
  title: string;
  body: ReactNode;
  text: string; // plain text for search
}

const P = ({ children }: { children: ReactNode }) => <p className="mt-2 text-[13.5px] leading-relaxed text-ink">{children}</p>;
const L = ({ items }: { items: ReactNode[] }) => (
  <ul className="mt-2 list-disc space-y-1 pl-5 text-[13.5px] leading-relaxed text-ink">
    {items.map((i, k) => (
      <li key={k}>{i}</li>
    ))}
  </ul>
);

const SECTIONS: { group: string; topics: Topic[] }[] = [
  {
    group: 'Getting started',
    topics: [
      {
        id: 'start',
        title: 'A typical workflow',
        text: 'add students record baseline assessment create plan goals log sessions update skills monitor progress print reports back up',
        body: (
          <L
            items={[
              'Add your students (Students > Add student). Only a first name and grade are required.',
              'Record a baseline assessment for each student (Assessments > Record assessment).',
              'Create an intervention plan with one or more goals (Intervention Plans > Create plan).',
              'Log sessions as you teach (the New button at the top right, or Session Logs).',
              'Update phonics skill statuses as you observe them (Skill Tracker).',
              'Record goal progress and new assessments regularly, then review Progress monitoring and print reports.',
              'Download a backup file at least once a week (Settings > Data & backups).',
            ]}
          />
        ),
      },
      {
        id: 'sample',
        title: 'Sample data',
        text: 'sample demonstration fictional remove load',
        body: <P>Sample data adds five fictional students with assessments, plans, sessions, groups and skill records. Sample records show an amber "Sample" label and are listed in the banner at the top of the screen. Load or remove them in Settings &gt; Data &amp; backups. Removing sample data never affects your own records.</P>,
      },
    ],
  },
  {
    group: 'Working with records',
    topics: [
      {
        id: 'students',
        title: 'Students: add, edit, archive and delete',
        text: 'student add edit archive restore delete permanently search filter grade sort',
        body: (
          <>
            <P>Use search, the grade filter and sort options on the Students page. Open a student to see their profile with tabs for assessments, skills, plans, sessions and progress.</P>
            <P>Archiving hides a student from everyday lists but keeps all of their records; restore them from the Archived tab. Permanent deletion is only available for archived students, removes all of their records, and asks you to type DELETE to confirm.</P>
          </>
        ),
      },
      {
        id: 'assessments',
        title: 'Assessments and custom assessment types',
        text: 'assessment phonics fluency comprehension general custom fields benchmark compare history',
        body: (
          <>
            <P>Choose an assessment type, the date and a description such as "Benchmark - Fall" or "Progress monitoring", then enter only the results you assessed. Every assessment is saved as a separate record; new results never overwrite older ones.</P>
            <P>Create your own assessment types with custom fields in Settings &gt; Assessments &amp; scoring. Field kinds are: items correct out of items given, a number, a rating on one of your scales, short text and long notes.</P>
            <P>Use "Compare assessments" on the Assessments page to view results from different dates side by side.</P>
            <P>Reading Intervention Manager is a record-keeping tool. It does not provide standardized or validated assessments, and it does not set mastery thresholds. Use the materials and criteria your school has chosen.</P>
          </>
        ),
      },
      {
        id: 'fluency',
        title: 'How fluency is calculated',
        text: 'fluency wcpm words correct per minute accuracy formula calculation time seconds errors',
        body: (
          <>
            <P>Enter the reading time (as minutes:seconds like 1:00, or as seconds), the number of words attempted and the number of errors.</P>
            <L
              items={[
                <>
                  <strong>Words correct per minute (WCPM)</strong> = (words attempted − errors) ÷ (reading time in minutes)
                </>,
                <>
                  <strong>Accuracy</strong> = (words attempted − errors) ÷ words attempted × 100
                </>,
              ]}
            />
            <P>Example: 50 words attempted with 4 errors in 60 seconds gives 46 WCPM and 92% accuracy. Values are rounded to one decimal place. Results cannot be saved when the time is zero or errors exceed words attempted.</P>
            <P>Reading rate is one indicator of reading development. Consider it together with accuracy, expression, comprehension and your own observations.</P>
          </>
        ),
      },
      {
        id: 'benchmarks',
        title: 'Benchmarks and rating labels',
        text: 'benchmark goal reference rating scale labels customize comprehension proficient',
        body: (
          <>
            <P>Benchmarks are your own reference values (for example, a district goal). Add them in Settings &gt; Assessments &amp; scoring. They appear as dashed lines on charts and as references on assessment pages. The application does not supply benchmark values.</P>
            <P>Rating scale labels, such as the comprehension scale (Not demonstrated, Beginning, Developing, Proficient, Advanced), can be renamed in the same place.</P>
          </>
        ),
      },
      {
        id: 'skills',
        title: 'Skill Tracker',
        text: 'skill tracker phonics status mastered needs review history custom skills hide class view',
        body: (
          <>
            <P>Each skill has a status: Not introduced, Introduced, Developing, Practicing, Mastered or Needs review. Every change is saved with a date and optional note, so you can open a skill's history at any time.</P>
            <P>Statuses are always set by you; the application never marks a skill mastered automatically. Use "Manage skills" to add custom skills and categories or to hide skills you do not teach. "Class view" shows all students for one category.</P>
          </>
        ),
      },
      {
        id: 'plans',
        title: 'Intervention plans and goals',
        text: 'plan goal baseline target progress timeline status review print',
        body: <P>A plan records the target skill, baseline, strategy, frequency, duration and how progress will be monitored. Add as many goals as you need, each with an optional numeric baseline and target. Record goal progress from the plan page; the progress bar shows how much of the distance from baseline to target the most recent recorded value covers. The timeline lists the plan start, goal progress, related sessions and upcoming dates.</P>,
      },
      {
        id: 'sessions',
        title: 'Logging sessions quickly',
        text: 'session log quick fast duration performance group attendance weekly monthly summary ctrl enter',
        body: (
          <L
            items={[
              'Press New > Log session from anywhere. Choose the student, tap a duration, enter the skill and activity, and save.',
              'Press Ctrl + Enter (Cmd + Enter on Mac) to save from the keyboard. Your last duration is remembered.',
              'For groups, use "Log group session" to record attendance and performance for every member at once.',
              'Session Logs has weekly and monthly summaries with totals, charts and per-student breakdowns.',
            ]}
          />
        ),
      },
      {
        id: 'groups',
        title: 'Reading groups and schedules',
        text: 'group roster schedule weekly print members',
        body: <P>Create groups with members, target skills, frequency, duration and weekly time slots. Students can belong to more than one group. The Weekly schedule tab shows all group times; print rosters and schedules from the Reports page or the group page.</P>,
      },
      {
        id: 'progress',
        title: 'Progress monitoring',
        text: 'progress monitoring baseline recent chart date range measured rating observation',
        body: <P>Open Students &gt; Progress monitoring, or the Progress tab on a student profile. Results are labeled Measured (counted results such as WCPM or items correct), Teacher rating (your judgement on a scale) or Observation (notes). Baselines are the earliest result in the selected date range. Nothing is estimated: if there is not enough information, the page says so.</P>,
      },
    ],
  },
  {
    group: 'Reports, backups and exports',
    topics: [
      {
        id: 'reports',
        title: 'Printing reports and saving PDFs',
        text: 'report print pdf save letter page numbers preview',
        body: <P>Open Reports, choose the report type, student or group and date range, then click Print. In the print dialog choose your printer, or select "Save as PDF" as the destination to create a PDF file. Reports are laid out for US Letter paper with page numbers and the date generated. For best results, turn off "Headers and footers" in the print dialog's More settings.</P>,
      },
      {
        id: 'backup',
        title: 'Backing up and restoring',
        text: 'backup restore json file download merge replace undo validate',
        body: (
          <>
            <P>Settings &gt; Data &amp; backups &gt; Download backup file saves a .json file containing all of your records and settings. Keep it in a safe location approved by your school.</P>
            <P>To restore, choose "Choose backup file". The file is checked first and you see what it contains. "Add missing records" adds records you do not already have and never changes existing ones. "Replace all records" replaces everything; a copy of your previous records is kept so you can undo once.</P>
          </>
        ),
      },
      {
        id: 'move',
        title: 'Moving to a new computer or browser',
        text: 'new computer browser move transfer copy chrome edge',
        body: <P>Records belong to the browser on this computer, not to the application file. To move them, download a backup, copy the application folder and the backup file to the new computer, open the application in Chrome or Edge, and restore the backup.</P>,
      },
      {
        id: 'csv',
        title: 'CSV exports',
        text: 'csv excel spreadsheet export students assessments sessions log',
        body: <P>Settings &gt; Data &amp; backups offers CSV files for students, assessments, detailed assessment results, the intervention session log, skill status history, and plans and goals. CSV files are for reporting and analysis; use backup files to move or restore records.</P>,
      },
    ],
  },
  {
    group: 'Fluency passages and assessments',
    topics: [
      {
        id: 'fluency-library',
        title: 'The Passage Library',
        text: 'passage library 100 passages grade genre topic phonics difficulty length filter search sort favorites collections tags original',
        body: (
          <>
            <P>Fluency &gt; Passage Library holds 100 original passages written for this application: 25 for kindergarten and grade 1, 20 for grade 2, 20 for grade 3, 15 for grade 4, 10 for grade 5 and 10 for grade 6.</P>
            <P>Filter by grade, genre, topic, phonics focus, difficulty and length. Filters combine: choices inside one group widen the list (grade 2 or grade 3), and different groups narrow it (grade 2 and informational). Search looks at titles, topics, vocabulary and passage text. Use the More filters button for every filter and the sort order, and the tags for topics.</P>
            <P>Collections are named groups of passages you make, such as warm-up reads or a benchmark set. Select New collection, then tick the collection in a passage card's ••• menu or with Add to collection on the passage page. Choose a collection above the cards to see only its passages. Deleting a collection never deletes passages or results. The same menu adds a passage to your favorites.</P>
            <P>Word counts are calculated by the application, not typed in. Grade and difficulty labels are the author's guidance for choosing passages. The passages are not standardized, norm-referenced or equated with each other, and a passage's grade is not a reading-level placement.</P>
          </>
        ),
      },
      {
        id: 'fluency-words',
        title: 'How words are counted',
        text: 'word count counting contractions hyphenated numbers punctuation dash',
        body: (
          <L
            items={[
              'Words are separated by spaces, line breaks and dashes (— – -- …).',
              "A contraction is one word (don't, it's, we'll).",
              'A hyphenated word is one word (well-known, twenty-one).',
              'Numbers count as words (3, 1990, 4:30, 2.5).',
              'Punctuation on its own is not a word, and quotation marks and brackets attached to a word are ignored.',
              'A blank line starts a new paragraph.',
            ]}
          />
        ),
      },
      {
        id: 'fluency-assess',
        title: 'Giving a timed fluency assessment',
        text: 'fluency assessment timer timed reading start pause finish mark errors substitution omission insertion self-correction last word keyboard',
        body: (
          <>
            <P>Open Fluency &gt; Fluency Assessment (or Start Fluency Assessment on a passage). Choose the student, passage, date, length (30, 60, 90 or 120 seconds, or a custom length) and assessment type, then Open the passage.</P>
            <L
              items={[
                'Press Start when the student begins. Pause stops the clock; Finish ends the reading early.',
                'Tap a word to mark it: 1 substitution, 2 omission, 3 mispronunciation, 4 hesitation, 5 teacher-supplied word, 6 repetition, S self-correction, I insertion after the word, L last word read, 0 clear. Undo (Ctrl+Z) steps back.',
                'When time is up, tap the last word the student read, or choose “Read the whole passage”.',
                'Check the results, change the time, date, type or comments if needed, add comprehension answers, then save. Every reading is saved as a new result; earlier results are never replaced.',
              ]}
            />
          </>
        ),
      },
      {
        id: 'fluency-scoring',
        title: 'How WCPM and accuracy are scored',
        text: 'wcpm accuracy scoring rules counted errors self-corrections insertions repetitions elapsed time',
        body: (
          <>
            <L
              items={[
                <>
                  <strong>WCPM</strong> = (words attempted − errors counted) ÷ minutes actually read. A reading stopped early uses the time actually read.
                </>,
                <>
                  <strong>Accuracy</strong> = (words attempted − errors counted) ÷ words attempted × 100.
                </>,
                'Words attempted runs from the first word to the last word read.',
                'By default substitutions, omissions, mispronunciations, hesitations and teacher-supplied words count as errors; insertions, repetitions and self-corrections are recorded but not counted. Change this in Settings > Fluency.',
                'With no time recorded or no words attempted, WCPM and accuracy are left blank rather than calculated.',
              ]}
            />
            <P>Each result keeps the rules it was scored with. Use the same rules for a student over time.</P>
          </>
        ),
      },
      {
        id: 'fluency-practice',
        title: 'Repeated reading practice',
        text: 'practice repeated reading assignment target readings attempts progress mark complete',
        body: (
          <P>Assign a passage for one, three, five or a custom number of readings in Fluency &gt; Practice Sessions. Each practice reading is numbered and timed like an assessment, and the page shows WCPM and accuracy across readings. Practice is labelled as practice and is never included in formal progress trends. Mark the assignment complete when the student is done.</P>
        ),
      },
      {
        id: 'fluency-progress',
        title: 'Student fluency progress and comparisons',
        text: 'student fluency progress chart compare difficulty different passages improvement recommendations suggestions',
        body: (
          <>
            <P>Fluency &gt; Student Fluency Progress (and the Fluency tab on a student's profile) shows the latest and previous results, WCPM and accuracy charts and practice. Filter by date, type, passage and passage grade.</P>
            <P>When two readings use different passages, the application says so: a higher WCPM on an easier or familiar passage does not by itself show improvement.</P>
            <P>Suggested passages on the assessment screen explain their reasons (grade, recent accuracy, Skill Tracker statuses, plans and passages already read). They are suggestions, not placements; choose any passage you prefer.</P>
          </>
        ),
      },
      {
        id: 'fluency-custom',
        title: 'Adding your own passages',
        text: 'my passages custom passage import txt pdf ocr edit delete questions',
        body: (
          <P>Fluency &gt; My Passages &gt; New passage. Type or paste the text (leave a blank line between paragraphs), or import a TXT or PDF file. PDF text is read on this computer; scanned pages are read with text recognition, and you must check the text against the original before saving. The word count updates as you type. Deleting a passage keeps results that used it.</P>
        ),
      },
      {
        id: 'fluency-print',
        title: 'Printing passages and fluency reports',
        text: 'print passage student copy teacher copy scoring sheet word numbers fluency report pdf',
        body: (
          <P>On a passage, choose Print: the student copy has large text and name, date and teacher lines; the teacher copy numbers every tenth word, shows running counts per paragraph and has a scoring box. Fluency &gt; Fluency Reports prints a student fluency report, a single assessment with the marked passage, or a class summary. Choose Save as PDF in the print dialog to make a PDF.</P>
        ),
      },
    ],
  },
  {
    group: 'Quick Phonics Assessment',
    topics: [
      {
        id: 'qpa-overview',
        title: 'What the Quick Phonics Assessment is',
        text: 'quick phonics assessment 13 skill sets letter names sounds cvc digraphs blends silent e r-controlled vowel teams multisyllabic original informal',
        body: (
          <>
            <P>Quick Phonics (in the sidebar, or Phonics Assessment on a student's profile) is an individual, teacher-administered check of 13 phonics skill sets, from letter names and sounds to multisyllabic words. Each skill set has one or two tasks (Task A and Task B) and every item is scored separately.</P>
            <P>The items in Forms A and B were written for this application. The assessment is informal: it is not standardized or norm-referenced, and it is not validated against or identical to any published assessment. Use the results alongside your own observations.</P>
          </>
        ),
      },
      {
        id: 'qpa-give',
        title: 'Giving an assessment',
        text: 'start assessment student form mode full single selected skill sets student display second screen window full screen one item list',
        body: (
          <>
            <P>Choose the student, date, form and mode (full assessment, one skill set, or selected skill sets or a saved custom assessment), then Start assessment.</P>
            <L
              items={[
                'Show the items to the student in the Student window (drag it to a second screen) or in Full-screen student view. The student sees only letters and words: no answers, scores, notes or earlier results.',
                'Choose One item at a time or Whole list for each task. Hide items from the student (B) while you give directions.',
                'Score on the teacher screen. Keys: 1 correct, 2 incorrect, 3 self-corrected, 4 not attempted, 5 part credit (where a task allows it), 0 clear, arrow keys to move. Clicking a score keeps you on the item; the keys move on.',
                'For an incorrect item you can type what the student said, choose an error category and add a note.',
                'Stop this skill set ends a skill set early: items not scored count as not attempted.',
              ]}
            />
          </>
        ),
      },
      {
        id: 'qpa-drafts',
        title: 'Pausing, resuming and finishing',
        text: 'pause resume draft unfinished autosave finish save edit scores',
        body: (
          <P>Every response is saved as you go. Pause returns to the setup page; the assessment is listed under Unfinished assessments (also on the student's Phonics Assessment tab) until you resume it. Finish and save asks you to score or stop any items still unscored. A finished result can be opened and its item scores edited later: the change is saved over that result only when you finish, and earlier results are never replaced.</P>
        ),
      },
      {
        id: 'qpa-scoring',
        title: 'How scores are calculated',
        text: 'score calculation task total combined percent part credit consonants vowels self-correction not attempted',
        body: (
          <L
            items={[
              'Correct and self-corrected items earn the item’s points; incorrect and not-attempted items earn none.',
              'Part-credit items (Skill Set 3, Task B) earn 2 points for the whole word read correctly, 1 point for every sound correct but not blended, and 0 otherwise.',
              'Task scores are kept separately. The skill set score is the sum of its tasks, and the percent is that sum divided by the points available.',
              'Skill Set 2 also reports consonant sounds (out of 21) and vowel sounds (out of 5).',
            ]}
          />
        ),
      },
      {
        id: 'qpa-levels',
        title: 'Levels, error patterns and suggestions',
        text: 'levels mastery thresholds strong developing needs further instruction settings error categories suggestions recommendations reasons fluency passages skill tracker',
        body: (
          <>
            <P>No mastery levels are built in. In Settings &gt; Quick Phonics you can choose your own percentages for “strong” and “developing” (for all skill sets or for individual ones). Until you do, results show scores and percentages only. These are your levels, not standardized benchmarks.</P>
            <P>Error patterns count the error categories you recorded. Suggested instructional focus lists skill sets below your levels (or, without levels, the lowest results), each with the reasons it was suggested, possible next steps and matching passages from the Fluency library. Nothing is assigned automatically and the Skill Tracker changes only if you choose new statuses yourself.</P>
            <P>Error patterns and suggestions describe this assessment's items. They are not a diagnosis.</P>
          </>
        ),
      },
      {
        id: 'qpa-progress',
        title: 'Progress, history and reports',
        text: 'student phonics progress history compare chart report print pdf csv parent conference plan goal',
        body: (
          <P>Student Phonics Progress (and the profile tab) shows the latest and previous result on each skill set, a chart of all 13, improvements, areas needing more instruction, a skill set's history and a side-by-side comparison of two assessments. Results on different forms are marked as using different items. Reports print a single assessment, a progress report suited to parent conferences, or a class summary. Add to plan progress records a skill set's result on an intervention plan goal. Settings &gt; Data &amp; backups exports Quick Phonics results and item responses as CSV.</P>
        ),
      },
      {
        id: 'qpa-print',
        title: 'Printing forms to give the assessment on paper',
        text: 'print paper record form student item sheets pdf print forms offline paper',
        body: (
          <P>Printable Forms (or Print paper forms on New Assessment, or Print in the Item Library) prints a teacher record form and student item sheets for any form and any skill sets. The record form lists every item with what to listen for, boxes for correct, incorrect, self-corrected and not attempted (or the part-credit points), score lines, notes and a summary table. The student sheets show only the items in large type, one task per page. To keep a paper result with the student's records, enter the marks in a new assessment afterwards.</P>
        ),
      },
      {
        id: 'qpa-custom',
        title: 'Your own item sets and custom assessments',
        text: 'item library copy edit custom item set version custom assessment beginning short vowel advanced multisyllabic',
        body: (
          <P>Item Library shows every item in each form. Built-in forms cannot be changed: Copy to a new item set makes an editable copy, where you can change, add, remove and reorder items. Each save counts the version up, and every result keeps a copy of the items it used, so editing or deleting an item set never changes saved results. Custom Assessments saves a choice of skill sets (Beginning, Short Vowel, Advanced and Multisyllabic are built in) for quick, focused checks.</P>
        ),
      },
    ],
  },
  {
    group: 'Assessment Importer',
    topics: [
      {
        id: 'importer-overview',
        title: 'What the Assessment Importer does',
        text: 'importer pdf upload blank completed template grade automatically offline scan handwriting',
        body: (
          <>
            <P>The Assessment Importer reads PDF assessments on this computer. It has two jobs:</P>
            <L
              items={[
                <><strong>Create a template from a blank assessment.</strong> Upload an unanswered PDF. The importer finds the title, sections, questions, maximum scores and answer spaces, and shows them next to the page for you to check and correct before anything is saved.</>,
                <><strong>Grade a completed assessment.</strong> Upload a student's completed copy. The importer reads the name, date, form and answers, grades them with the template's answer key, and shows every answer for review before the result is saved to the student you choose.</>,
              ]}
            />
            <P>Everything happens inside this file in your browser. No PDF, image or answer is sent over the internet.</P>
          </>
        ),
      },
      {
        id: 'importer-recognition',
        title: 'How reliable is the reading of scans and handwriting?',
        text: 'handwriting ocr recognition confidence uncertain review accuracy scan quality',
        body: (
          <>
            <P>PDFs with typed text or filled-in form fields are read exactly. Scanned pages and handwriting are read with text recognition, which is an estimate and is sometimes wrong, especially with faint, crooked or joined-up writing.</P>
            <L
              items={[
                'Each answer read from a scan has a confidence estimate. Only answers above your threshold that match the answer key are graded automatically; everything else is marked "Needs review".',
                'Answers that do not match the key are never marked wrong automatically when they came from a scan, because the mismatch may be a reading error.',
                'You can turn on "Review every answer read from a scan" in Settings > Assessment Importer.',
                'A result cannot be saved while any answer still needs review.',
                'The student is never chosen automatically. The importer suggests names that look like the name on the paper; you pick the student.',
              ]}
            />
            <P>For best results scan at 300 dpi in black and white or grayscale, keep pages straight, and ask students to write answers inside the answer spaces.</P>
          </>
        ),
      },
      {
        id: 'importer-keys',
        title: 'Answer keys, written answers and partial credit',
        text: 'answer key missing rubric written answer partial credit spelling alternative numeric tolerance',
        body: (
          <L
            items={[
              'The importer never invents an answer key. If a question has no key, it is left for you to score.',
              'Spelling is marked exactly. You can list alternative accepted spellings and choose whether capitals and punctuation matter.',
              'Number answers can be exact or allow a tolerance you set.',
              'Written answers are scored by you, using a rubric if the template has one.',
              'Partial credit, how unanswered questions count, and percentage rounding are set in each template\'s scoring rules.',
            ]}
          />
        ),
      },
      {
        id: 'importer-results',
        title: 'Where imported results go',
        text: 'imported result history student assessments reports skill tracker adjust scores forms comparison',
        body: (
          <>
            <P>A saved result is added to the student's assessment history as a new record; it never replaces an earlier result. It appears in Progress monitoring, the dashboard and reports, including the six importer reports under Reports &gt; Imported assessments.</P>
            <P>Skill Tracker statuses are not changed from a score. After saving, you can choose to update a skill status yourself, or skip it. To change a score later, open the result and use "Adjust scores".</P>
            <P>Different forms of an assessment (for example Form A and Form B) are not assumed to be equally difficult. Comparisons show the form for every result.</P>
          </>
        ),
      },
      {
        id: 'importer-privacy',
        title: 'Are uploaded PDFs kept?',
        text: 'pdf stored kept deleted privacy documents backup',
        body: <P>By default an uploaded PDF is discarded after it has been processed, and only the template or the reviewed result is saved. You can choose to keep a copy, either for one document or by default in Settings &gt; Assessment Importer. Kept copies stay in this browser only, are not included in backup files, are deleted with the student or result they belong to, and can all be deleted at once in Settings &gt; Assessment Importer.</P>,
      },
    ],
  },
  {
    group: 'Troubleshooting',
    topics: [
      {
        id: 'missing',
        title: 'My records are missing',
        text: 'missing records disappeared empty lost data different browser profile cleared',
        body: (
          <L
            items={[
              'Make sure you opened the application in the same browser and browser profile you used before (for example Chrome, not Edge).',
              'Private or incognito windows do not keep records. Use a normal window.',
              'If browser data was cleared, the application may offer a recovery copy when it opens. Otherwise restore your most recent backup file.',
            ]}
          />
        ),
      },
      {
        id: 'storage-error',
        title: '"Local storage is not available"',
        text: 'storage error not available private incognito blocked site data',
        body: <P>The browser is blocking local storage. Use a normal (not private) Chrome or Edge window, and check that the browser is not set to block site data or clear it when closed.</P>,
      },
      {
        id: 'print',
        title: 'Reports print with extra headers or wrong size',
        text: 'print headers footers margins paper size letter a4 background graphics',
        body: <P>In the print dialog, open "More settings", turn off "Headers and footers", set Paper size to Letter and Margins to Default, and turn on "Background graphics" for shaded headings.</P>,
      },
    ],
  },
];

export function HelpPage() {
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return SECTIONS;
    return SECTIONS.map((s) => ({ ...s, topics: s.topics.filter((x) => x.title.toLowerCase().includes(t) || x.text.includes(t)) })).filter((s) => s.topics.length);
  }, [q]);

  return (
    <>
      <PageHeader title="Help and user guide" description="How to use each part of Reading Intervention Manager." actions={<SearchInput value={q} onChange={setQ} placeholder="Search help" className="w-64" label="Search help" />} />
      <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Help topics" className="hidden lg:block">
          <div className="sticky top-0 space-y-4">
            {SECTIONS.map((s) => (
              <div key={s.group}>
                <p className="text-[11.5px] font-semibold tracking-wide text-muted uppercase">{s.group}</p>
                <ul className="mt-1.5 space-y-1">
                  {s.topics.map((t) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        className="text-left text-[13px] text-soft hover:text-ink hover:underline"
                        onClick={() => {
                          const el = document.getElementById(`help-${t.id}`) as HTMLDetailsElement | null;
                          if (el) {
                            el.open = true;
                            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }
                        }}
                      >
                        {t.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>
        <div className="space-y-5">
          {filtered.length === 0 && (
            <div className="card">
              <EmptyState icon={CircleHelp} title="No help topics match your search" />
            </div>
          )}
          {filtered.map((s) => (
            <Card key={s.group} title={s.group} bodyClassName="p-0">
              <div className="divide-y divide-line">
                {s.topics.map((t) => (
                  <details key={t.id} id={`help-${t.id}`} className="group px-5 py-3.5" open={!!q.trim()}>
                    <summary className="cursor-pointer list-none text-[14px] font-medium text-heading marker:hidden">
                      <span className="mr-2 inline-block text-muted transition-transform group-open:rotate-90" aria-hidden>
                        ›
                      </span>
                      {t.title}
                    </summary>
                    <div className="pb-1 pl-4">{t.body}</div>
                  </details>
                ))}
              </div>
            </Card>
          ))}
          <p className="text-[12.5px] text-muted">
            Reading Intervention Manager version {APP_VERSION}. Works offline in Google Chrome and Microsoft Edge. See the included USER-GUIDE.pdf for a printable guide.
          </p>
        </div>
      </div>
    </>
  );
}
