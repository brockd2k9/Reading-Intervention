import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircle2, CircleStop, Flag, Pause, Play, RotateCcw, Save, Undo2, X } from 'lucide-react';
import { Badge, Button, Card, Checkbox, EmptyState, Field, Input, Notice, PageHeader, Segmented, Select, Spinner, Textarea, cx, useFieldId } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { useSettings, useUi } from '../../app/context';
import { useSkillCatalog, useStudents } from '../../app/data';
import { navigate } from '../../app/router';
import { db } from '../../lib/db';
import { parseDuration } from '../../lib/calc';
import { todayISO } from '../../lib/dates';
import { fullName, latestSkillStatus } from '../../lib/insights';
import { GRADE_LABEL, PURPOSE_LABEL } from '../../lib/fluency/labels';
import { formalReadings } from '../../lib/fluency/history';
import { fociFromPlans, fociFromSkills, recommendPassages } from '../../lib/fluency/recommend';
import { ERROR_HELP, ERROR_LABELS, ERROR_SHORT, fmtSeconds, gradeComprehension, insertionsAfter, scoreReading, setMark, wordMark } from '../../lib/fluency/scoring';
import { DURATION_PRESETS, MAX_DURATION, MIN_DURATION, ReadingTimer, validDuration } from '../../lib/fluency/timer';
import { tokenize } from '../../lib/fluency/wordcount';
import { saveFormalAssessment, savePracticeAttempt, assignmentProgress } from '../../lib/fluency/store';
import { ERROR_TYPES, PASSAGE_GRADES, type AssessmentPurpose, type ComprehensionResponse, type ErrorType, type Passage, type ScoringRules, type WordMark } from '../../lib/fluency/types';
import { ErrorBreakdown, FluencySubnav, MarkLegend, PassageWords, ScoreStats } from './parts';
import { ComprehensionEditor } from './Comprehension';
import { FontSizeControl } from './PassageDetail';
import { usePassages } from './data';

export type SessionMode = 'assessment' | 'practice';

interface Draft {
  mode: SessionMode;
  step: 'setup' | 'reading' | 'results';
  studentId: string;
  passageId: string;
  date: string;
  plannedSeconds: number;
  purpose: AssessmentPurpose;
  assignmentId?: string;
  marks: WordMark[];
  lastWordIndex: number | null;
  elapsed: number;
  notes: string;
  responses: ComprehensionResponse[];
  incomplete: boolean;
  rules: ScoringRules;
  /** Editing a saved result (formal assessment or practice attempt). */
  editId?: string;
  /** The passage as it was read (saved results keep their own copy of the text). */
  passageSnapshot?: Passage;
  started: boolean;
}

// The reading in progress survives moving to another screen and back (memory only, never saved
// until the teacher presses Save).
const drafts: Partial<Record<SessionMode, Draft>> = {};
export function discardDraft(mode: SessionMode) {
  delete drafts[mode];
}

export function newDraft(mode: SessionMode, rules: ScoringRules, seconds: number, init: Partial<Draft> = {}): Draft {
  return {
    mode,
    step: 'setup',
    studentId: '',
    passageId: '',
    date: todayISO(),
    plannedSeconds: seconds,
    purpose: 'progress-monitoring',
    marks: [],
    lastWordIndex: null,
    elapsed: 0,
    notes: '',
    responses: [],
    incomplete: false,
    rules,
    started: false,
    ...init,
  };
}

const KEYS: Record<string, ErrorType> = { '1': 'substitution', '2': 'omission', '3': 'mispronunciation', '4': 'hesitation', '5': 'teacher-supplied', '6': 'repetition' };

