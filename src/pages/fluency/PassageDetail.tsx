import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpenText, ChevronDown, Expand, FolderPlus, Minus, Pencil, Plus, Printer, Repeat2, Timer, UserPlus, X } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, Input, KeyValue, Modal, PageHeader, Segmented, Spinner, Textarea, useFieldId } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { useSettings, useUi } from '../../app/context';
import { useStudents } from '../../app/data';
import { db } from '../../lib/db';
import { todayISO } from '../../lib/dates';
import { fullName } from '../../lib/insights';
import { estimatedMinutes, REFERENCE_PACE } from '../../lib/fluency/library';
import { DIFFICULTY_LABEL, GENRE_LABEL, GRADE_LABEL, PHONICS_LABEL, TOPIC_LABEL } from '../../lib/fluency/labels';
import { countPattern } from '../../lib/fluency/patterns';
import { tokenize } from '../../lib/fluency/wordcount';
import { assignPassage, toggleFavorite } from '../../lib/fluency/store';
import type { AssignmentKind, Passage, PassageQuestion } from '../../lib/fluency/types';
import { FavoriteStar, FluencySubnav, PassageBadges, PassageWords } from './parts';
import { useFavorites, usePassage } from './data';
import { CollectionChoices, CollectionNameDialog, PopMenu, useCollections } from './Collections';

export const QUESTION_KIND_LABEL: Record<PassageQuestion['kind'], string> = { mc: 'Multiple choice', tf: 'True or false', short: 'Short answer', open: 'Open response' };

export function FontSizeControl({ size, onChange }: { size: number; onChange: (n: number) => void }) {
  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label="Text size">
      <Button size="sm" variant="ghost" icon={Minus} aria-label="Smaller text" onClick={() => onChange(Math.max(14, size - 2))} />
      <span className="w-12 text-center text-[12.5px] text-muted tabular-nums">{size}px</span>
      <Button size="sm" variant="ghost" icon={Plus} aria-label="Larger text" onClick={() => onChange(Math.min(48, size + 2))} />
    </div>
  );
}

/** Student-facing reading view: only the title and the passage, nothing for the teacher. */
export function ReaderOverlay({ passage, onClose, initialSize }: { passage: Passage; onClose: () => void; initialSize: number }) {
  const [size, setSize] = useState(Math.max(initialSize, 28));
  const tokens = useMemo(() => tokenize(passage.text), [passage.text]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#FCFBF8] text-[#1F2A33]" role="dialog" aria-modal="true" aria-label={`Reading view: ${passage.title}`}>
      <div className="sticky top-0 flex items-center justify-end gap-2 bg-[#FCFBF8]/95 px-4 py-2">
        <FontSizeControl size={size} onChange={setSize} />
        <Button size="sm" icon={X} onClick={onClose} autoFocus>
          Close
        </Button>
      </div>
      <article className="mx-auto max-w-[46rem] px-6 pt-4 pb-24">
        <h1 className="mb-6 font-semibold" style={{ fontSize: size * 1.15 }}>
          {passage.title}
        </h1>
        <PassageWords tokens={tokens} fontSize={size} />
      </article>
    </div>
  );
}

