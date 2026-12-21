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
