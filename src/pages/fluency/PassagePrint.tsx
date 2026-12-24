import { useEffect, useMemo, useState } from 'react';
import { BookOpenText, MessageSquareText, Printer } from 'lucide-react';
import { Button, Checkbox, EmptyState, Field, Input, Notice, PageHeader, Segmented, Spinner, useFieldId } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { useSettings } from '../../app/context';
import { useStudents } from '../../app/data';
import { navigate, withQuery } from '../../app/router';
import { fullName } from '../../lib/insights';
import { GRADE_LABEL, DIFFICULTY_LABEL } from '../../lib/fluency/labels';
import { ERROR_LABELS, ERROR_SHORT } from '../../lib/fluency/scoring';
import { tokenize, type TokenizedPassage } from '../../lib/fluency/wordcount';
import { ERROR_TYPES, type Passage } from '../../lib/fluency/types';
import { usePassage } from './data';
import { QUESTION_KIND_LABEL } from './PassageDetail';

function Line({ label, value, width = '14rem' }: { label: string; value?: string; width?: string }) {
  return (
    <span className="inline-flex items-end gap-2">
      <span>{label}</span>
      <span className="inline-block border-b border-[#526477] pb-0.5" style={{ minWidth: width }}>
        {value ?? '\u00a0'}
      </span>
    </span>
  );
}

/** Paragraphs with the running word count at the end of each paragraph, and optional word numbers. */
function NumberedText({ tokens, numbers, fontSize, running }: { tokens: TokenizedPassage; numbers: boolean; fontSize: number; running: boolean }) {
  return (
    <div style={{ fontSize }} className="leading-[1.9]">
      {tokens.paragraphs.map((para, pi) => {
        const words = para.filter((t) => t.kind === 'word');
        const end = words.length ? words[words.length - 1].index! + 1 : 0;
        return (
          <div key={pi} className="mb-[0.8em] grid grid-cols-[1fr_auto] gap-4 break-inside-avoid">
            <p>
              {para.map((t, ti) =>
                t.kind === 'space' ? ' ' : t.kind === 'punct' ? <span key={ti}>{t.text}</span> : (
                  <span key={ti}>
                    {numbers && (t.index! + 1) % 10 === 0 ? <sup className="mr-[1px] text-[0.55em] text-[#7B858D]">{t.index! + 1}</sup> : null}
                    {t.text}
                  </span>
                ),
              )}
            </p>
            {running && <span className="pt-[0.2em] text-right text-[0.65em] text-[#526477] tabular-nums">{end}</span>}
          </div>
        );
      })}
    </div>
  );
}

