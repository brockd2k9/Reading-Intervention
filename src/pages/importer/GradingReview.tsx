import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Check, CheckCheck, CircleSlash, Info, PenLine, Save, SkipForward, UserCheck, X } from 'lucide-react';
import { db } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import { useSkillCatalog, useStudents } from '../../app/data';
import { navigate } from '../../app/router';
import { Badge, Button, Card, Checkbox, Field, Input, Modal, Notice, PageHeader, Select, Tabs, Textarea, cx } from '../../components/ui';
import { StudentSelect } from '../../components/domain';
import { fullName } from '../../lib/insights';
import { isValidISODate, todayISO } from '../../lib/dates';
import { SKILL_STATUSES, SKILL_STATUS_META } from '../../lib/defaults';
import { recordSkillStatus } from '../../lib/repo';
import { ASSESSMENT_TYPE_SUGGESTIONS } from '../assessments/AssessmentEditor';
import { applyAction, buildDetails, calculate, finalizeBlockers, type ReviewAction } from '../../lib/importer/grading';
import { parseWrittenDate, suggestStudents } from '../../lib/importer/extract';
import { saveImportedAssessment, storeDocument } from '../../lib/importer/store';
import { PHONICS_SKILL_SETS, skillSetName } from '../../lib/importer/skillSets';
import type { Assessment, SkillStatus } from '../../lib/types';
import type { GradedItem, ReviewStatus, TemplateQuestion } from '../../lib/importer/types';
import { clearFile, setGrading, updateGradingItems, useImportSession, type GradingDraft } from './session';
import { ConfidenceText, OUTCOME_LABEL, StatusBadge } from './parts';
import { KIND_LABELS } from './TemplateEditor';

type Filter = 'review' | 'all' | ReviewStatus;

export function GradingReviewPage() {
  const { grading } = useImportSession();
  if (!grading) {
    return (
      <>
        <PageHeader title="Review grading" crumbs={[{ label: 'Assessment Importer', href: '#/importer' }, { label: 'Review grading' }]} />
        <Notice tone="amber" icon={Info}>
          There is nothing waiting for review. <a href="#/importer" className="underline">Import a completed assessment</a> to start.
        </Notice>
      </>
    );
  }
  return <GradingReview g={grading} />;
}