export function AssignDialog({ passage, open, onClose, defaultKind = 'practice', studentId }: { passage: Passage; open: boolean; onClose: () => void; defaultKind?: AssignmentKind; studentId?: string }) {
  const students = useStudents() ?? [];
  const { toast } = useUi();
  const [sid, setSid] = useState(studentId ?? '');
  const [kind, setKind] = useState<AssignmentKind>(defaultKind);
  const [target, setTarget] = useState('3');
  const [custom, setCustom] = useState('4');
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const ids = { s: useFieldId('as'), d: useFieldId('ad'), n: useFieldId('an'), c: useFieldId('ac') };
  const readings = target === 'custom' ? Number(custom) : Number(target);
  const invalid = !sid || (kind === 'practice' && (!Number.isInteger(readings) || readings < 1 || readings > 50));
  const save = async () => {
    await assignPassage({ studentId: sid, passage, kind, targetReadings: readings, assignedDate: date, notes });
    const s = students.find((x) => x.id === sid);
    toast(`Assigned "${passage.title}" to ${s ? fullName(s) : 'the student'}`, 'success');
    onClose();
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Assign to a student"
      description={passage.title}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={invalid}>
            Assign
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Student" htmlFor={ids.s} required>
          <StudentSelect id={ids.s} students={students} value={sid} onChange={setSid} />
        </Field>
        <Field label="Assign for">
          <Segmented
            label="Assign for"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'practice', label: 'Repeated reading practice' },
              { value: 'assessment', label: 'A formal assessment' },
            ]}
          />
        </Field>
        {kind === 'practice' && (
          <Field label="Number of readings" htmlFor={ids.c} hint="Practice readings are kept separate from formal assessment results.">
            <div className="flex flex-wrap items-center gap-2">
              <Segmented
                label="Number of readings"
                value={target}
                onChange={setTarget}
                options={[
                  { value: '1', label: 'One' },
                  { value: '3', label: 'Three' },
                  { value: '5', label: 'Five' },
                  { value: 'custom', label: 'Custom' },
                ]}
              />
              {target === 'custom' && <Input id={ids.c} type="number" min={1} max={50} value={custom} onChange={(e) => setCustom(e.target.value)} className="w-24" aria-label="Custom number of readings" />}
            </div>
          </Field>
        )}
        <Field label="Date assigned" htmlFor={ids.d}>
          <Input id={ids.d} type="date" value={date} onChange={(e) => setDate(e.target.value || todayISO())} />
        </Field>
        <Field label="Notes (optional)" htmlFor={ids.n}>
          <Textarea id={ids.n} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