/** The small menu that opens on a word. */
function WordMenu({
  index,
  word,
  anchor,
  mark,
  insertion,
  onPick,
  onSelfCorrect,
  onInsertion,
  onClear,
  onLast,
  onClose,
}: {
  index: number;
  word: string;
  anchor: DOMRect;
  mark?: WordMark;
  insertion?: WordMark;
  onPick: (t: ErrorType) => void;
  onSelfCorrect: () => void;
  onInsertion: () => void;
  onClear: () => void;
  onLast: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose();
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      const t = KEYS[e.key];
      if (t) {
        e.preventDefault();
        onPick(t);
      } else if (e.key === 's' || e.key === 'S') onSelfCorrect();
      else if (e.key === 'i' || e.key === 'I') onInsertion();
      else if (e.key === 'l' || e.key === 'L') onLast();
      else if (e.key === 'Delete' || e.key === 'Backspace' || e.key === '0') {
        e.preventDefault();
        onClear();
      }
    };
    const out = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('[data-word]')) onClose();
    };
    window.addEventListener('keydown', k);
    window.addEventListener('mousedown', out);
    return () => {
      window.removeEventListener('keydown', k);
      window.removeEventListener('mousedown', out);
    };
  }, [onPick, onSelfCorrect, onInsertion, onClear, onLast, onClose]);
  const top = Math.min(anchor.bottom + 6, window.innerHeight - 330);
  const left = Math.max(8, Math.min(anchor.left, window.innerWidth - 300));
  return (
    <div ref={ref} role="dialog" aria-label={`Mark the word ${word}`} className="fixed z-[60] w-[288px] rounded-lg border border-line bg-surface p-2 shadow-xl" style={{ top, left }} data-testid="word-menu">
      <div className="mb-1 flex items-center justify-between px-1">
        <p className="text-[13px] font-semibold text-heading">
          Word {index + 1}: “{word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')}”
        </p>
        <button type="button" className="rounded p-0.5 text-muted hover:bg-surface-3" onClick={onClose} aria-label="Close">
          <X size={15} />
        </button>
      </div>
      <div className="grid grid-cols-1 gap-0.5">
        {ERROR_TYPES.filter((t) => t !== 'insertion').map((t, i) => (
          <button
            key={t}
            type="button"
            title={ERROR_HELP[t]}
            onClick={() => onPick(t)}
            className={cx('flex items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] hover:bg-surface-3', mark?.type === t && 'bg-surface-3 font-semibold')}
          >
            <kbd className="w-4 text-center text-[11px] text-muted">{i + 1}</kbd>
            <span className="w-5 font-bold text-[#8E2F22]">{ERROR_SHORT[t]}</span>
            {ERROR_LABELS[t]}
            {mark?.type === t && <CheckCircle2 size={14} className="ml-auto text-primary" aria-label="selected" />}
          </button>
        ))}
        <div className="my-1 border-t border-line" />
        <button type="button" onClick={onSelfCorrect} className="flex items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] hover:bg-surface-3" aria-pressed={!!mark?.selfCorrected}>
          <kbd className="w-4 text-center text-[11px] text-muted">S</kbd>
          <span className="w-5 font-bold text-[#2F5D3A]">SC</span>
          {mark?.selfCorrected ? 'Self-corrected (undo)' : 'Self-corrected'}
        </button>
        <button type="button" onClick={onInsertion} className="flex items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] hover:bg-surface-3" aria-pressed={!!insertion}>
          <kbd className="w-4 text-center text-[11px] text-muted">I</kbd>
          <span className="w-5 font-bold text-[#7A5A1B]">^</span>
          {insertion ? 'Remove insertion after this word' : 'Insertion after this word'}
        </button>
        <button type="button" onClick={onLast} className="flex items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] hover:bg-surface-3">
          <kbd className="w-4 text-center text-[11px] text-muted">L</kbd>
          <span className="w-5 font-bold text-primary">]</span>
          Last word read
        </button>
        {(mark || insertion) && (
          <button type="button" onClick={onClear} className="flex items-center gap-2 rounded px-2 py-1.5 text-left text-[13px] text-danger hover:bg-surface-3">
            <kbd className="w-4 text-center text-[11px] text-muted">0</kbd>
            <span className="w-5" />
            Clear marks on this word
          </button>
        )}
      </div>
    </div>
  );
}