function GradingReview({ g }: { g: GradingDraft }) {
  const { settings, fmt } = useSettings();
  const { toast, confirm } = useUi();
  const students = useStudents();
  const { template, extraction, items } = g;
  const header = extraction?.header ?? {};
  const qById = useMemo(() => new Map(template.questions.map((q) => [q.id, q])), [template]);
  const [filter, setFilter] = useState<Filter>(items.some((i) => i.status === 'uncertain') ? 'review' : 'all');
  const [studentId, setStudentId] = useState('');
  const [nameConfirmed, setNameConfirmed] = useState(false);
  const readDate = parseWrittenDate(header.date?.text, settings.importer.dateDayFirst);
  const [date, setDate] = useState(readDate ?? todayISO());
  const [assessmentType, setAssessmentType] = useState('Progress monitoring');
  const [comments, setComments] = useState('');
  const [notes, setNotes] = useState('');
  const [keepPdf, setKeepPdf] = useState(settings.importer.keepSourceDocuments);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [skillOffer, setSkillOffer] = useState<Assessment | null>(null);

  const suggestions = useMemo(() => suggestStudents(header.name?.text, students ?? []), [header.name?.text, students]);
  const calc = useMemo(() => calculate(items, template, template.rules), [items, template]);
  const blockers = finalizeBlockers(items);
  const counts = (s: ReviewStatus) => items.filter((i) => i.status === s).length;
  const shown = items.filter((i) => (filter === 'all' ? true : filter === 'review' ? i.status === 'uncertain' : i.status === filter));

  const act = (id: string, action: ReviewAction) => {
    try {
      updateGradingItems(items.map((i) => (i.questionId === id ? applyAction(i, action, qById.get(id), template.rules) : i)));
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  };

  const problems: string[] = [...blockers];
  if (!studentId) problems.push('Choose the student this assessment belongs to.');
  if (!isValidISODate(date)) problems.push('Enter a valid assessment date.');

  const save = async () => {
    setSubmitted(true);
    if (problems.length) return;
    const student = students?.find((s) => s.id === studentId);
    if (!student) return;
    const ok = await confirm({
      title: 'Save this result?',
      confirmLabel: 'Save to student record',
      message: (
        <p>
          The result ({calc.totals.score} / {calc.totals.max}
          {calc.totals.percent !== null ? `, ${calc.totals.percent}%` : ''}) will be added to <strong>{fullName(student)}</strong>'s assessment history for {fmt(date)}. Existing results are not changed.
        </p>
      ),
    });
    if (!ok) return;
    setSaving(true);
    try {
      const details = buildDetails({
        template,
        items,
        sourceKind: extraction ? extraction.sourceKind : 'manual',
        sourceFileName: g.file?.name,
        documentScore: header.score?.text ? { text: header.score.text, confidence: header.score.confidence } : undefined,
        comments,
      });
      let rec = await saveImportedAssessment({ studentId, date, assessmentType: assessmentType.trim(), notes, template, details });
      if (keepPdf && g.file) {
        const doc = await storeDocument({ kind: 'student-source', assessmentId: rec.id, fileName: g.file.name, size: g.file.size, mime: g.file.type === 'pdf' ? 'application/pdf' : `image/${g.file.type}`, data: new Blob([g.file.bytes.slice()]) });
        rec = { ...rec, imported: { ...rec.imported!, sourceDocumentId: doc.id } };
        await db.assessments.update(rec.id, { imported: rec.imported });
      }
      toast(`Saved to ${fullName(student)}'s assessments`);
      const mapped = calc.sections.some((s) => s.skillSet);
      if (mapped && settings.importer.skillTrackerUpdates === 'offer') setSkillOffer(rec);
      else finish(rec.id);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setSaving(false);
    }
  };
  const finish = (id: string) => {
    setGrading(null);
    clearFile(); // the processed PDF is no longer needed in memory
    navigate(`/assessments/${id}`);
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Assessment Importer', href: '#/importer' }, { label: 'Review grading' }]}
        title={`Review: ${template.name}${template.form ? ` (${template.form})` : ''}`}
        description={
          extraction
            ? `Read from ${g.file?.name ?? 'the document'}. Check each answer marked “Needs review”. Confidence values are estimates from the recognition engine, not proof.`
            : 'Enter or score each answer. Nothing is read from a document.'
        }
        actions={
          <Button
            icon={X}
            onClick={async () => {
              if (!(await confirm({ title: 'Discard this grading?', tone: 'danger', confirmLabel: 'Discard', message: 'Your review will be lost. Nothing has been saved.' }))) return;
              setGrading(null);
              clearFile();
              navigate('/importer');
            }}
          >
            Discard
          </Button>
        }
      />
      {extraction && extraction.warnings.length > 0 && (
        <div className="mb-4">
          <Notice tone="amber" icon={AlertTriangle} title="Points to check">
            <ul className="list-disc space-y-0.5 pl-5">
              {extraction.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </Notice>
        </div>
      )}
      {g.matchScore !== null && g.matchScore < 0.6 && (
        <div className="mb-4">
          <Notice tone="amber" icon={AlertTriangle}>
            This copy does not closely match the template's printed text ({Math.round(g.matchScore * 100)}% match). Make sure it is the same assessment and form.
          </Notice>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <Card title="Student and date">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                {header.name && (
                  <div className="mb-3 flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface-2 p-3">
                    {header.name.crop && <img src={header.name.crop} alt="Name written on the document" className="max-h-12 rounded border border-line bg-white" />}
                    <div className="text-[13px]">
                      <p>
                        Name read from the document: <span className="font-semibold text-heading">{header.name.text ?? '(could not be read)'}</span>
                      </p>
                      <p className="text-[12px]">
                        <ConfidenceText value={header.name.confidence} />
                      </p>
                    </div>
                  </div>
                )}
                {suggestions.length > 0 && (
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
                    <span className="text-muted">Possible matches:</span>
                    {suggestions.map((s) => (
                      <Button
                        key={s.student.id}
                        size="sm"
                        variant={studentId === s.student.id ? 'primary' : 'secondary'}
                        icon={UserCheck}
                        onClick={() => {
                          setStudentId(s.student.id);
                          setNameConfirmed(true);
                        }}
                      >
                        {fullName(s.student)} {s.exact ? '' : `(${Math.round(s.score * 100)}% similar)`}
                      </Button>
                    ))}
                  </div>
                )}
                <Field
                  label="Student"
                  required
                  htmlFor="gr-student"
                  error={submitted && !studentId ? 'Choose the student this assessment belongs to.' : null}
                  hint={header.name && !suggestions.length ? 'The name on the document does not match a student. Choose the student yourself.' : 'The student is never chosen automatically. Check the name on the document.'}
                >
                  <StudentSelect
                    id="gr-student"
                    students={students ?? []}
                    value={studentId}
                    onChange={(v) => {
                      setStudentId(v);
                      setNameConfirmed(!!v);
                    }}
                    invalid={submitted && !studentId}
                  />
                </Field>
                {studentId && nameConfirmed && <p className="mt-1 text-[12.5px] text-sage-ink">You chose {fullName(students?.find((s) => s.id === studentId))}.</p>}
              </div>
              <Field label="Assessment date" required htmlFor="gr-date" hint={readDate ? `Read from the document${header.date?.confidence !== null && header.date?.confidence !== undefined ? ` (estimate ${header.date.confidence}%)` : ''}. Check it.` : header.date?.text ? `The date on the document (“${header.date.text}”) could not be understood.` : undefined}>
                <Input id="gr-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label="Assessment purpose" htmlFor="gr-type">
                <Input id="gr-type" list="gr-type-list" value={assessmentType} onChange={(e) => setAssessmentType(e.target.value)} />
                <datalist id="gr-type-list">
                  {ASSESSMENT_TYPE_SUGGESTIONS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </Field>
              {header.score?.text && (
                <p className="text-[12.5px] text-muted sm:col-span-2">
                  A score written on the document reads “{header.score.text}”. It is shown for reference only; the result below is calculated from the answers.
                </p>
              )}
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              label="Filter answers"
              value={filter}
              onChange={setFilter}
              tabs={[
                { value: 'review', label: 'Needs review', count: counts('uncertain') },
                { value: 'all', label: 'All', count: items.length },
                { value: 'auto', label: 'Automatic', count: counts('auto') },
                { value: 'confirmed', label: 'Confirmed', count: counts('confirmed') },
                { value: 'manual', label: 'Manual', count: counts('manual') },
                { value: 'excluded', label: 'Skipped', count: counts('excluded') },
              ]}
            />
          </div>
          {shown.length === 0 && (
            <Notice tone="sage" icon={CheckCheck}>
              {filter === 'review' ? 'Every answer has been reviewed or graded.' : 'No answers in this group.'}
            </Notice>
          )}
          <div className="space-y-3">
            {template.sections.map((s) => {
              const list = shown.filter((i) => i.sectionId === s.id);
              if (!list.length) return null;
              const pendingItems = list.filter((i) => i.kind === 'item' && i.status === 'uncertain');
              return (
                <section key={s.id} aria-label={s.name}>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-[14px] font-semibold text-heading">
                      {s.name}
                      {s.skillSet && <span className="ml-2 text-[12px] font-normal text-muted">Skill set {s.skillSet}: {skillSetName(s.skillSet)}</span>}
                    </h2>
                    {pendingItems.length > 1 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={CheckCheck}
                        onClick={async () => {
                          if (!(await confirm({ title: `Mark ${pendingItems.length} items correct?`, confirmLabel: 'Mark correct', message: 'Use this only after checking the student\'s responses. You can still change any item afterwards.' }))) return;
                          const ids = new Set(pendingItems.map((i) => i.questionId));
                          updateGradingItems(items.map((i) => (ids.has(i.questionId) ? applyAction(i, { type: 'mark-correct' }, qById.get(i.questionId), template.rules) : i)));
                        }}
                      >
                        Mark remaining items correct
                      </Button>
                    )}
                  </div>
                  <ul className="space-y-2">
                    {list.map((i) => (
                      <ItemCard key={i.questionId} item={i} q={qById.get(i.questionId)} act={(a) => act(i.questionId, a)} allowPartial={template.rules.allowPartialCredit} />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>

          <Card title="Comments and notes">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={template.hasComments ? 'Comments (from the assessment’s comments section)' : 'Comments'} htmlFor="gr-comments">
                <Textarea id="gr-comments" rows={3} value={comments} onChange={(e) => setComments(e.target.value)} />
              </Field>
              <Field label="Private notes" htmlFor="gr-notes">
                <Textarea id="gr-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
            </div>
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
          <Card title="Result" bodyClassName="p-4">
            <p className="text-[28px] font-semibold text-heading">
              {calc.totals.score} <span className="text-[16px] font-normal text-muted">/ {calc.totals.max}</span>
            </p>
            <p className="text-[13px] text-soft">{calc.totals.percent !== null ? `${calc.totals.percent}%` : 'No percentage (nothing counted yet)'}</p>
            {counts('uncertain') > 0 && (
              <p className="mt-1 text-[12px] text-amber-ink">
                Provisional: {counts('uncertain')} answer{counts('uncertain') === 1 ? '' : 's'} still need{counts('uncertain') === 1 ? 's' : ''} review. Their proposed scores are included until you decide.
              </p>
            )}
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[12.5px]">
              <dt className="text-muted">Correct</dt>
              <dd className="text-right">{calc.totals.correct}</dd>
              <dt className="text-muted">Incorrect</dt>
              <dd className="text-right">{calc.totals.incorrect}</dd>
              <dt className="text-muted">Partly correct</dt>
              <dd className="text-right">
                {calc.totals.partial}
                {calc.totals.partialCredit > 0 && ` (${calc.totals.partialCredit} pts)`}
              </dd>
              <dt className="text-muted">Unanswered</dt>
              <dd className="text-right">{calc.totals.unanswered}</dd>
              <dt className="text-muted">Skipped (not counted)</dt>
              <dd className="text-right">{calc.totals.excluded}</dd>
              <dt className="text-muted">Not yet scored</dt>
              <dd className="text-right">{calc.totals.ungraded}</dd>
            </dl>
            <div className="mt-4 border-t border-line pt-3">
              <p className="text-[12px] font-semibold tracking-wide text-muted uppercase">Sections</p>
              <ul className="mt-1 space-y-1 text-[12.5px]">
                {calc.sections.map((s) => (
                  <li key={s.sectionId} className="flex justify-between gap-2">
                    <span className="truncate">{s.name}</span>
                    <span className="whitespace-nowrap">
                      {s.score}/{s.max}
                      {s.percent !== null && <span className="text-muted"> · {s.percent}%</span>}
                    </span>
                  </li>
                ))}
              </ul>
              {calc.tasks.length > 0 && (
                <>
                  <p className="mt-3 text-[12px] font-semibold tracking-wide text-muted uppercase">Tasks</p>
                  <ul className="mt-1 space-y-1 text-[12.5px]">
                    {calc.tasks.map((t) => (
                      <li key={t.taskId} className="flex justify-between gap-2">
                        <span className="truncate">{t.name}</span>
                        <span className="whitespace-nowrap">
                          {t.score}/{t.max}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            <details className="mt-3 text-[12px] text-muted">
              <summary className="cursor-pointer text-soft">How this is calculated</summary>
              <p className="mt-1">
                Score = the sum of each answer's points. Maximum = the points of every answer that is counted ({template.rules.unanswered === 'exclude' ? 'unanswered questions and ' : ''}skipped answers are left out). Percentage = score ÷ maximum × 100, rounded to{' '}
                {template.rules.percentDecimals} decimal place{template.rules.percentDecimals === 1 ? '' : 's'}. Partial credit {template.rules.allowPartialCredit ? 'is allowed' : 'is turned off'}.
              </p>
            </details>
          </Card>

          <Card bodyClassName="p-4 space-y-3">
            {submitted && problems.length > 0 && (
              <Notice tone="red" icon={AlertTriangle} title="Before saving">
                <ul className="list-disc pl-4">
                  {problems.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </Notice>
            )}
            {!submitted && blockers.length > 0 && <p className="text-[12.5px] text-amber-ink">{blockers.join(' ')}</p>}
            {g.file && (
              <Checkbox checked={keepPdf} onChange={setKeepPdf} label="Keep a copy of this document" description="Stored in this browser only, not in backups. Otherwise it is discarded after saving." />
            )}
            <Button className="w-full" variant="primary" icon={Save} disabled={saving} onClick={() => void save()}>
              Finalize and save
            </Button>
            <p className="text-[12px] text-muted">Saving adds a new result. It never replaces an earlier result.</p>
          </Card>
        </aside>
      </div>
      {skillOffer && <SkillOffer assessment={skillOffer} onDone={() => finish(skillOffer.id)} />}
    </>
  );
}

function ItemCard({ item, q, act, allowPartial }: { item: GradedItem; q: TemplateQuestion | undefined; act: (a: ReviewAction) => void; allowPartial: boolean }) {
  const [mode, setMode] = useState<'none' | 'correct' | 'score'>('none');
  const [text, setText] = useState(item.response ?? item.recognized ?? '');
  const [score, setScore] = useState(item.score !== null ? String(item.score) : '');
  const uncertain = item.status === 'uncertain';
  const isChoice = item.kind === 'multiple-choice' || item.kind === 'true-false';
  const label = (v: string | null) => (v === null ? '—' : item.kind === 'true-false' ? (v === 'T' ? 'True' : v === 'F' ? 'False' : v) : v);
  return (
    <li className={cx('rounded-md border bg-surface p-3', uncertain ? 'border-amber/60' : 'border-line')}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="w-12 shrink-0 text-[15px] font-semibold text-heading">{item.label}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={item.status} />
            <Badge>{KIND_LABELS[item.kind]}</Badge>
            {item.corrected && <Badge tone="navy">Corrected by you</Badge>}
          </div>
          {item.prompt && <p className="mt-1 text-[13px] text-soft">{item.prompt}</p>}
          <div className="mt-2 grid gap-3 sm:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
            <div>
              {item.crop ? (
                <img src={item.crop} alt={`Answer area for question ${item.label}`} className="max-h-28 w-full rounded border border-line bg-white object-contain" />
              ) : (
                <div className="flex h-12 items-center justify-center rounded border border-dashed border-line text-[12px] text-muted">No image</div>
              )}
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px]">
              <dt className="text-muted">Read as</dt>
              <dd>
                {item.source === 'none' ? (
                  <span className="text-muted">Nothing read</span>
                ) : item.blank && item.recognized === null ? (
                  <span className="text-muted">Looks blank</span>
                ) : (
                  <>
                    <span className="font-mono font-medium text-heading">{label(item.recognized)}</span>{' '}
                    <span className="text-[12px]">
                      <ConfidenceText value={item.confidence} />
                    </span>
                  </>
                )}
              </dd>
              {item.response !== item.recognized && (
                <>
                  <dt className="text-muted">Your entry</dt>
                  <dd className="font-mono font-medium text-heading">{label(item.response)}</dd>
                </>
              )}
              <dt className="text-muted">Correct answer</dt>
              <dd>{item.expected.length ? item.expected.map(label).join(' or ') : <span className="text-muted">{item.kind === 'written' || item.kind === 'item' ? 'Scored by you' : 'No answer key: score it yourself'}</span>}</dd>
              <dt className="text-muted">Score</dt>
              <dd>
                <span className="font-semibold">{item.score === null ? '—' : item.score}</span> / {item.points} <span className="text-muted">· {OUTCOME_LABEL[item.outcome]}</span>
                {uncertain && item.score !== null && <span className="ml-1 text-[12px] text-amber-ink">(proposed)</span>}
              </dd>
            </dl>
          </div>
          {item.reasons.length > 0 && <p className="mt-2 text-[12.5px] text-muted">{item.reasons.join(' ')}</p>}
          {q?.rubric && q.rubric.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {q.rubric.map((r, k) => (
                <Button key={k} size="sm" onClick={() => act({ type: 'set-score', score: r.points })}>
                  {r.label || 'Level'} · {r.points}
                </Button>
              ))}
            </div>
          )}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {uncertain && item.score !== null && (
              <Button size="sm" variant="primary" icon={Check} onClick={() => act({ type: 'accept' })}>
                Accept
              </Button>
            )}
            {item.kind !== 'written' && item.kind !== 'item' && (
              <Button size="sm" icon={PenLine} onClick={() => setMode(mode === 'correct' ? 'none' : 'correct')}>
                {item.source === 'none' ? 'Enter answer' : 'Correct the answer'}
              </Button>
            )}
            <Button size="sm" icon={Check} onClick={() => act({ type: 'mark-correct' })}>
              Mark correct
            </Button>
            <Button size="sm" icon={X} onClick={() => act({ type: 'mark-incorrect' })}>
              Mark incorrect
            </Button>
            <Button size="sm" onClick={() => setMode(mode === 'score' ? 'none' : 'score')}>
              {allowPartial ? 'Partly correct / enter score' : 'Enter score'}
            </Button>
            <Button size="sm" icon={CircleSlash} onClick={() => act({ type: 'mark-unanswered' })}>
              Unanswered
            </Button>
            <Button size="sm" variant="ghost" icon={SkipForward} onClick={() => act({ type: 'skip' })}>
              Skip
            </Button>
          </div>
          {mode === 'correct' && (
            <form
              className="mt-2 flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                act({ type: 'correct-response', response: text });
                setMode('none');
              }}
            >
              {isChoice ? (
                <select aria-label={`Answer for question ${item.label}`} className="input h-8 w-48 appearance-auto" value={text} onChange={(e) => setText(e.target.value)}>
                  <option value="">Unanswered</option>
                  {(q?.options ?? []).map((o) => (
                    <option key={o} value={o}>
                      {label(o)}
                    </option>
                  ))}
                </select>
              ) : (
                <input aria-label={`What the student wrote for question ${item.label}`} className="input h-8 w-64" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type exactly what the student wrote" />
              )}
              <Button size="sm" type="submit" variant="primary">
                Save answer
              </Button>
            </form>
          )}
          {mode === 'score' && (
            <form
              className="mt-2 flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                act({ type: allowPartial ? 'mark-partial' : 'set-score', score: Number(score) });
                setMode('none');
              }}
            >
              <input aria-label={`Score for question ${item.label}`} type="number" min={0} max={item.points} step={allowPartial ? 0.5 : item.points} className="input h-8 w-24" value={score} onChange={(e) => setScore(e.target.value)} />
              <span className="text-[13px] text-muted">of {item.points}</span>
              <Button size="sm" type="submit" variant="primary" disabled={score === ''}>
                Save score
              </Button>
            </form>
          )}
        </div>
      </div>
    </li>
  );
}

/** Optional, teacher-chosen Skill Tracker updates after saving phonics results. Nothing is changed unless chosen. */
function SkillOffer({ assessment, onDone }: { assessment: Assessment; onDone: () => void }) {
  const { toast } = useUi();
  const { byCategory } = useSkillCatalog();
  const latest = useLiveQuery(async () => {
    const recs = await db.skillRecords.where('studentId').equals(assessment.studentId).toArray();
    const m = new Map<string, SkillStatus>();
    for (const r of recs.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))) m.set(r.skillId, r.status);
    return m;
  }, [assessment.studentId]);
  const rows = (assessment.imported?.sections ?? [])
    .filter((s) => s.skillSet)
    .map((s) => ({ s, set: PHONICS_SKILL_SETS.find((k) => k.id === s.skillSet)! }))
    .filter((r) => r.set);
  const [choice, setChoice] = useState<Record<string, SkillStatus | ''>>({});
  const save = async () => {
    let n = 0;
    for (const [skillId, status] of Object.entries(choice)) {
      if (!status) continue;
      await recordSkillStatus({ studentId: assessment.studentId, skillId, status, date: assessment.date, note: `Set by the teacher after the imported assessment “${assessment.imported?.templateName}”.` });
      n++;
    }
    if (n) toast(`${n} skill status${n === 1 ? '' : 'es'} updated`);
    onDone();
  };
  return (
    <Modal
      open
      onClose={onDone}
      size="lg"
      title="Update the Skill Tracker? (optional)"
      description="Statuses are never changed automatically. Choose a new status only where the result supports it."
      footer={
        <>
          <Button onClick={onDone}>Skip</Button>
          <Button variant="primary" onClick={() => void save()} disabled={!Object.values(choice).some(Boolean)}>
            Save chosen statuses
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {rows.map(({ s, set }) => {
          const skills = set.trackerCategories.flatMap((c) => byCategory(c));
          return (
            <div key={s.sectionId}>
              <p className="text-[13px] font-semibold text-heading">
                {s.name} · {s.score}/{s.max}
                {s.percent !== null ? ` (${s.percent}%)` : ''}
              </p>
              <p className="text-[12px] text-muted">Skill set {set.id}: {set.name}</p>
              <ul className="mt-1 divide-y divide-line rounded-md border border-line">
                {skills.map((k) => (
                  <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[13px]">
                    <span>
                      {k.name} <span className="text-[12px] text-muted">· now {SKILL_STATUS_META[latest?.get(k.id) ?? 'not-introduced'].label}</span>
                    </span>
                    <Select aria-label={`New status for ${k.name}`} className="h-8 w-44" value={choice[k.id] ?? ''} onChange={(e) => setChoice({ ...choice, [k.id]: e.target.value as SkillStatus | '' })}>
                      <option value="">Don't change</option>
                      {SKILL_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {SKILL_STATUS_META[st].label}
                        </option>
                      ))}
                    </Select>
                  </li>
                ))}
                {skills.length === 0 && <li className="px-3 py-1.5 text-[12.5px] text-muted">No Skill Tracker skills are linked to this skill set.</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
