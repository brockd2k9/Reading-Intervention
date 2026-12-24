import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, ExternalLink, Eye, EyeOff, Monitor, Pause, Square, X } from 'lucide-react';
import { Button, Field, Input, Notice, PageHeader, Segmented, Select, Spinner, Textarea, cx } from '../../components/ui';
import { navigate, withQuery } from '../../app/router';
import { useUi } from '../../app/context';
import { useStudentMap } from '../../app/data';
import { db } from '../../lib/db';
import { fullName } from '../../lib/insights';
import { ERROR_CATEGORIES, ERROR_LABEL, MARK_LABEL, MODE_LABEL } from '../../lib/phonics/labels';
import { finalizeProblems, itemPoints, overall, pointsPerItem, responseForPoints, scoreSession, scoreTask, setName } from '../../lib/phonics/scoring';
import { deleteDraft, finishDraft, pauseDraft, saveDraft, setResponse } from '../../lib/phonics/store';
import type { ItemMark, ItemResponse, PhonicsDraft, PhonicsTask } from '../../lib/phonics/types';
import { CRUMB, StudentItem, StudentList } from './parts';

const MARK_TONE: Record<ItemMark, string> = {
  correct: 'bg-[#E4EFE6] text-[#2F5D3A] ring-[#B9D3BE]',
  'self-corrected': 'bg-[#E4EFE6] text-[#2F5D3A] ring-[#B9D3BE]',
  partial: 'bg-[#FBF0DA] text-[#7A5A1B] ring-[#E8D2A0]',
  incorrect: 'bg-[#FBE5E1] text-[#8E2F22] ring-[#E7B3AA]',
  'not-attempted': 'bg-surface-3 text-soft ring-line-strong',
};

export function SessionPage({ id }: { id: string }) {
  const [draft, setDraft] = useState<PhonicsDraft | null | undefined>(undefined);
  useEffect(() => {
    void db.phonicsDrafts.get(id).then((d) => setDraft(d ?? null));
  }, [id]);
  if (draft === undefined) return <Spinner />;
  if (draft === null)
    return (
      <>
        <PageHeader title="Assessment not found" crumbs={[CRUMB, { label: 'Not found' }]} />
        <Notice tone="amber">This unfinished assessment no longer exists. It may have been finished or discarded.</Notice>
      </>
    );
  return <Session initial={draft} />;
}