function Recommendations({ studentId, passages, mode, onPick, chosen }: { studentId: string; passages: Passage[]; mode: SessionMode; onPick: (id: string) => void; chosen: string }) {
  const { skills } = useSkillCatalog();
  const data = useLiveQuery(async () => {
    const [student, assessments, records, plans, practice] = await Promise.all([
      db.students.get(studentId),
      db.assessments.where('studentId').equals(studentId).toArray(),
      db.skillRecords.where('studentId').equals(studentId).toArray(),
      db.plans.where('studentId').equals(studentId).toArray(),
      db.fluencyPractice.where('studentId').equals(studentId).toArray(),
    ]);
    return { student, assessments, records, plans, practice };
  }, [studentId]);
  const recs = useMemo(() => {
    if (!data?.student) return [];
    const latest = latestSkillStatus(data.records);
    const skillRows = [...latest.values()].map((r) => {
      const sk = skills.find((s) => s.id === r.skillId);
      return { name: sk?.name ?? '', categoryId: sk?.categoryId ?? '', status: r.status };
    });
    const foci = [...fociFromSkills(skillRows), ...fociFromPlans(data.plans.filter((p) => p.status === 'active' || p.status === 'planned'))];
    const seen = new Set<string>();
    const formal = formalReadings(data.assessments, studentId)
      .reverse()
      .map((r) => ({ date: r.date, passageId: r.passageId, passageGrade: r.passageGrade, accuracy: r.accuracy, wcpm: r.wcpm }));
    return recommendPassages(passages, {
      studentGrade: data.student.grade,
      formal,
      practicedPassageIds: new Set(data.practice.map((p) => p.passageId)),
      foci: foci.filter((f) => (seen.has(f.focus) ? false : (seen.add(f.focus), true))),
      mode,
    });
  }, [data, skills, passages, studentId, mode]);
  if (!data) return null;
  return (
    <Card title="Suggested passages" description="Suggestions only, based on the student's grade, recent accuracy, Skill Tracker statuses, intervention plans and reading history. They are not reading-level placements. Choose any passage you prefer.">
      {recs.length === 0 ? (
        <p className="text-sm text-muted">No suggestions: add the student's grade, Skill Tracker statuses or a fluency result, or choose any passage.</p>
      ) : (
        <ul className="divide-y divide-line" data-testid="recommendations">
          {recs.map((r) => (
            <li key={r.passage.id} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium text-heading">
                  {r.passage.title} <span className="text-[12px] font-normal text-muted">· {GRADE_LABEL[r.passage.grade]} · {r.passage.wordCount} words</span>
                </p>
                <ul className="mt-0.5 list-disc pl-4 text-[12.5px] text-soft">
                  {r.reasons.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                  {r.cautions.map((x) => (
                    <li key={x} className="text-[#7A5A1B]">
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
              <Button size="sm" variant={chosen === r.passage.id ? 'primary' : 'secondary'} onClick={() => onPick(r.passage.id)}>
                {chosen === r.passage.id ? 'Chosen' : 'Use this passage'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function PassagePicker({ id, passages, value, onChange }: { id?: string; passages: Passage[]; value: string; onChange: (id: string) => void }) {
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose a passage</option>
      {PASSAGE_GRADES.map((g) => {
        const list = passages.filter((p) => p.grade === g).sort((a, b) => a.title.localeCompare(b.title));
        return list.length ? (
          <optgroup key={g} label={GRADE_LABEL[g]}>
            {list.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.wordCount} words{p.builtIn ? '' : ', my passage'})
              </option>
            ))}
          </optgroup>
        ) : null;
      })}
    </Select>
  );
}

export function ReadingSession({ mode, query, initial }: { mode: SessionMode; query?: URLSearchParams; initial?: Draft }) {
  const { settings, fmt } = useSettings();
  const { toast, confirm } = useUi();
  const passages = usePassages();
  const students = useStudents() ?? [];
  const assignment = useLiveQuery(async () => {
    const id = query?.get('assignment');
    return id ? ((await db.passageAssignments.get(id)) ?? null) : null;
  }, [query?.get('assignment')]);

  const [draft, setDraftState] = useState<Draft>(() => {
    if (initial) return initial;
    const q = query;
    const fromLink = q && (q.get('passage') || q.get('student') || q.get('assignment'));
    const existing = drafts[mode];
    if (existing && !fromLink) return existing;
    return newDraft(mode, settings.fluency.rules, settings.fluency.defaultSeconds, {
      passageId: q?.get('passage') ?? '',
      studentId: q?.get('student') ?? '',
    });
  });
  const [resumeNotice] = useState(() => !initial && !!drafts[mode] && drafts[mode] === draft && draft.step !== 'setup');
  const setDraft = (patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)) =>
    setDraftState((d) => {
      const next = { ...d, ...(typeof patch === 'function' ? patch(d) : patch) };
      if (!next.editId) drafts[mode] = next;
      return next;
    });

  // Fill in from an assignment link.
  useEffect(() => {
    if (assignment) setDraft((d) => (d.assignmentId === assignment.id ? {} : { assignmentId: assignment.id, studentId: assignment.studentId, passageId: assignment.passageId }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignment?.id]);

  const live = passages?.find((p) => p.id === draft.passageId) ?? null;
  const passage = live;
  const p: Passage | null = draft.passageSnapshot ? { ...(live ?? draft.passageSnapshot), text: draft.passageSnapshot.text } : live;
  const tokens = useMemo(() => tokenize(p?.text ?? ''), [p?.text]);

  // ---------- timer ----------
  const timer = useRef<ReadingTimer>(new ReadingTimer(draft.plannedSeconds));
  const [, force] = useState(0);
  const [timeUpMsg, setTimeUpMsg] = useState(false);
  useEffect(() => {
    const t = timer.current;
    if (t.state !== 'running') return;
    const h = window.setInterval(() => {
      if (t.tick()) {
        setDraft({ elapsed: t.elapsed() });
        setTimeUpMsg(true);
        setMarking('last');
      }
      force((n) => n + 1);
    }, 100);
    return () => window.clearInterval(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer.current.state]);
  useEffect(() => {
    // Leaving the page pauses a running timer (the reading stays open).
    const t = timer.current;
    return () => {
      if (t.state === 'running') {
        t.pause();
        if (drafts[mode]) drafts[mode] = { ...drafts[mode]!, elapsed: t.elapsed() };
      }
    };
  }, [mode]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (draft.step !== 'setup' && !draft.editId) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draft.step, draft.editId]);

  // Restore the timer for a reading that was left open (or a saved one being edited).
  const restored = useRef(false);
  if (!restored.current) {
    restored.current = true;
    timer.current.restore(draft.elapsed, draft.step === 'results' || draft.lastWordIndex !== null || !!draft.editId);
  }
  const tstate = timer.current.state;
  const elapsedNow = tstate === 'running' ? timer.current.elapsed() : draft.elapsed;

  // ---------- marking ----------
  const [marking, setMarking] = useState<'errors' | 'last'>('errors');
  const [menu, setMenu] = useState<{ index: number; rect: DOMRect } | null>(null);
  const [undo, setUndo] = useState<{ marks: WordMark[]; last: number | null }[]>([]);
  const [fontSize, setFontSize] = useState(settings.fluency.fontSize);

  const commit = (marks: WordMark[], last: number | null = draft.lastWordIndex) => {
    setUndo((u) => [...u.slice(-49), { marks: draft.marks, last: draft.lastWordIndex }]);
    setDraft({ marks, lastWordIndex: last });
  };
  const undoLast = () => {
    const prev = undo[undo.length - 1];
    if (!prev) return;
    setUndo((u) => u.slice(0, -1));
    setDraft({ marks: prev.marks, lastWordIndex: prev.last });
  };
  useEffect(() => {
    if (draft.step !== 'reading') return;
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !(e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        undoLast();
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const onWord = (i: number, el: HTMLElement) => {
    if (marking === 'last') {
      commit(draft.marks, i);
      setMarking('errors');
      setTimeUpMsg(false);
      return;
    }
    setMenu({ index: i, rect: el.getBoundingClientRect() });
  };
  const menuMark = menu ? wordMark(draft.marks, menu.index) : undefined;
  const menuIns = menu ? insertionsAfter(draft.marks, menu.index) : undefined;
  const focusWord = (i: number) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-word="${i}"]`)?.focus(), 0);
  const closeMenu = () => {
    if (menu) focusWord(menu.index);
    setMenu(null);
  };
  const pick = (t: ErrorType) => {
    if (!menu) return;
    commit(setMark(draft.marks, { wordIndex: menu.index, type: t, selfCorrected: menuMark?.type === t ? menuMark.selfCorrected : false }, menu.index));
    closeMenu();
  };
  const selfCorrect = () => {
    if (!menu) return;
    const base = menuMark ?? { wordIndex: menu.index, type: 'substitution' as ErrorType };
    commit(setMark(draft.marks, { ...base, selfCorrected: !menuMark?.selfCorrected }, menu.index));
    closeMenu();
  };
  const insertion = () => {
    if (!menu) return;
    commit(setMark(draft.marks, menuIns ? null : { wordIndex: menu.index, type: 'insertion' }, menu.index, true));
    closeMenu();
  };
  const clearWord = () => {
    if (!menu) return;
    commit(setMark(setMark(draft.marks, null, menu.index), null, menu.index, true));
    closeMenu();
  };
  const lastHere = () => {
    if (!menu) return;
    commit(draft.marks, menu.index);
    setTimeUpMsg(false);
    closeMenu();
  };

  // ---------- scoring ----------
  const score = useMemo(
    () =>
      scoreReading({
        totalWords: tokens.count,
        lastWordIndex: draft.lastWordIndex ?? -1,
        marks: draft.marks,
        elapsedSeconds: draft.elapsed,
        plannedSeconds: draft.plannedSeconds,
        rules: draft.rules,
      }),
    [tokens.count, draft.lastWordIndex, draft.marks, draft.elapsed, draft.plannedSeconds, draft.rules],
  );
  const liveCounts = useMemo(() => {
    const counted = draft.marks.filter((m) => !m.selfCorrected && draft.rules.counted[m.type]).length;
    const sc = draft.marks.filter((m) => m.selfCorrected).length;
    return { counted, sc, recorded: draft.marks.length - counted - sc };
  }, [draft.marks, draft.rules]);

  // ---------- setup step ----------
  const ids = { s: useFieldId('rs'), p: useFieldId('rp'), d: useFieldId('rd'), t: useFieldId('rt'), c: useFieldId('rc'), n: useFieldId('rn'), e: useFieldId('re') };
  const [customDur, setCustomDur] = useState(DURATION_PRESETS.includes(draft.plannedSeconds) ? '' : String(draft.plannedSeconds));
  const durChoice = DURATION_PRESETS.includes(draft.plannedSeconds) && !customDur ? String(draft.plannedSeconds) : 'custom';
  const [elapsedText, setElapsedText] = useState('');

  if (!passages) return <Spinner />;
  const title = mode === 'assessment' ? 'Fluency Assessment' : 'Practice Session';
  const student = students.find((s) => s.id === draft.studentId);
  const header = (
    <>
      <PageHeader
        crumbs={[{ label: 'Fluency', href: '#/fluency' }, { label: mode === 'assessment' ? 'Fluency Assessment' : 'Practice Sessions', href: mode === 'assessment' ? undefined : '#/fluency/practice' }, ...(draft.step !== 'setup' && p ? [{ label: p.title }] : [])]}
        title={draft.editId ? `Edit ${mode === 'assessment' ? 'assessment' : 'practice reading'}` : title}
        description={
          mode === 'assessment'
            ? 'A timed oral reading for progress monitoring. Results are added to the student’s fluency history; earlier results are never replaced.'
            : 'A repeated reading practice attempt. Practice is kept separate from formal assessment results and does not enter formal progress trends.'
        }
      />
      {!draft.editId && <FluencySubnav active={mode === 'assessment' ? 'assess' : 'practice'} />}
    </>
  );

  if (draft.step === 'setup') {
    const canStart = !!draft.studentId && !!passage && validDuration(draft.plannedSeconds);
    const start = () => {
      timer.current = new ReadingTimer(draft.plannedSeconds);
      setUndo([]);
      setDraft({ step: 'reading', marks: [], lastWordIndex: null, elapsed: 0, started: false, rules: settings.fluency.rules });
    };
    return (
      <>
        {header}
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Card title="Set up the reading">
            <div className="space-y-4">
              <Field label="Student" htmlFor={ids.s} required>
                <StudentSelect id={ids.s} students={students} value={draft.studentId} onChange={(v) => setDraft({ studentId: v })} />
              </Field>
              <Field label="Passage" htmlFor={ids.p} required hint={passage ? `${passage.wordCount} words · ${GRADE_LABEL[passage.grade]}` : 'Or pick a suggestion, or start from a passage in the library.'}>
                <PassagePicker id={ids.p} passages={passages} value={draft.passageId} onChange={(v) => setDraft({ passageId: v })} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={mode === 'assessment' ? 'Assessment date' : 'Date'} htmlFor={ids.d}>
                  <Input id={ids.d} type="date" value={draft.date} max={todayISO()} onChange={(e) => setDraft({ date: e.target.value || todayISO() })} />
                </Field>
                {mode === 'assessment' && (
                  <Field label="Assessment type" htmlFor={ids.t}>
                    <Select id={ids.t} value={draft.purpose} onChange={(e) => setDraft({ purpose: e.target.value as AssessmentPurpose })}>
                      {(Object.keys(PURPOSE_LABEL) as AssessmentPurpose[]).map((k) => (
                        <option key={k} value={k}>
                          {PURPOSE_LABEL[k]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
              </div>
              <Field label="Timed reading length" htmlFor={ids.c} hint={`Custom: ${MIN_DURATION} to ${MAX_DURATION} seconds. WCPM always uses the actual time read.`}>
                <div className="flex flex-wrap items-center gap-2">
                  <Segmented
                    label="Timed reading length"
                    value={durChoice}
                    onChange={(v) => {
                      if (v === 'custom') setCustomDur(String(draft.plannedSeconds));
                      else {
                        setCustomDur('');
                        setDraft({ plannedSeconds: Number(v) });
                      }
                    }}
                    options={[...DURATION_PRESETS.map((s) => ({ value: String(s), label: `${s} s` })), { value: 'custom', label: 'Custom' }]}
                  />
                  {durChoice === 'custom' && (
                    <Input
                      id={ids.c}
                      type="number"
                      min={MIN_DURATION}
                      max={MAX_DURATION}
                      className="w-28"
                      value={customDur}
                      aria-label="Custom length in seconds"
                      onChange={(e) => {
                        setCustomDur(e.target.value);
                        const n = Number(e.target.value);
                        if (validDuration(n)) setDraft({ plannedSeconds: Math.round(n) });
                      }}
                    />
                  )}
                </div>
              </Field>
              {durChoice === 'custom' && !validDuration(Number(customDur)) && <p className="text-[12.5px] text-danger">Enter a length from {MIN_DURATION} to {MAX_DURATION} seconds.</p>}
              <Notice tone="blue" title={`Scoring rules: ${settings.fluency.rules.name}`}>
                Counted as errors: {ERROR_TYPES.filter((t) => settings.fluency.rules.counted[t]).map((t) => ERROR_LABELS[t].toLowerCase()).join(', ')}.{' '}
                {settings.fluency.rules.countSelfCorrections ? 'Self-corrections count as errors.' : 'Self-corrections are recorded but not counted.'} Change the rules in Settings &gt; Fluency.
              </Notice>
              {assignment && assignment.studentId === draft.studentId && assignment.passageId === draft.passageId && <Badge tone="sage">For an assignment made {fmt(assignment.assignedDate)}</Badge>}
              <div className="flex justify-end">
                <Button variant="primary" icon={Play} onClick={start} disabled={!canStart}>
                  Open the passage
                </Button>
              </div>
            </div>
          </Card>
          {draft.studentId ? (
            <Recommendations studentId={draft.studentId} passages={passages} mode={mode} chosen={draft.passageId} onPick={(id) => setDraft({ passageId: id })} />
          ) : (
            <Card title="Suggested passages">
              <p className="text-sm text-muted">Choose a student to see suggestions.</p>
            </Card>
          )}
        </div>
      </>
    );
  }

  if (!p) {
    return (
      <>
        {header}
        <div className="card">
          <EmptyState icon={Flag} title="The passage is no longer available" action={<Button onClick={() => setDraft({ step: 'setup' })}>Back to setup</Button>}>
            It may have been deleted.
          </EmptyState>
        </div>
      </>
    );
  }

  const info = (
    <p className="text-[13px] text-muted">
      <strong className="text-ink">{student ? fullName(student) : 'No student'}</strong> · {p.title} · {fmt(draft.date)}
      {mode === 'assessment' ? ` · ${PURPOSE_LABEL[draft.purpose]}` : ' · Practice'}
    </p>
  );

  if (draft.step === 'reading') {
    const remaining = Math.max(0, draft.plannedSeconds - elapsedNow);
    const startT = () => {
      timer.current.start();
      setDraft({ started: true });
      force((n) => n + 1);
    };
    const pauseT = () => {
      timer.current.pause();
      setDraft({ elapsed: timer.current.elapsed() });
    };
    const finishT = () => {
      const e = timer.current.finish();
      setDraft({ elapsed: e });
      setMarking('last');
      force((n) => n + 1);
    };
    const finished = tstate === 'finished';
    const needLast = draft.lastWordIndex === null;
    return (
      <>
        {header}
        {resumeNotice && <Notice tone="amber" title="Unfinished reading">This reading was left open. The timer is paused; press Resume to continue, or Start over.</Notice>}
        <div className="sticky top-0 z-20 -mx-1 mb-4 rounded-lg border border-line bg-surface/95 px-4 py-3 shadow-sm backdrop-blur" data-testid="reading-bar">
          <div className="flex flex-wrap items-center gap-3">
            <div className="mr-2">
              <p className="text-[11px] tracking-wide text-muted uppercase">{finished ? 'Time read' : 'Time left'}</p>
              <p className={cx('text-[30px] leading-none font-semibold tabular-nums', !finished && remaining <= 10 && tstate === 'running' ? 'text-[#8E2F22]' : 'text-heading')} role="timer" aria-live="off" data-testid="timer">
                {finished ? fmtSeconds(Math.round(draft.elapsed * 10) / 10) : fmtSeconds(Math.ceil(remaining - 1e-9))}
              </p>
            </div>
            {tstate === 'ready' && (
              <Button variant="primary" icon={Play} onClick={startT}>
                Start
              </Button>
            )}
            {tstate === 'running' && (
              <Button icon={Pause} onClick={pauseT}>
                Pause
              </Button>
            )}
            {tstate === 'paused' && (
              <Button variant="primary" icon={Play} onClick={startT}>
                Resume
              </Button>
            )}
            {(tstate === 'running' || tstate === 'paused') && (
              <Button icon={CircleStop} onClick={finishT}>
                Finish
              </Button>
            )}
            <Button variant="ghost" icon={Undo2} onClick={undoLast} disabled={!undo.length} title="Undo (Ctrl+Z)">
              Undo
            </Button>
            <div className="ml-auto flex flex-wrap items-center gap-3 text-[13px]" data-testid="live-summary" aria-live="polite">
              <span>
                Errors <strong className="tabular-nums">{liveCounts.counted}</strong>
              </span>
              <span>
                SC <strong className="tabular-nums">{liveCounts.sc}</strong>
              </span>
              {liveCounts.recorded > 0 && (
                <span>
                  Not counted <strong className="tabular-nums">{liveCounts.recorded}</strong>
                </span>
              )}
              <span>
                Last word <strong className="tabular-nums">{draft.lastWordIndex === null ? '—' : draft.lastWordIndex + 1}</strong>
              </span>
              <FontSizeControl size={fontSize} onChange={setFontSize} />
            </div>
          </div>
          {(finished || marking === 'last') && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <p className="text-[13.5px] font-medium text-heading">
                {timeUpMsg ? 'Time is up. ' : ''}
                {needLast || marking === 'last' ? 'Tap the last word the student read.' : `Last word read: word ${draft.lastWordIndex! + 1}. Tap another word to change it.`}
              </p>
              <Button size="sm" onClick={() => (commit(draft.marks, tokens.count - 1), setMarking('errors'), setTimeUpMsg(false))}>
                Read the whole passage
              </Button>
              <Button size="sm" variant="ghost" onClick={() => (commit(draft.marks, -1), setMarking('errors'), setTimeUpMsg(false))}>
                No words read
              </Button>
              {marking === 'last' && !needLast && (
                <Button size="sm" variant="ghost" onClick={() => setMarking('errors')}>
                  Keep word {draft.lastWordIndex! + 1}
                </Button>
              )}
              <Button size="sm" variant="primary" className="ml-auto" disabled={needLast} onClick={() => setDraft({ step: 'results', incomplete: score.wordsAttempted === 0 ? true : draft.incomplete })} icon={CheckCircle2}>
                See results
              </Button>
            </div>
          )}
          {!finished && marking === 'errors' && (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <p className="text-[12px] text-muted">Tap a word to mark an error, a self-correction or an insertion. Keys in the menu: 1–6, S, I, L, 0.</p>
              <Button size="sm" variant="ghost" icon={Flag} onClick={() => setMarking('last')}>
                Mark last word
              </Button>
            </div>
          )}
        </div>
        {info}
        <div className="card mt-2 p-6 sm:p-8">
          <h2 className="mb-4 font-semibold text-heading" style={{ fontSize: fontSize * 1.1 }}>
            {p.title}
          </h2>
          <PassageWords tokens={tokens} fontSize={fontSize} marks={draft.marks} rules={draft.rules} lastWordIndex={draft.lastWordIndex} onWord={onWord} selected={menu?.index ?? null} className={marking === 'last' ? 'cursor-crosshair' : ''} />
        </div>
        <div className="mt-3">
          <MarkLegend />
        </div>
        <div className="mt-4 max-w-3xl">
          <Field label="Teacher notes" htmlFor={ids.n}>
            <Textarea id={ids.n} rows={3} value={draft.notes} onChange={(e) => setDraft({ notes: e.target.value })} placeholder="Expression, phrasing, strategies the student used…" />
          </Field>
        </div>
        <div className="mt-4 flex gap-2">
          <Button
            variant="ghost"
            icon={RotateCcw}
            onClick={async () => {
              if (await confirm({ title: 'Start over?', message: 'All marks and the time for this reading will be cleared.', confirmLabel: 'Start over', tone: 'danger' })) {
                timer.current = new ReadingTimer(draft.plannedSeconds);
                setUndo([]);
                setTimeUpMsg(false);
                setMarking('errors');
                setDraft({ marks: [], lastWordIndex: null, elapsed: 0, started: false });
              }
            }}
          >
            Start over
          </Button>
          {!draft.editId && (
            <Button
              variant="ghost"
              icon={X}
              onClick={async () => {
                if (await confirm({ title: 'Discard this reading?', message: 'Nothing has been saved. The marks and time will be lost.', confirmLabel: 'Discard', tone: 'danger' })) {
                  discardDraft(mode);
                  timer.current = new ReadingTimer(draft.plannedSeconds);
                  setDraftState(newDraft(mode, settings.fluency.rules, settings.fluency.defaultSeconds, { studentId: draft.studentId }));
                }
              }}
            >
              Discard
            </Button>
          )}
        </div>
        {menu && (
          <WordMenu
            index={menu.index}
            word={tokens.words[menu.index]}
            anchor={menu.rect}
            mark={menuMark}
            insertion={menuIns}
            onPick={pick}
            onSelfCorrect={selfCorrect}
            onInsertion={insertion}
            onClear={clearWord}
            onLast={lastHere}
            onClose={closeMenu}
          />
        )}
      </>
    );
  }

  // ---------- results ----------
  const comp = mode === 'assessment' && p.questions.length ? gradeComprehension(p.questions, draft.responses) : undefined;
  const hasComp = !!comp && comp.responses.some((r) => r.response.trim() || r.score !== null);
  const doneAssignment = assignment && mode === 'practice' ? assignment : null;
  const save = async () => {
    if (!student) return;
    const record = { studentId: draft.studentId, date: draft.date, passage: p, plannedSeconds: draft.plannedSeconds, lastWordIndex: draft.lastWordIndex ?? -1, marks: draft.marks, rules: draft.rules, score, notes: draft.notes };
    if (mode === 'assessment') {
      const rec = await saveFormalAssessment({ ...record, id: draft.editId, purpose: draft.purpose, comprehension: hasComp ? comp : undefined, incomplete: draft.incomplete, assignmentId: draft.assignmentId });
      discardDraft(mode);
      toast(draft.editId ? 'Assessment updated' : `Assessment saved to ${fullName(student)}’s fluency history`, 'success');
      navigate(`/fluency/results/${rec.id}`);
    } else {
      const rec = await savePracticeAttempt({ ...record, id: draft.editId, assignmentId: draft.assignmentId });
      discardDraft(mode);
      let msg = draft.editId ? 'Practice reading updated' : `Practice reading ${rec.attemptNumber} saved for ${fullName(student)}`;
      if (doneAssignment && !draft.editId) {
        const n = (await db.fluencyPractice.where('studentId').equals(student.id).toArray()).filter((x) => x.assignmentId === doneAssignment.id);
        const pr = assignmentProgress(doneAssignment, n);
        if (pr.reached && doneAssignment.status === 'active') msg += `. All ${pr.target} readings are done; mark the assignment complete on the Practice page.`;
      }
      toast(msg, 'success');
      navigate(`/fluency/practice?student=${encodeURIComponent(student.id)}&passage=${encodeURIComponent(p.id)}`);
    }
  };
  const applyElapsed = () => {
    const s = parseDuration(elapsedText);
    if (s !== null && s > 0 && s <= MAX_DURATION) {
      setDraft({ elapsed: s });
      setElapsedText('');
    }
  };
  return (
    <>
      {header}
      {info}
      <div className="mt-3 space-y-5">
        <Card title={mode === 'assessment' ? 'Results' : `Practice results${draft.editId ? '' : ''}`} description="Check the results. You can change anything before saving.">
          <ScoreStats score={score} />
          {score.warnings.length > 0 && (
            <div className="mt-4 space-y-2">
              {score.warnings.map((w) => (
                <Notice key={w} tone="amber">
                  {w}
                </Notice>
              ))}
            </div>
          )}
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-[14px] font-semibold text-heading">Reading errors</h3>
              <ErrorBreakdown score={score} rules={draft.rules} />
              <p className="mt-2 text-[12px] text-muted">
                WCPM = (words attempted − errors counted) ÷ minutes read = ({score.wordsAttempted} − {score.countedErrors}) ÷ {score.elapsedSeconds ? (score.elapsedSeconds / 60).toFixed(2) : '0'}. Accuracy = words correct ÷ words attempted.
              </p>
            </div>
            <div className="space-y-4">
              <Field label="Reading time" htmlFor={ids.e} hint={`Recorded: ${score.elapsedSeconds ? fmtSeconds(score.elapsedSeconds) : 'none'}. Change it only if the timer was not used correctly (enter m:ss or seconds).`}>
                <div className="flex gap-2">
                  <Input id={ids.e} value={elapsedText} placeholder={score.elapsedSeconds ? fmtSeconds(score.elapsedSeconds) : '1:00'} onChange={(e) => setElapsedText(e.target.value)} className="w-32" />
                  <Button onClick={applyElapsed} disabled={(() => { const s = parseDuration(elapsedText); return s === null || s <= 0 || s > MAX_DURATION; })()}>
                    Use this time
                  </Button>
                </div>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Date" htmlFor={ids.d}>
                  <Input id={ids.d} type="date" value={draft.date} max={todayISO()} onChange={(e) => setDraft({ date: e.target.value || todayISO() })} />
                </Field>
                {mode === 'assessment' && (
                  <Field label="Assessment type" htmlFor={ids.t}>
                    <Select id={ids.t} value={draft.purpose} onChange={(e) => setDraft({ purpose: e.target.value as AssessmentPurpose })}>
                      {(Object.keys(PURPOSE_LABEL) as AssessmentPurpose[]).map((k) => (
                        <option key={k} value={k}>
                          {PURPOSE_LABEL[k]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
              </div>
              <Field label="Teacher comments" htmlFor={ids.n}>
                <Textarea id={ids.n} rows={3} value={draft.notes} onChange={(e) => setDraft({ notes: e.target.value })} />
              </Field>
              {mode === 'assessment' && <Checkbox checked={draft.incomplete} onChange={(v) => setDraft({ incomplete: v })} label="Mark as incomplete" description="For example, the reading was interrupted. It stays in the history, labelled incomplete." />}
              <Button variant="ghost" icon={Undo2} onClick={() => setDraft({ step: 'reading' })}>
                Back to the passage to change marks
              </Button>
            </div>
          </div>
        </Card>
        <Card title="Marked passage">
          <PassageWords tokens={tokens} fontSize={17} marks={draft.marks} rules={draft.rules} lastWordIndex={draft.lastWordIndex} />
          <div className="mt-3">
            <MarkLegend />
          </div>
        </Card>
        {mode === 'assessment' && p.questions.length > 0 && (
          <Card title="Comprehension questions">
            <ComprehensionEditor questions={p.questions} value={draft.responses} onChange={(r) => setDraft({ responses: r })} />
          </Card>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {draft.editId && (
            <Button onClick={() => history.back()}>Cancel</Button>
          )}
          <Button variant="primary" icon={Save} onClick={save} disabled={!student} data-testid="save-reading">
            {draft.editId ? 'Save changes' : mode === 'assessment' ? `Save to ${student ? fullName(student) : 'student'}’s history` : 'Save practice reading'}
          </Button>
        </div>
      </div>
    </>
  );
}

/** A reading opened for editing from a saved formal assessment or practice attempt. */
export function draftFromSaved(
  mode: SessionMode,
  r: { id: string; studentId: string; date: string; passageId: string; passageText: string; plannedSeconds: number; elapsed: number; lastWordIndex: number; marks: WordMark[]; rules: ScoringRules; notes?: string; purpose?: AssessmentPurpose; responses?: ComprehensionResponse[]; incomplete?: boolean },
  snapshot: Passage,
): Draft {
  return {
    ...newDraft(mode, r.rules, r.plannedSeconds, {}),
    step: 'results',
    editId: r.id,
    studentId: r.studentId,
    passageId: r.passageId,
    date: r.date,
    elapsed: r.elapsed,
    lastWordIndex: r.lastWordIndex,
    marks: r.marks,
    notes: r.notes ?? '',
    purpose: r.purpose ?? 'progress-monitoring',
    responses: r.responses ?? [],
    incomplete: !!r.incomplete,
    started: true,
    passageSnapshot: { ...snapshot, text: r.passageText },
  };
}

