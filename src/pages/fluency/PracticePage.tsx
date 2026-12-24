import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircle2, Pencil, Play, Plus, Repeat2, RotateCcw, Timer, Trash2 } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, Notice, PageHeader, ProgressBar, Segmented, Spinner, Textarea, useFieldId } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { SimpleBarChart } from '../../components/charts';
import { useSettings, useUi } from '../../app/context';
import { useStudents } from '../../app/data';
import { navigate, withQuery } from '../../app/router';
import { db } from '../../lib/db';
import { todayISO } from '../../lib/dates';
import { fullName } from '../../lib/insights';
import { practiceByPassage } from '../../lib/fluency/history';
import { fmtSeconds } from '../../lib/fluency/scoring';
import { assignPassage, assignmentProgress, completeAssignment, deleteAssignment, deletePracticeAttempt, reopenAssignment } from '../../lib/fluency/store';
import type { AssignmentKind, Passage, PracticeAttempt } from '../../lib/fluency/types';
import { lengthClass } from '../../lib/fluency/lengths';
import { FluencySubnav } from './parts';
import { PassagePicker, ReadingSession, draftFromSaved } from './ReadingSession';
import { usePassages } from './data';

function NewAssignment({ open, onClose, studentId }: { open: boolean; onClose: () => void; studentId: string }) {
  const passages = usePassages() ?? [];
  const students = useStudents() ?? [];
  const { toast } = useUi();
  const [sid, setSid] = useState(studentId);
  const [pid, setPid] = useState('');
  const [kind, setKind] = useState<AssignmentKind>('practice');
  const [target, setTarget] = useState('3');
  const [custom, setCustom] = useState('4');
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState('');
  const ids = { s: useFieldId('na'), p: useFieldId('np'), c: useFieldId('nc'), d: useFieldId('nd'), n: useFieldId('nn') };
  const readings = target === 'custom' ? Number(custom) : Number(target);
  const passage = passages.find((p) => p.id === pid);
  const bad = !sid || !passage || (kind === 'practice' && (!Number.isInteger(readings) || readings < 1 || readings > 50));
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Assign a passage"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={bad}
            onClick={async () => {
              await assignPassage({ studentId: sid, passage: passage!, kind, targetReadings: readings, assignedDate: date, notes });
              toast('Passage assigned', 'success');
              navigate(withQuery('/fluency/practice', { student: sid }), { replace: true });
              onClose();
            }}
          >
            Assign
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Student" htmlFor={ids.s} required>
          <StudentSelect id={ids.s} students={students} value={sid} onChange={setSid} />
        </Field>
        <Field label="Passage" htmlFor={ids.p} required>
          <PassagePicker id={ids.p} passages={passages} value={pid} onChange={setPid} />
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
          <Field label="Number of readings" htmlFor={ids.c}>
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
              {target === 'custom' && <Input id={ids.c} type="number" min={1} max={50} className="w-24" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Custom number of readings" />}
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

function AttemptEditor({ attempt, passages, onDone }: { attempt: PracticeAttempt; passages: Passage[]; onDone: () => void }) {
  const live = passages.find((p) => p.id === attempt.passageId);
  const snapshot: Passage = live ?? {
    id: attempt.passageId,
    title: attempt.passageTitle,
    text: attempt.passageText,
    grade: '2',
    difficulty: 'developing',
    genre: 'fiction',
    topic: 'everyday',
    phonicsFocus: [],
    vocabulary: [],
    questions: [],
    wordCount: attempt.score.totalWords,
    builtIn: true,
    created: attempt.date,
    contentVersion: 1,
    length: lengthClass('2', attempt.score.totalWords),
  };
  return (
    <div>
      <Button className="mb-3" onClick={onDone}>
        Back to practice sessions
      </Button>
      <ReadingSession
        mode="practice"
        initial={draftFromSaved(
          'practice',
          {
            id: attempt.id,
            studentId: attempt.studentId,
            date: attempt.date,
            passageId: attempt.passageId,
            passageText: attempt.passageText,
            plannedSeconds: attempt.plannedSeconds,
            elapsed: attempt.elapsedSeconds,
            lastWordIndex: attempt.lastWordIndex,
            marks: attempt.marks,
            rules: attempt.rules,
            notes: attempt.notes,
          },
          snapshot,
        )}
      />
    </div>
  );
}

export function PracticePage({ query }: { query: URLSearchParams }) {
  const students = useStudents(true);
  const passages = usePassages();
  const { fmt } = useSettings();
  const { confirm, toast } = useUi();
  const studentId = query.get('student') ?? '';
  const passageFilter = query.get('passage') ?? '';
  const [assignOpen, setAssignOpen] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<PracticeAttempt | null>(null);
  const data = useLiveQuery(async () => {
    const [assignments, attempts] = await Promise.all([db.passageAssignments.toArray(), db.fluencyPractice.toArray()]);
    return { assignments, attempts };
  }, []);
  const ids = { s: useFieldId('pp') };
  // Saving an edited reading returns here with a new query: close the editor.
  const qs = query.toString();
  useEffect(() => setEditing(null), [qs]);
  const sname = (id: string) => {
    const s = students?.find((x) => x.id === id);
    return s ? fullName(s) : 'Deleted student';
  };
  const mine = useMemo(() => (data ? data.attempts.filter((a) => a.studentId === studentId) : []), [data, studentId]);
  const groups = useMemo(() => practiceByPassage(mine).sort((a, b) => (a.passageId === passageFilter ? -1 : b.passageId === passageFilter ? 1 : b.last.date.localeCompare(a.last.date))), [mine, passageFilter]);

  if (!data || !students || !passages) return <Spinner />;
  if (editing) return <AttemptEditor attempt={editing} passages={passages} onDone={() => setEditing(null)} />;

  const list = data.assignments.filter((a) => !studentId || a.studentId === studentId).sort((a, b) => b.assignedDate.localeCompare(a.assignedDate));
  const active = list.filter((a) => a.status === 'active');
  const done = list.filter((a) => a.status === 'complete');
  const activeStudents = students.filter((s) => s.status === 'active' || s.id === studentId);

  const row = (a: (typeof list)[number]) => {
    const pr = assignmentProgress(a, data.attempts);
    const formalDone = a.kind === 'assessment' && a.status === 'complete';
    return (
      <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3" data-testid="assignment-row">
        <div className="min-w-[220px] flex-1">
          <p className="text-[14px] font-medium text-heading">
            {sname(a.studentId)} · <a className="hover:underline" href={`#/fluency/passages/${encodeURIComponent(a.passageId)}`}>{a.passageTitle}</a>
          </p>
          <p className="text-[12.5px] text-muted">
            {a.kind === 'practice' ? 'Repeated reading' : 'Formal assessment'} · assigned {fmt(a.assignedDate)}
            {a.completedDate ? ` · completed ${fmt(a.completedDate)}` : ''}
            {a.notes ? ` · ${a.notes}` : ''}
          </p>
        </div>
        {a.kind === 'practice' ? (
          <div className="w-48">
            <ProgressBar value={Math.min(100, (pr.done / pr.target) * 100)} label={`${pr.done} of ${pr.target} readings`} />
            <p className="mt-0.5 text-[12px] text-muted">
              {pr.done} of {pr.target} readings{pr.reached && a.status === 'active' ? ' · target reached' : ''}
            </p>
          </div>
        ) : (
          <Badge tone={formalDone ? 'sage' : 'blue'}>{formalDone ? 'Assessed' : 'To assess'}</Badge>
        )}
        <div className="flex flex-wrap gap-1.5">
          {a.status === 'active' && (
            <Button size="sm" variant="primary" icon={a.kind === 'practice' ? Play : Timer} onClick={() => navigate(a.kind === 'practice' ? `/fluency/practice/read?assignment=${a.id}` : `/fluency/assess?assignment=${a.id}`)}>
              {a.kind === 'practice' ? `Start reading ${pr.done + 1}` : 'Start assessment'}
            </Button>
          )}
          {a.status === 'active' ? (
            <Button size="sm" icon={CheckCircle2} onClick={() => completeAssignment(a.id, todayISO())}>
              Mark complete
            </Button>
          ) : (
            <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => reopenAssignment(a.id)}>
              Reopen
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            icon={Trash2}
            aria-label="Delete assignment"
            onClick={async () => {
              if (await confirm({ title: 'Delete this assignment?', message: 'Practice readings already saved are kept.', confirmLabel: 'Delete', tone: 'danger' })) await deleteAssignment(a.id);
            }}
          />
        </div>
      </li>
    );
  };

  return (
    <>
      <PageHeader
        title="Practice Sessions"
        description="Repeated reading practice. Practice readings are labelled as practice and are never mixed into formal progress-monitoring trends."
        actions={
          <>
            <Button icon={Repeat2} onClick={() => navigate(withQuery('/fluency/practice/read', { student: studentId || undefined }))}>
              Practice without an assignment
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => setAssignOpen(true)}>
              Assign a passage
            </Button>
          </>
        }
      />
      <FluencySubnav active="practice" />
      <div className="mb-4 max-w-sm">
        <Field label="Student" htmlFor={ids.s}>
          <StudentSelect id={ids.s} students={activeStudents} value={studentId} onChange={(v) => navigate(withQuery('/fluency/practice', { student: v || undefined }), { replace: true })} blankLabel="All students" />
        </Field>
      </div>
      <div className="space-y-5">
        <Card title="Assignments" description={`${active.length} active`} bodyClassName="p-0">
          {active.length ? (
            <ul className="divide-y divide-line">{active.map(row)}</ul>
          ) : (
            <EmptyState icon={Repeat2} title="No active assignments" compact action={<Button icon={Plus} onClick={() => setAssignOpen(true)}>Assign a passage</Button>}>
              Assign a passage for repeated reading or for a formal assessment.
            </EmptyState>
          )}
          {done.length > 0 && (
            <div className="border-t border-line px-5 py-3">
              <Button size="sm" variant="ghost" onClick={() => setShowDone((s) => !s)} aria-expanded={showDone}>
                {showDone ? 'Hide' : 'Show'} {done.length} completed
              </Button>
            </div>
          )}
          {showDone && <ul className="divide-y divide-line border-t border-line">{done.map(row)}</ul>}
        </Card>

        {studentId ? (
          <Card title={`Practice history: ${sname(studentId)}`} description="Practice readings only. Formal assessments are on the Student Fluency Progress page.">
            {groups.length === 0 ? (
              <p className="text-sm text-muted">No practice readings yet.</p>
            ) : (
              <div className="space-y-8">
                {groups.map((g) => (
                  <section key={g.passageId} data-testid="practice-group">
                    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-[15px] font-semibold text-heading">{g.passageTitle}</h3>
                      <p className="text-[13px] text-muted">
                        {g.attempts.length} reading{g.attempts.length === 1 ? '' : 's'}
                        {g.wcpmChange !== null && (
                          <>
                            {' '}
                            · WCPM {g.first.score.wcpm} → {g.last.score.wcpm} ({g.wcpmChange >= 0 ? '+' : ''}
                            {g.wcpmChange}) from the first to the latest reading
                          </>
                        )}
                      </p>
                    </div>
                    {g.attempts.length > 1 && (
                      <SimpleBarChart
                        height={180}
                        xKey="attempt"
                        data={g.attempts.map((a) => ({ attempt: `Reading ${a.attemptNumber}`, wcpm: a.score.wcpm ?? 0, accuracy: a.score.accuracy ?? 0 }))}
                        series={[
                          { key: 'wcpm', label: 'WCPM' },
                          { key: 'accuracy', label: 'Accuracy %' },
                        ]}
                      />
                    )}
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full text-[13px]">
                        <thead className="text-left text-[12px] text-muted">
                          <tr>
                            <th className="py-1.5 pr-3 font-medium">Reading</th>
                            <th className="py-1.5 pr-3 font-medium">Date</th>
                            <th className="py-1.5 pr-3 font-medium">Time</th>
                            <th className="py-1.5 pr-3 text-right font-medium">WCPM</th>
                            <th className="py-1.5 pr-3 text-right font-medium">Accuracy</th>
                            <th className="py-1.5 pr-3 text-right font-medium">Errors</th>
                            <th className="py-1.5 pr-3 text-right font-medium">SC</th>
                            <th className="py-1.5 pr-3 font-medium">Notes</th>
                            <th className="py-1.5" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {g.attempts.map((a) => (
                            <tr key={a.id} data-testid="practice-attempt">
                              <td className="py-1.5 pr-3">
                                {a.attemptNumber} <Badge>Practice</Badge>
                              </td>
                              <td className="py-1.5 pr-3 whitespace-nowrap">{fmt(a.date)}</td>
                              <td className="py-1.5 pr-3 tabular-nums">{fmtSeconds(a.elapsedSeconds)}</td>
                              <td className="py-1.5 pr-3 text-right tabular-nums">{a.score.wcpm ?? '–'}</td>
                              <td className="py-1.5 pr-3 text-right tabular-nums">{a.score.accuracy === null ? '–' : `${a.score.accuracy}%`}</td>
                              <td className="py-1.5 pr-3 text-right tabular-nums">{a.score.countedErrors}</td>
                              <td className="py-1.5 pr-3 text-right tabular-nums">{a.score.selfCorrections}</td>
                              <td className="max-w-[240px] truncate py-1.5 pr-3 text-muted" title={a.notes}>
                                {a.notes}
                              </td>
                              <td className="py-1.5 text-right whitespace-nowrap">
                                <Button size="sm" variant="ghost" icon={Pencil} aria-label={`Edit reading ${a.attemptNumber}`} onClick={() => setEditing(a)} />
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  icon={Trash2}
                                  aria-label={`Delete reading ${a.attemptNumber}`}
                                  onClick={async () => {
                                    if (await confirm({ title: 'Delete this practice reading?', message: 'This cannot be undone.', confirmLabel: 'Delete', tone: 'danger' })) {
                                      await deletePracticeAttempt(a.id);
                                      toast('Practice reading deleted', 'success');
                                    }
                                  }}
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="mt-2">
                      <Button size="sm" icon={Play} onClick={() => navigate(withQuery('/fluency/practice/read', { student: studentId, passage: g.passageId }))}>
                        Read again
                      </Button>
                    </div>
                  </section>
                ))}
                <Notice tone="blue">A higher WCPM on repeated readings of the same passage shows practice gains on that passage. It is expected with familiarity and is not a formal progress measure.</Notice>
              </div>
            )}
          </Card>
        ) : (
          <p className="text-sm text-muted">Choose a student to see their practice history and improvement across readings.</p>
        )}
      </div>
      {assignOpen && <NewAssignment open={assignOpen} onClose={() => setAssignOpen(false)} studentId={studentId} />}
    </>
  );
}