function Session({ initial }: { initial: PhonicsDraft }) {
  const { toast, confirm } = useUi();
  const students = useStudentMap();
  const [d, setD] = useState(initial);
  const [studentView, setStudentView] = useState(false);
  const [saving, setSaving] = useState<'saved' | 'saving'>('saved');
  const [problems, setProblems] = useState<string[]>([]);
  const dirty = useRef(false);
  const latest = useRef(d);
  latest.current = d;

  // Autosave: every change is written shortly after it is made (and the student window follows it).
  useEffect(() => {
    if (!dirty.current) return;
    setSaving('saving');
    const t = window.setTimeout(() => {
      void saveDraft(latest.current).then(() => {
        dirty.current = false;
        setSaving('saved');
      });
    }, 250);
    return () => window.clearTimeout(t);
  }, [d]);
  useEffect(
    () => () => {
      if (dirty.current) void saveDraft(latest.current);
    },
    [],
  );

  const change = useCallback((fn: (x: PhonicsDraft) => PhonicsDraft) => {
    dirty.current = true;
    setD((x) => fn(x));
  }, []);

  const tasks = useMemo(() => d.form.tasks.filter((t) => d.skillSets.includes(t.skillSet)), [d.form, d.skillSets]);
  const task = tasks.find((t) => t.id === d.current.taskId) ?? tasks[0];
  const taskIdx = tasks.indexOf(task);
  const results = useMemo(() => scoreSession(d), [d]);
  const o = overall(results);
  const setIdx = d.skillSets.indexOf(task.skillSet);
  const stopped = (d.stoppedSets ?? []).includes(task.skillSet);
  const student = students.get(d.studentId);

  const go = useCallback(
    (taskId: string, itemIndex = 0) =>
      change((x) => {
        const t = x.form.tasks.find((k) => k.id === taskId)!;
        return { ...x, current: { taskId, itemIndex }, display: { ...x.display, taskId, itemIndex, view: t.id === x.display.taskId ? x.display.view : t.view } };
      }),
    [change],
  );
  const goItem = useCallback((i: number) => change((x) => ({ ...x, current: { ...x.current, itemIndex: i }, display: { ...x.display, itemIndex: i } })), [change]);

  /** Applies a mark to an item and moves to the next item (and task) unless told not to. */
  const markItem = useCallback(
    (t: PhonicsTask, index: number, mark: ItemMark | 'clear', opts: { advance?: boolean; points?: number } = {}) => {
      const it = t.items[index];
      change((x) => {
        const prev = x.responses[it.id];
        let r: ItemResponse;
        if (mark === 'clear') r = { itemId: it.id, mark: null, response: prev?.response, note: prev?.note };
        else if (t.scoring.method === 'parts' && (mark === 'partial' || mark === 'correct' || mark === 'incorrect')) {
          const pts = mark === 'correct' ? pointsPerItem(t) : mark === 'incorrect' ? 0 : (opts.points ?? 1);
          r = responseForPoints(t, it.id, pts, prev);
        } else {
          const wrong = mark === 'incorrect' || mark === 'partial';
          r = { ...prev, itemId: it.id, mark, points: undefined, errorCategory: wrong ? (prev?.errorCategory ?? t.defaultError) : undefined };
        }
        let next = setResponse(x, r);
        if (opts.advance !== false && mark !== 'clear') {
          if (index + 1 < t.items.length) next = { ...next, current: { taskId: t.id, itemIndex: index + 1 }, display: { ...next.display, itemIndex: index + 1 } };
        }
        return next;
      });
    },
    [change],
  );

  const updateResponse = (itemId: string, patch: Partial<ItemResponse>) =>
    change((x) => {
      const prev = x.responses[itemId] ?? { itemId, mark: null };
      return setResponse(x, { ...prev, ...patch, itemId });
    });

  // Keyboard scoring (on this screen and in the full-screen student view).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]:not([data-qpa-student])')) return;
      const i = latest.current.current.itemIndex;
      const k = e.key.toLowerCase();
      const parts = task.scoring.method === 'parts';
      const map: Record<string, ItemMark> = { '1': 'correct', '2': 'incorrect', '3': 'self-corrected', '4': 'not-attempted', c: 'correct', x: 'incorrect', s: 'self-corrected', n: 'not-attempted' };
      if (map[k]) {
        e.preventDefault();
        markItem(task, i, map[k]);
      } else if (parts && (k === '5' || k === 'p')) {
        e.preventDefault();
        markItem(task, i, 'partial', { points: 1 });
      } else if (k === '0' || k === 'delete' || k === 'backspace') {
        e.preventDefault();
        markItem(task, i, 'clear');
      } else if (k === 'arrowdown' || k === 'arrowright' || k === 'j') {
        e.preventDefault();
        if (i + 1 < task.items.length) goItem(i + 1);
        else if (taskIdx + 1 < tasks.length) go(tasks[taskIdx + 1].id);
      } else if (k === 'arrowup' || k === 'arrowleft' || k === 'k') {
        e.preventDefault();
        if (i > 0) goItem(i - 1);
        else if (taskIdx > 0) go(tasks[taskIdx - 1].id, tasks[taskIdx - 1].items.length - 1);
      } else if (k === 'b') {
        e.preventDefault();
        change((x) => ({ ...x, display: { ...x.display, blank: !x.display.blank } }));
      } else if (k === 'v') {
        e.preventDefault();
        change((x) => ({ ...x, display: { ...x.display, view: x.display.view === 'single' ? 'list' : 'single' } }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [task, taskIdx, tasks, markItem, go, goItem, change]);

  // Keep the current row in view.
  useEffect(() => {
    document.querySelector(`[data-item-row="${d.current.itemIndex}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [d.current.itemIndex, d.current.taskId]);

  const pause = async () => {
    await pauseDraft(latest.current);
    dirty.current = false;
    toast('Assessment paused. Resume it from Unfinished assessments.');
    navigate(withQuery('/phonics', { student: d.studentId }));
  };
  const finish = async () => {
    const p = finalizeProblems(latest.current);
    setProblems(p);
    if (p.length) {
      toast('Some items are not scored yet', 'error');
      return;
    }
    try {
      dirty.current = false;
      const a = await finishDraft(latest.current);
      toast(d.editingAssessmentId ? 'Result updated' : 'Assessment saved');
      navigate(withQuery(`/phonics/results/${a.id}`, { saved: d.editingAssessmentId ? 'edit' : '1' }));
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };
  const discard = async () => {
    const editing = !!d.editingAssessmentId;
    if (
      await confirm({
        title: editing ? 'Discard these changes?' : 'Discard this assessment?',
        message: editing ? 'The saved result stays as it was.' : 'All responses in this unfinished assessment will be deleted.',
        confirmLabel: 'Discard',
        tone: 'danger',
      })
    ) {
      dirty.current = false;
      await deleteDraft(d.id);
      navigate(editing ? `/phonics/results/${d.editingAssessmentId}` : '/phonics');
    }
  };
  const openWindow = () => {
    const url = `${location.href.split('#')[0]}#/phonics/present/${d.id}`;
    const w = window.open(url, `qpa-${d.id}`, 'popup,width=1000,height=700');
    if (!w) toast('The browser blocked the new window. Allow pop-ups for this file, or use Full-screen student view.', 'error');
  };

  const tr = scoreTask(task, d.responses, stopped);
  const setRes = results.find((r) => r.skillSet === task.skillSet)!;

  return (
    <>
      <PageHeader
        title={`Quick Phonics Assessment${student ? `: ${fullName(student)}` : ''}`}
        crumbs={[CRUMB, { label: d.editingAssessmentId ? 'Edit result' : 'Assessment in progress' }]}
        description={`${d.date} · ${d.form.name} (version ${d.form.version}) · ${d.configName ?? MODE_LABEL[d.mode]}${d.editingAssessmentId ? ' · editing a saved result: it changes only when you finish' : ''}`}
        actions={
          <>
            <span className="text-[12px] text-muted" aria-live="polite" data-testid="qpa-save-status">
              {saving === 'saving' ? 'Saving…' : 'All responses saved'}
            </span>
            <Button icon={Monitor} onClick={() => setStudentView(true)} data-testid="qpa-student-view">
              Full-screen student view
            </Button>
            <Button icon={ExternalLink} onClick={openWindow}>
              Student window
            </Button>
            <Button icon={Pause} onClick={() => void pause()} data-testid="qpa-pause">
              Pause
            </Button>
            <Button variant="primary" icon={CheckCircle2} onClick={() => void finish()} data-testid="qpa-finish">
              {d.editingAssessmentId ? 'Save changes' : 'Finish and save'}
            </Button>
          </>
        }
      />

      <div className="mb-4 card p-3" data-testid="qpa-progress">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[14px] font-semibold text-heading">
            Skill Set {task.skillSet} · {setIdx + 1} of {d.skillSets.length}: {setName(task.skillSet)}
          </p>
          <p className="text-[13px] text-soft">
            Progress: {o.setsComplete} of {o.setsTotal} skill sets completed · {o.itemsScored} of {o.itemsTotal} items scored
          </p>
        </div>
        <nav aria-label="Skill sets" className="mt-2 flex flex-wrap gap-1.5">
          {results.map((r) => {
            const started = r.tasks.some((t) => t.unscored < Object.values(t.counts).reduce((a, b) => a + b, 0) + t.unscored);
            const cur = r.skillSet === task.skillSet;
            return (
              <button
                key={r.skillSet}
                type="button"
                onClick={() => go(tasks.find((t) => t.skillSet === r.skillSet)!.id)}
                aria-current={cur ? 'step' : undefined}
                title={`${r.name}: ${r.complete ? 'complete' : started ? 'in progress' : 'not started'}`}
                className={cx(
                  'flex h-8 min-w-8 items-center justify-center gap-1 rounded-md border px-2 text-[12.5px] font-medium',
                  cur ? 'border-primary bg-primary text-primary-fg' : r.complete ? 'border-[#B9D3BE] bg-[#E4EFE6] text-[#2F5D3A]' : started ? 'border-[#E8D2A0] bg-[#FBF0DA] text-[#7A5A1B]' : 'border-line-strong bg-surface text-soft',
                )}
              >
                {r.skillSet}
                {r.complete && <span className="sr-only"> complete</span>}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className="card p-4" aria-label={`Task ${task.label}`}>
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-heading">
                Task {task.label}: {task.title}
              </h2>
              <p className="mt-0.5 max-w-2xl text-[13px] text-soft">{task.directions}</p>
            </div>
            <div className="text-right">
              <p className="text-[20px] font-semibold text-heading tabular-nums" data-testid="qpa-task-score">
                {tr.score}/{tr.max}
              </p>
              <p className="text-[12px] text-muted">{tr.unscored ? `${tr.unscored} not scored yet` : 'Task scored'}</p>
            </div>
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <Segmented<'single' | 'list'>
              size="sm"
              label="Student display"
              value={d.display.view}
              onChange={(v) => change((x) => ({ ...x, display: { ...x.display, view: v } }))}
              options={[
                { value: 'single', label: 'One item at a time' },
                { value: 'list', label: 'Whole list' },
              ]}
            />
            <Button size="sm" variant="ghost" icon={d.display.blank ? Eye : EyeOff} onClick={() => change((x) => ({ ...x, display: { ...x.display, blank: !x.display.blank } }))}>
              {d.display.blank ? 'Show items to the student' : 'Hide items from the student'}
            </Button>
            <span className="text-[12px] text-muted">
              Keys: 1 correct · 2 incorrect · 3 self-corrected · 4 not attempted{task.scoring.method === 'parts' ? ' · 5 part credit' : ''} · 0 clear · ↑↓ move
            </span>
          </div>
          {stopped && (
            <Notice tone="amber" title="This skill set was stopped early">
              Items not scored count as not attempted.{' '}
              <button type="button" className="underline" onClick={() => change((x) => ({ ...x, stoppedSets: (x.stoppedSets ?? []).filter((n) => n !== task.skillSet) }))}>
                Resume scoring this skill set
              </button>
            </Notice>
          )}
          <ItemTable task={task} d={d} onMark={markItem} onFocusItem={goItem} onUpdate={updateResponse} />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <Button icon={ArrowLeft} disabled={taskIdx === 0} onClick={() => go(tasks[taskIdx - 1].id)}>
              Previous task
            </Button>
            {!stopped && (
              <Button
                variant="ghost"
                icon={Square}
                onClick={async () => {
                  if (await confirm({ title: `Stop Skill Set ${task.skillSet} here?`, message: 'Items you have not scored in this skill set will count as not attempted. You can resume it later.', confirmLabel: 'Stop skill set' })) {
                    change((x) => ({ ...x, stoppedSets: [...new Set([...(x.stoppedSets ?? []), task.skillSet])] }));
                  }
                }}
              >
                Stop this skill set
              </Button>
            )}
            <Button iconRight={ArrowRight} disabled={taskIdx === tasks.length - 1} onClick={() => go(tasks[taskIdx + 1].id)} data-testid="qpa-next-task">
              Next task
            </Button>
          </div>
          <Field label={`Notes for Skill Set ${task.skillSet}`} htmlFor="qpa-set-note" className="mt-4">
            <Textarea
              id="qpa-set-note"
              rows={2}
              value={d.setNotes[String(task.skillSet)] ?? ''}
              onChange={(e) => {
                const v = e.target.value;
                change((x) => ({ ...x, setNotes: { ...x.setNotes, [String(task.skillSet)]: v } }));
              }}
            />
          </Field>
        </section>

        <aside className="space-y-4">
          <section className="card p-4" aria-label="Scores so far" data-testid="qpa-running">
            <h2 className="mb-2 text-[14px] font-semibold text-heading">Scores so far</h2>
            <ul className="space-y-1.5 text-[13px]">
              {results.map((r) => (
                <li key={r.skillSet} className={cx('flex justify-between gap-2', r.skillSet === task.skillSet && 'font-semibold text-heading')}>
                  <span className="truncate">
                    {r.skillSet}. {r.name}
                  </span>
                  <span className="shrink-0 tabular-nums text-soft">
                    {r.tasks.length > 1 ? `${r.tasks.map((t) => `${t.score}/${t.max}`).join(' + ')} = ` : ''}
                    {r.score}/{r.max}
                  </span>
                </li>
              ))}
            </ul>
            {setRes.consonants && setRes.vowels && (
              <p className="mt-2 text-[12.5px] text-soft">
                Skill Set 2: consonants {setRes.consonants.score}/{setRes.consonants.max} · vowels {setRes.vowels.score}/{setRes.vowels.max}
              </p>
            )}
          </section>
          <Field label="Assessment notes" htmlFor="qpa-notes">
            <Textarea id="qpa-notes" rows={3} value={d.notes ?? ''} onChange={(e) => change((x) => ({ ...x, notes: e.target.value }))} />
          </Field>
          <Field label="Assessment date" htmlFor="qpa-date-edit">
            <Input id="qpa-date-edit" type="date" value={d.date} onChange={(e) => change((x) => ({ ...x, date: e.target.value }))} />
          </Field>
          {problems.length > 0 && (
            <Notice tone="amber" title="Before saving">
              <ul className="list-disc pl-4" data-testid="qpa-problems">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </Notice>
          )}
          <Button variant="ghost" icon={X} onClick={() => void discard()}>
            {d.editingAssessmentId ? 'Discard changes' : 'Discard assessment'}
          </Button>
        </aside>
      </div>

      {studentView && <StudentOverlay d={d} task={task} onClose={() => setStudentView(false)} />}
    </>
  );
}

function ItemTable({
  task,
  d,
  onMark,
  onFocusItem,
  onUpdate,
}: {
  task: PhonicsTask;
  d: PhonicsDraft;
  onMark: (t: PhonicsTask, i: number, m: ItemMark | 'clear', o?: { advance?: boolean; points?: number }) => void;
  onFocusItem: (i: number) => void;
  onUpdate: (itemId: string, patch: Partial<ItemResponse>) => void;
}) {
  const parts = task.scoring.method === 'parts' ? task.scoring : null;
  const max = pointsPerItem(task);
  return (
    <div className="overflow-x-auto">
      {parts && (
        <p className="mb-2 text-[12.5px] text-soft" data-testid="qpa-parts-legend">
          Part credit: {parts.levels.map((l) => `${l.points} = ${l.label.toLowerCase()}`).join(' · ')}
        </p>
      )}
      <table className="w-full text-[13px]" data-testid="qpa-items">
        <thead>
          <tr className="border-b border-line text-left text-[12px] text-muted">
            <th className="w-8 py-1.5 font-medium">#</th>
            <th className="py-1.5 font-medium">Item</th>
            <th className="py-1.5 font-medium">Listen for</th>
            <th className="py-1.5 font-medium">Score</th>
            <th className="py-1.5 font-medium">Details</th>
          </tr>
        </thead>
        <tbody>
          {task.items.map((it, i) => {
            const r = d.responses[it.id];
            const cur = d.current.itemIndex === i;
            const wrong = r?.mark === 'incorrect' || r?.mark === 'partial';
            const btn = (m: ItemMark, label: string, opts?: { points?: number; title?: string }) => {
              const on = parts && opts?.points !== undefined ? r?.mark && itemPoints(task, r) === opts.points && r.mark !== 'self-corrected' && r.mark !== 'not-attempted' : r?.mark === m;
              return (
                <button
                  key={label}
                  type="button"
                  title={opts?.title}
                  aria-label={opts?.title ? `${label}: ${opts.title}` : undefined}
                  aria-pressed={!!on}
                  onClick={() => (on ? onMark(task, i, 'clear') : onMark(task, i, m, { advance: false, points: opts?.points }))}
                  className={cx('rounded px-2 py-1 text-[12px] font-medium ring-1', on ? MARK_TONE[m] : 'bg-surface text-soft ring-line hover:bg-surface-3')}
                >
                  {label}
                </button>
              );
            };
            return (
              <tr
                key={it.id}
                data-item-row={i}
                data-testid="qpa-item-row"
                aria-current={cur ? 'true' : undefined}
                onClick={() => !cur && onFocusItem(i)}
                className={cx('border-b border-line align-top', cur && 'bg-[#F4F1E8] dark:bg-white/[0.04]')}
              >
                <td className="py-2 pr-2 text-muted tabular-nums">{i + 1}</td>
                <td className="py-2 pr-3">
                  <span className="qpa-item text-[20px] font-semibold text-heading">{it.display}</span>
                  {it.sentence && <p className="text-[12px] text-muted">{it.sentence}</p>}
                </td>
                <td className="py-2 pr-3 text-soft">
                  {it.expected}
                  {it.pattern && <span className="ml-1 text-[11.5px] text-muted">({it.pattern})</span>}
                </td>
                <td className="py-2 pr-3">
                  <div className="flex flex-wrap gap-1" role="group" aria-label={`Score item ${i + 1}, ${it.display}`}>
                    {parts ? (
                      <>
                        {parts.levels.map((l) => btn(l.points === max ? 'correct' : l.points === 0 ? 'incorrect' : 'partial', `${l.points} pt${l.points === 1 ? '' : 's'}`, { points: l.points, title: l.label }))}
                        {btn('self-corrected', 'Self-corrected')}
                        {btn('not-attempted', 'Not attempted')}
                      </>
                    ) : (
                      <>
                        {btn('correct', 'Correct')}
                        {btn('incorrect', 'Incorrect')}
                        {btn('self-corrected', 'Self-corrected')}
                        {btn('not-attempted', 'Not attempted')}
                      </>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    {r?.mark ? `${MARK_LABEL[r.mark]} · ${itemPoints(task, r)}/${max}` : 'Not scored'}
                  </p>
                </td>
                <td className="w-[260px] py-2">
                  {(cur || wrong || r?.response || r?.note) && (
                    <div className="space-y-1">
                      <Input
                        aria-label={`Student response for item ${i + 1}`}
                        placeholder="Student said (optional)"
                        className="h-8"
                        value={r?.response ?? ''}
                        onChange={(e) => onUpdate(it.id, { response: e.target.value })}
                      />
                      {wrong && (
                        <Select aria-label={`Error category for item ${i + 1}`} value={r?.errorCategory ?? task.defaultError} onChange={(e) => onUpdate(it.id, { errorCategory: e.target.value as ItemResponse['errorCategory'] })}>
                          {ERROR_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {ERROR_LABEL[c]}
                            </option>
                          ))}
                        </Select>
                      )}
                      <Input aria-label={`Note for item ${i + 1}`} placeholder="Note (optional)" className="h-8" value={r?.note ?? ''} onChange={(e) => onUpdate(it.id, { note: e.target.value })} />
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Full-screen student view in this window. Only the material is shown; the teacher scores with the keyboard. */
function StudentOverlay({ d, task, onClose }: { d: PhonicsDraft; task: PhonicsTask; onClose: () => void }) {
  const [size, setSize] = useState(d.display.fontSize || 72);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-[#FCFBF8] text-[#1F2A33]" role="dialog" aria-modal="true" aria-label="Student view" data-qpa-student="">
      <div className="flex items-center justify-end gap-2 px-4 py-2 opacity-40 hover:opacity-100 focus-within:opacity-100">
        <Button size="sm" variant="ghost" aria-label="Smaller" onClick={() => setSize((s) => Math.max(32, s - 8))}>
          A−
        </Button>
        <Button size="sm" variant="ghost" aria-label="Larger" onClick={() => setSize((s) => Math.min(160, s + 8))}>
          A+
        </Button>
        <Button size="sm" icon={X} onClick={onClose} data-testid="qpa-close-student-view">
          Teacher view
        </Button>
      </div>
      <StudentStage d={d} task={task} size={size} />
    </div>
  );
}

/** The student's material for the current position. Shared by the overlay and the second window. */
export function StudentStage({ d, task, size }: { d: Pick<PhonicsDraft, 'display'>; task: PhonicsTask | undefined; size: number }) {
  if (!task || d.display.blank) return <div className="flex-1" data-testid="qpa-stage" />;
  const i = Math.min(d.display.itemIndex, task.items.length - 1);
  return (
    <div className="flex flex-1 items-center justify-center overflow-auto px-10 pb-10" data-testid="qpa-stage">
      {d.display.view === 'single' ? <StudentItem task={task} item={task.items[i]} index={i} size={size * 1.6} /> : <StudentList task={task} size={size} highlight={i} />}
    </div>
  );
}