export function QuestionList({ questions, showAnswers }: { questions: PassageQuestion[]; showAnswers: boolean }) {
  return (
    <ol className="list-decimal space-y-3 pl-5 text-[14px]">
      {questions.map((q) => (
        <li key={q.id}>
          <p className="text-ink">
            {q.prompt} <span className="text-[12px] text-muted">({QUESTION_KIND_LABEL[q.kind]})</span>
          </p>
          {q.kind === 'mc' && (
            <ul className="mt-1 space-y-0.5 text-[13.5px] text-soft">
              {q.options?.map((o, i) => (
                <li key={i}>
                  {String.fromCharCode(65 + i)}. {o}
                  {showAnswers && o === q.answer && <Badge tone="sage" className="ml-2">Answer</Badge>}
                </li>
              ))}
            </ul>
          )}
          {showAnswers && q.kind !== 'mc' && (
            <p className="mt-1 text-[13px] text-muted">
              {q.kind === 'tf' ? `Answer: ${q.answer === 'true' ? 'True' : 'False'}` : q.answer ? `Possible answer: ${q.answer}` : 'Scored by the teacher.'}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}

export function PassageDetail({ id }: { id: string }) {
  const passage = usePassage(id);
  const favorites = useFavorites();
  const { settings, fmt } = useSettings();
  const [size, setSize] = useState(settings.fluency.fontSize);
  const [reader, setReader] = useState(false);
  const [assign, setAssign] = useState(false);
  const collections = useCollections() ?? [];
  const [newCollection, setNewCollection] = useState(false);
  const [answers, setAnswers] = useState(false);
  const [printLayout, setPrintLayout] = useState<'student' | 'teacher'>('student');
  const tokens = useMemo(() => tokenize(passage?.text ?? ''), [passage?.text]);
  const students = useStudents(true);
  const history = useLiveQuery(async () => {
    const [assess, practice] = await Promise.all([db.assessments.filter((a) => a.fluency?.details?.passageId === id).toArray(), db.fluencyPractice.where('passageId').equals(id).toArray()]);
    return { assess, practice };
  }, [id]);

  if (passage === undefined) return <Spinner />;
  if (passage === null)
    return (
      <div className="card">
        <EmptyState icon={BookOpenText} title="Passage not found" action={<Button onClick={() => (location.hash = '#/fluency')}>Back to the library</Button>}>
          It may have been deleted.
        </EmptyState>
      </div>
    );

  const patterns = passage.phonicsFocus.filter((f) => f !== 'general').map((f) => countPattern(tokens.words, f));
  const sname = (sid: string) => {
    const s = students?.find((x) => x.id === sid);
    return s ? fullName(s) : 'Deleted student';
  };
  const byStudent = new Map<string, { formal: number; practice: number; last: string }>();
  for (const a of history?.assess ?? []) {
    const r = byStudent.get(a.studentId) ?? { formal: 0, practice: 0, last: '' };
    r.formal++;
    r.last = a.date > r.last ? a.date : r.last;
    byStudent.set(a.studentId, r);
  }
  for (const a of history?.practice ?? []) {
    const r = byStudent.get(a.studentId) ?? { formal: 0, practice: 0, last: '' };
    r.practice++;
    r.last = a.date > r.last ? a.date : r.last;
    byStudent.set(a.studentId, r);
  }
  const go = (h: string) => (location.hash = h);

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Fluency', href: '#/fluency' }, { label: passage.builtIn ? 'Passage Library' : 'My Passages', href: passage.builtIn ? '#/fluency' : '#/fluency/my-passages' }, { label: passage.title }]}
        title={
          <span className="flex items-center gap-2">
            {passage.title}
            <FavoriteStar on={favorites.has(passage.id)} onToggle={() => void toggleFavorite(passage.id)} title={passage.title} />
          </span>
        }
        actions={
          <>
            <Button variant="primary" icon={Timer} onClick={() => go(`#/fluency/assess?passage=${encodeURIComponent(passage.id)}`)}>
              Start Fluency Assessment
            </Button>
            <Button icon={Repeat2} onClick={() => go(`#/fluency/practice/read?passage=${encodeURIComponent(passage.id)}`)}>
              Start Practice Session
            </Button>
            <Button icon={UserPlus} onClick={() => setAssign(true)}>
              Assign to Student
            </Button>
            <PopMenu
              label="Collections"
              button={({ open, toggle, id }) => (
                <Button icon={FolderPlus} iconRight={ChevronDown} onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} data-testid="passage-collections">
                  Add to collection
                </Button>
              )}
            >
              {(close) => (
                <CollectionChoices
                  passageId={passage.id}
                  collections={collections}
                  onNew={() => {
                    close();
                    setNewCollection(true);
                  }}
                />
              )}
            </PopMenu>
          </>
        }
      />
      <FluencySubnav active={passage.builtIn ? 'library' : 'mine'} />
      <div className="mb-4">
        <PassageBadges p={passage} />
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <Card
          title="Passage"
          actions={
            <>
              <FontSizeControl size={size} onChange={setSize} />
              <Button size="sm" icon={Expand} onClick={() => setReader(true)}>
                Reading view
              </Button>
            </>
          }
        >
          <PassageWords tokens={tokens} fontSize={size} className="max-w-[46rem]" />
        </Card>
        <div className="space-y-5">
          <Card title="Print">
            <div className="space-y-3">
              <Segmented
                label="Print layout"
                value={printLayout}
                onChange={setPrintLayout}
                options={[
                  { value: 'student', label: 'Student copy' },
                  { value: 'teacher', label: 'Teacher copy' },
                ]}
              />
              <p className="text-[12.5px] text-muted">
                {printLayout === 'student' ? 'Large clean text with name and date lines. No scoring information.' : 'Word numbers, word count, a scoring box and the error codes.'}
              </p>
              <Button icon={Printer} onClick={() => go(`#/fluency/passages/${encodeURIComponent(passage.id)}/print?layout=${printLayout}`)}>
                Print Passage
              </Button>
            </div>
          </Card>
          <Card title="Details">
            <KeyValue
              cols={1}
              items={[
                { label: 'Grade recommendation', value: GRADE_LABEL[passage.grade] },
                { label: 'Difficulty', value: `${DIFFICULTY_LABEL[passage.difficulty]} (within the grade)` },
                { label: 'Genre', value: `${GENRE_LABEL[passage.genre]}${passage.style ? ` · ${passage.style}` : ''}` },
                { label: 'Topic', value: TOPIC_LABEL[passage.topic] },
                { label: 'Word count', value: `${passage.wordCount} words` },
                { label: 'Estimated reading time', value: `About ${estimatedMinutes(passage)} min at ${REFERENCE_PACE[passage.grade]} words a minute (a planning guide, not a benchmark)` },
                { label: 'Phonics focus', value: passage.phonicsFocus.map((f) => PHONICS_LABEL[f]).join(', ') || 'None' },
                { label: passage.builtIn ? 'Added' : 'Created', value: `${fmt(passage.created)}${passage.builtIn ? ` · content version ${passage.contentVersion}` : ''}` },
              ]}
            />
            {patterns.length > 0 && (
              <ul className="mt-3 space-y-1 text-[12.5px] text-muted">
                {patterns.map((p) => (
                  <li key={p.focus}>
                    {PHONICS_LABEL[p.focus]}: {p.count} words{p.examples.length ? `, e.g. ${p.examples.slice(0, 5).join(', ')}` : ''}
                  </li>
                ))}
                <li className="text-[11.5px]">Counted by spelling pattern; a few may be exceptions.</li>
              </ul>
            )}
          </Card>
          <Card title="Vocabulary">
            {passage.vocabulary.length ? (
              <div className="flex flex-wrap gap-1.5">
                {passage.vocabulary.map((v) => (
                  <Badge key={v}>{v}</Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">None listed.</p>
            )}
          </Card>
          {!passage.builtIn && (
            <Card title="Teacher notes" actions={<Button size="sm" icon={Pencil} onClick={() => go(`#/fluency/my-passages/${encodeURIComponent(passage.id)}/edit`)}>Edit</Button>}>
              <p className="text-sm whitespace-pre-line text-ink">{passage.teacherNotes || 'No notes.'}</p>
            </Card>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="Comprehension questions" description="Optional. Recorded separately from fluency scores." actions={passage.questions.length ? <Button size="sm" variant="ghost" onClick={() => setAnswers((a) => !a)}>{answers ? 'Hide answers' : 'Show answers'}</Button> : undefined}>
          {passage.questions.length ? <QuestionList questions={passage.questions} showAnswers={answers} /> : <p className="text-sm text-muted">This passage has no questions.</p>}
        </Card>
        <Card title="Student history" description="Students who have read this passage">
          {byStudent.size ? (
            <ul className="divide-y divide-line text-sm" data-testid="passage-history">
              {[...byStudent.entries()].map(([sid, r]) => (
                <li key={sid} className="flex items-center justify-between gap-3 py-2">
                  <a className="font-medium text-heading hover:underline" href={`#/fluency/progress?student=${encodeURIComponent(sid)}&passage=${encodeURIComponent(passage.id)}`}>
                    {sname(sid)}
                  </a>
                  <span className="text-[12.5px] text-muted">
                    {r.formal} assessment{r.formal === 1 ? '' : 's'} · {r.practice} practice reading{r.practice === 1 ? '' : 's'} · last {fmt(r.last)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No student has read this passage yet.</p>
          )}
        </Card>
      </div>
      {reader && <ReaderOverlay passage={passage} initialSize={size} onClose={() => setReader(false)} />}
      <AssignDialog passage={passage} open={assign} onClose={() => setAssign(false)} />
      {newCollection && <CollectionNameDialog addPassageId={passage.id} onClose={() => setNewCollection(false)} />}
    </>
  );
}