export function StudentCopy({ p, studentName, date, teacher, questions, fontSize }: { p: Passage; studentName: string; date: string; teacher: string; questions: boolean; fontSize: number }) {
  const tokens = useMemo(() => tokenize(p.text), [p.text]);
  return (
    <div data-testid="student-copy">
      <div className="mb-6 flex flex-wrap gap-x-8 gap-y-3 text-[12pt] text-[#263238]">
        <Line label="Name" value={studentName} />
        <Line label="Date" value={date} width="9rem" />
        {teacher && <Line label="Teacher" value={teacher} width="10rem" />}
      </div>
      <h1 className="mb-5 font-semibold text-[#1F2A33] break-after-avoid" style={{ fontSize: fontSize * 1.25 }}>
        {p.title}
      </h1>
      <NumberedText tokens={tokens} numbers={false} fontSize={fontSize} running={false} />
      {questions && p.questions.length > 0 && (
        <section className="mt-8 break-before">
          <h2 className="mb-4 text-[15pt] font-semibold text-[#1F2A33]">Questions: {p.title}</h2>
          <ol className="list-decimal space-y-5 pl-6 text-[13pt]">
            {p.questions.map((q) => (
              <li key={q.id} className="break-inside-avoid">
                <p>{q.prompt}</p>
                {q.kind === 'mc' && (
                  <ul className="mt-1 space-y-1">
                    {q.options?.map((o, i) => (
                      <li key={i}>
                        ○ {String.fromCharCode(65 + i)}. {o}
                      </li>
                    ))}
                  </ul>
                )}
                {q.kind === 'tf' && <p className="mt-1">○ True &nbsp;&nbsp;&nbsp; ○ False</p>}
                {(q.kind === 'short' || q.kind === 'open') && (
                  <div className="mt-2 space-y-5">
                    {Array.from({ length: q.kind === 'open' ? 3 : 2 }, (_, i) => (
                      <div key={i} className="border-b border-[#9AA5AE]">&nbsp;</div>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

export function TeacherCopy({ p, studentName, date, numbers, rulesNote, teacherNotes }: { p: Passage; studentName: string; date: string; numbers: boolean; rulesNote: string; teacherNotes: boolean }) {
  const tokens = useMemo(() => tokenize(p.text), [p.text]);
  return (
    <div data-testid="teacher-copy" className="text-[#263238]">
      <header className="mb-4 border-b-2 border-[#24364B] pb-3">
        <p className="text-[10pt] font-semibold tracking-[0.08em] text-[#526477] uppercase">Teacher copy · oral reading fluency</p>
        <h1 className="mt-1 text-[18pt] font-semibold text-[#24364B]">{p.title}</h1>
        <p className="mt-1 text-[10pt] text-[#526477]">
          {GRADE_LABEL[p.grade]} · {DIFFICULTY_LABEL[p.difficulty]} · <strong>{p.wordCount} words</strong>
        </p>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-[10.5pt]">
          <Line label="Student" value={studentName} />
          <Line label="Date" value={date} width="8rem" />
          <Line label="Time" width="5rem" />
        </div>
      </header>
      <NumberedText tokens={tokens} numbers={numbers} fontSize={13} running />
      <section className="mt-5 break-inside-avoid">
        <table className="w-full border-collapse text-[10pt]">
          <tbody>
            <tr>
              {['Words attempted', 'Errors', 'Self-corrections', 'Words correct', 'Time (seconds)', 'WCPM', 'Accuracy %'].map((h) => (
                <td key={h} className="border border-[#9AA5AE] px-2 pt-1 pb-6 align-top text-[9pt] text-[#526477]">
                  {h}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </section>
      <section className="mt-4 break-inside-avoid text-[9.5pt] leading-relaxed">
        <h2 className="mb-1 text-[11pt] font-semibold text-[#24364B]">Scoring reference</h2>
        <p>
          <strong>Words attempted</strong> = words from the start to the last word reached (bracket it: <strong>]</strong>). The number at the end of each paragraph is the running word count.
          <strong> Words correct</strong> = words attempted − errors. <strong>WCPM</strong> = words correct ÷ (seconds ÷ 60). <strong>Accuracy</strong> = words correct ÷ words attempted × 100.
        </p>
        <p className="mt-1">
          Codes: {ERROR_TYPES.map((t) => `${ERROR_SHORT[t]} ${ERROR_LABELS[t].toLowerCase()}`).join(' · ')} · SC self-correction. {rulesNote}
        </p>
      </section>
      {teacherNotes && p.teacherNotes && (
        <section className="mt-4 break-inside-avoid text-[10pt]">
          <h2 className="mb-1 text-[11pt] font-semibold text-[#24364B]">Teacher notes</h2>
          <p className="whitespace-pre-line">{p.teacherNotes}</p>
        </section>
      )}
      {p.questions.length > 0 && (
        <section className="mt-4 break-inside-avoid text-[10pt]">
          <h2 className="mb-1 text-[11pt] font-semibold text-[#24364B]">Comprehension questions and answer key</h2>
          <ol className="list-decimal space-y-1 pl-5">
            {p.questions.map((q) => (
              <li key={q.id}>
                {q.prompt} <span className="text-[#7B858D]">({QUESTION_KIND_LABEL[q.kind]})</span> — {q.kind === 'tf' ? (q.answer === 'true' ? 'True' : 'False') : q.answer ?? 'teacher scored'}
              </li>
            ))}
          </ol>
        </section>
      )}
      <p className="mt-5 border-t border-[#E4E8E5] pt-2 text-[8.5pt] text-[#7B858D]">
        Original passage from Reading Intervention Manager. Not a standardized or norm-referenced assessment; passages are not equated for difficulty.
      </p>
    </div>
  );
}

export function PassagePrint({ id, query }: { id: string; query: URLSearchParams }) {
  const p = usePassage(id);
  const { settings, fmt } = useSettings();
  const students = useStudents() ?? [];
  const layout = query.get('layout') === 'teacher' ? 'teacher' : 'student';
  const [studentId, setStudentId] = useState('');
  const [date, setDate] = useState('');
  const [questions, setQuestions] = useState(false);
  const [numbers, setNumbers] = useState(true);
  const [notes, setNotes] = useState(true);
  const [size, setSize] = useState(22);
  const ids = { s: useFieldId('ps'), d: useFieldId('pd') };

  useEffect(() => {
    if (!p) return;
    const original = document.title;
    const t = `${p.title} - ${layout === 'teacher' ? 'teacher copy' : 'student copy'}`.replace(/[\\/:*?"<>|]/g, '');
    const before = () => (document.title = t);
    const after = () => (document.title = original);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, [p, layout]);

  if (p === undefined) return <Spinner />;
  if (p === null) return <EmptyState icon={BookOpenText} title="Passage not found">It may have been deleted.</EmptyState>;
  const s = students.find((x) => x.id === studentId);
  const rules = settings.fluency.rules;
  const rulesNote = `Counted as errors (${rules.name}): ${ERROR_TYPES.filter((t) => rules.counted[t])
    .map((t) => ERROR_LABELS[t].toLowerCase())
    .join(', ')}. ${rules.countSelfCorrections ? 'Self-corrections count.' : 'Self-corrections do not count.'}`;

  return (
    <>
      <div className="no-print">
        <PageHeader
          crumbs={[{ label: 'Fluency', href: '#/fluency' }, { label: p.title, href: `#/fluency/passages/${encodeURIComponent(p.id)}` }, { label: 'Print' }]}
          title={`Print: ${p.title}`}
          actions={
            <Button variant="primary" icon={Printer} onClick={() => window.print()}>
              Print or save as PDF
            </Button>
          }
        />
        <div className="card mb-5 p-5">
          <div className="flex flex-wrap items-end gap-4">
            <Field label="Layout">
              <Segmented
                label="Layout"
                value={layout}
                onChange={(v) => navigate(withQuery(`/fluency/passages/${encodeURIComponent(p.id)}/print`, { layout: v }), { replace: true })}
                options={[
                  { value: 'student', label: 'Student copy' },
                  { value: 'teacher', label: 'Teacher copy' },
                ]}
              />
            </Field>
            <Field label="Student (optional)" htmlFor={ids.s}>
              <StudentSelect id={ids.s} students={students} value={studentId} onChange={setStudentId} blankLabel="Leave blank to write by hand" />
            </Field>
            <Field label="Date (optional)" htmlFor={ids.d}>
              <Input id={ids.d} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            {layout === 'student' ? (
              <>
                <Field label="Text size">
                  <Segmented
                    label="Text size"
                    value={String(size)}
                    onChange={(v) => setSize(Number(v))}
                    options={[
                      { value: '18', label: 'Large' },
                      { value: '22', label: 'Larger' },
                      { value: '26', label: 'Largest' },
                    ]}
                  />
                </Field>
                <Checkbox checked={questions} onChange={setQuestions} label="Add the comprehension questions (new page)" disabled={!p.questions.length} />
              </>
            ) : (
              <>
                <Checkbox checked={numbers} onChange={setNumbers} label="Number every tenth word" />
                <Checkbox checked={notes} onChange={setNotes} label="Teacher notes" disabled={!p.teacherNotes} />
              </>
            )}
          </div>
          <div className="mt-4">
            <Notice tone="blue" icon={MessageSquareText}>
              In the print dialog choose <strong>Save as PDF</strong> to create a PDF. Set paper size to Letter and turn off "Headers and footers" under More settings.
            </Notice>
          </div>
        </div>
        <p className="mb-3 text-[12px] font-semibold tracking-wide text-muted uppercase">Print preview</p>
      </div>
      <div className="overflow-x-auto pb-6 print:overflow-visible print:pb-0">
        <article className="report-page mx-auto w-[8.5in] max-w-none bg-white px-[0.6in] py-[0.6in] text-[#263238] shadow-[0_2px_16px_rgba(15,23,32,0.10)] ring-1 ring-[#E4E8E5]" aria-label="Print preview" data-testid="report">
          <div className="report-light">
            {layout === 'student' ? (
              <StudentCopy p={p} studentName={s ? fullName(s) : ''} date={date ? fmt(date) : ''} teacher={settings.report.includeTeacher ? settings.teacherName : ''} questions={questions} fontSize={size} />
            ) : (
              <TeacherCopy p={p} studentName={s ? fullName(s) : ''} date={date ? fmt(date) : ''} numbers={numbers} rulesNote={rulesNote} teacherNotes={notes} />
            )}
          </div>
        </article>
      </div>
    </>
  );
}
