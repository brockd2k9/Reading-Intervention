import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { FileScan, Info, SlidersHorizontal } from 'lucide-react';
import { db } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import type { Assessment } from '../../lib/types';
import type { GradedItem, ImportedDetails } from '../../lib/importer/types';
import { applyAction, calculate, type ReviewAction } from '../../lib/importer/grading';
import { formLabel, updateImportedItems } from '../../lib/importer/store';
import { skillSetName } from '../../lib/importer/skillSets';
import { Badge, Button, Card, Input, Notice, cx } from '../../components/ui';
import { OUTCOME_LABEL, StatusBadge } from './parts';
import { KIND_LABELS } from './TemplateEditor';

const SOURCE_LABEL: Record<ImportedDetails['sourceKind'], string> = {
  text: 'PDF with selectable text',
  scan: 'Scanned PDF (read with text recognition)',
  form: 'Fillable PDF form',
  image: 'Image',
  manual: 'Entered by hand',
  mixed: 'Mixed (text and scanned pages)',
};

export const pctText = (p: number | null) => (p === null ? '—' : `${p}%`);
export const scoreText = (score: number, max: number) => `${score} / ${max}`;

export function ImportedSummaryCards({ details }: { details: ImportedDetails }) {
  const t = details.totals;
  return (
    <div className="grid gap-3 sm:grid-cols-4">
      {[
        { label: 'Total score', value: scoreText(t.score, t.max) },
        { label: 'Percent', value: pctText(t.percent) },
        { label: 'Correct', value: `${t.correct}${t.partial ? ` (+${t.partial} partly)` : ''}` },
        { label: 'Incorrect / unanswered', value: `${t.incorrect} / ${t.unanswered}` },
      ].map((s) => (
        <div key={s.label} className="rounded-md border border-line bg-surface p-3">
          <div className="text-[12px] text-muted">{s.label}</div>
          <div className="mt-0.5 text-lg font-semibold text-heading tabular-nums">{s.value}</div>
        </div>
      ))}
    </div>
  );
}

/** Detail view for an assessment saved through the Assessment Importer. */
export function ImportedResultView({ a }: { a: Assessment }) {
  const d = a.imported!;
  const { fmt } = useSettings();
  const { toast, confirm } = useUi();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<GradedItem[]>(d.items);
  const [error, setError] = useState('');
  const items = editing ? draft : d.items;
  const calc = useMemo(() => (editing ? calculate(draft, { sections: d.sections.map((s) => ({ id: s.sectionId, name: s.name, skillSet: s.skillSet, category: s.category, tasks: d.tasks.filter((t) => t.sectionId === s.sectionId).map((t) => ({ id: t.taskId, name: t.name })) })) }, d.rules) : d), [editing, draft, d]);
  const shown: ImportedDetails = { ...d, ...calc, items };

  const others = useLiveQuery(
    async () => (await db.assessments.where('studentId').equals(a.studentId).toArray()).filter((x) => x.imported?.importTemplateId === d.importTemplateId).sort((x, y) => x.date.localeCompare(y.date) || x.createdAt.localeCompare(y.createdAt)),
    [a.studentId, d.importTemplateId],
  );
  const doc = useLiveQuery(async () => (d.sourceDocumentId ? ((await db.importDocuments.get(d.sourceDocumentId)) ?? null) : null), [d.sourceDocumentId]);

  const act = (i: number, action: ReviewAction) => {
    try {
      setError('');
      setDraft((list) => list.map((x, k) => (k === i ? applyAction(x, action, undefined, d.rules) : x)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const save = async () => {
    const before = d.totals;
    const after = calc.totals;
    const ok = await confirm({
      title: 'Save score changes?',
      confirmLabel: 'Save changes',
      message: (
        <p>
          The total changes from {scoreText(before.score, before.max)} to {scoreText(after.score, after.max)}. Only this assessment is updated; the change is marked as a teacher adjustment.
        </p>
      ),
    });
    if (!ok) return;
    try {
      await updateImportedItems(a.id, draft);
      setEditing(false);
      toast('Scores updated');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const openSource = () => {
    if (!doc) return;
    const url = URL.createObjectURL(doc.data.type ? doc.data : new Blob([doc.data], { type: doc.mime || 'application/pdf' }));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <div className="space-y-5">
      <Card
        title={
          <span className="flex flex-wrap items-center gap-2">
            <FileScan size={16} aria-hidden /> {d.templateName}
            {d.form && <Badge tone="navy">{formLabel(d.form)}</Badge>}
            {d.adjustedAt && <Badge tone="amber">Adjusted {fmt(d.adjustedAt)}</Badge>}
          </span>
        }
        description="Imported and graded with the Assessment Importer, then reviewed by the teacher."
      >
        <ImportedSummaryCards details={shown} />
        {d.documentScore && (
          <p className="mt-3 text-[12.5px] text-muted">
            Score written on the paper: “{d.documentScore.text}” (shown for reference only; the score above comes from the reviewed items).
          </p>
        )}
      </Card>

      <Card title="Sections" bodyClassName="p-0">
        <table className="table-base">
          <thead>
            <tr>
              <th>Section</th>
              <th>Skill set / category</th>
              <th className="text-right">Score</th>
              <th className="text-right">Percent</th>
              <th className="text-right">Correct</th>
              <th className="text-right">Incorrect</th>
              <th className="text-right">Unanswered</th>
            </tr>
          </thead>
          <tbody>
            {shown.sections.map((s) => (
              <tr key={s.sectionId}>
                <td className="font-medium text-heading">{s.name}</td>
                <td className="text-soft">{s.skillSet ? skillSetName(s.skillSet) : (s.category ?? '—')}</td>
                <td className="text-right tabular-nums">{scoreText(s.score, s.max)}</td>
                <td className="text-right tabular-nums">{pctText(s.percent)}</td>
                <td className="text-right tabular-nums">{s.correct + (s.partial ? ` (+${s.partial})` : '')}</td>
                <td className="text-right tabular-nums">{s.incorrect}</td>
                <td className="text-right tabular-nums">{s.unanswered}</td>
              </tr>
            ))}
            {shown.tasks.map((t) => (
              <tr key={t.taskId} className="text-[13px]">
                <td className="pl-8 text-soft">↳ {t.name}</td>
                <td />
                <td className="text-right tabular-nums">{scoreText(t.score, t.max)}</td>
                <td className="text-right tabular-nums">{pctText(t.percent)}</td>
                <td colSpan={3} />
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card
        title="Question-level results"
        description={editing ? 'Change any score, then save. Totals update as you go.' : `${d.review.auto} graded automatically · ${d.review.confirmed} confirmed · ${d.review.manual} graded by hand · ${d.review.corrected} corrected by the teacher`}
        actions={
          editing ? (
            <>
              <Button variant="ghost" onClick={() => { setEditing(false); setDraft(d.items); setError(''); }}>Cancel</Button>
              <Button variant="primary" onClick={save}>Save changes</Button>
            </>
          ) : (
            <Button icon={SlidersHorizontal} onClick={() => { setDraft(d.items); setEditing(true); }}>Adjust scores</Button>
          )
        }
        bodyClassName="p-0"
      >
        {error && <div className="px-5 pt-3"><Notice tone="red">{error}</Notice></div>}
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>#</th>
                <th>Type</th>
                <th>Student answer</th>
                <th>Answer key</th>
                <th>Result</th>
                <th className="text-right">Points</th>
                <th>Grading</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i, k) => (
                <tr key={i.questionId}>
                  <td className="font-medium text-heading">{i.label}</td>
                  <td className="text-[12.5px] text-soft">{KIND_LABELS[i.kind]}</td>
                  <td className="max-w-[220px]">
                    <span className={cx(i.response === null && 'text-muted')}>{i.response ?? (i.blank ? 'Blank' : '—')}</span>
                    {i.corrected && i.recognized !== null && i.recognized !== i.response && (
                      <span className="block text-[11.5px] text-muted">Read as “{i.recognized}”</span>
                    )}
                    {i.note && <span className="block text-[11.5px] text-muted">Note: {i.note}</span>}
                  </td>
                  <td className="max-w-[180px] text-soft">{i.expected.length ? i.expected.join(' / ') : <span className="text-muted">No key</span>}</td>
                  <td>{OUTCOME_LABEL[i.outcome]}</td>
                  <td className="text-right tabular-nums">
                    {editing && i.status !== 'excluded' ? (
                      <Input
                        aria-label={`Points for question ${i.label}`}
                        type="number"
                        min={0}
                        max={i.points}
                        step="any"
                        className="w-20 text-right"
                        defaultValue={i.score ?? ''}
                        onBlur={(e) => {
                          const v = e.currentTarget.value.trim();
                          if (v === '' || Number(v) === i.score) return;
                          act(k, { type: 'set-score', score: Number(v) });
                        }}
                      />
                    ) : i.score === null ? (
                      '—'
                    ) : (
                      `${i.score} / ${i.points}`
                    )}
                  </td>
                  <td>
                    <span className="flex flex-wrap items-center gap-1">
                      <StatusBadge status={i.status} />
                      {i.corrected && <Badge tone="navy">Corrected</Badge>}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {others && others.length > 1 && (
        <Card title="Comparison with other attempts" description={`${d.templateName} results for this student, oldest first.`} bodyClassName="p-0">
          <table className="table-base">
            <thead>
              <tr>
                <th>Date</th>
                <th>Form</th>
                <th className="text-right">Score</th>
                <th className="text-right">Percent</th>
                <th className="text-right">Change</th>
              </tr>
            </thead>
            <tbody>
              {others.map((o, k) => {
                const t = o.imported!.totals;
                const prev = k > 0 ? others[k - 1].imported!.totals.percent : null;
                const diff = prev !== null && t.percent !== null ? Math.round((t.percent - prev) * 10) / 10 : null;
                return (
                  <tr key={o.id} className={o.id === a.id ? 'bg-surface-2' : undefined}>
                    <td>
                      <a href={`#/assessments/${o.id}`} className="text-blue-ink hover:underline">{fmt(o.date)}</a>
                      {o.id === a.id && <Badge tone="blue" className="ml-2">Viewing</Badge>}
                    </td>
                    <td>{o.imported!.form || '—'}</td>
                    <td className="text-right tabular-nums">{scoreText(t.score, t.max)}</td>
                    <td className="text-right tabular-nums">{pctText(t.percent)}</td>
                    <td className="text-right tabular-nums">{diff === null ? '' : `${diff > 0 ? '+' : ''}${diff} pts`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {new Set(others.map((o) => o.imported!.form)).size > 1 && (
            <p className="flex items-start gap-2 border-t border-line px-5 py-3 text-[12.5px] text-muted">
              <Info size={14} className="mt-0.5 shrink-0" aria-hidden />
              These results come from different forms. Forms are not assumed to be equal in difficulty, so changes between forms may reflect the form as well as the student.
            </p>
          )}
        </Card>
      )}

      <Card title="Source">
        <dl className="grid gap-x-4 gap-y-1.5 text-[13px] sm:grid-cols-[auto_minmax(0,1fr)]">
          <dt className="text-muted">Document</dt>
          <dd>{d.sourceFileName ?? '—'}</dd>
          <dt className="text-muted">Read from</dt>
          <dd>{SOURCE_LABEL[d.sourceKind]}</dd>
          <dt className="text-muted">Graded</dt>
          <dd>{fmt(d.gradedAt)}</dd>
          <dt className="text-muted">Stored PDF</dt>
          <dd>
            {doc ? (
              <Button size="sm" onClick={openSource}>Open the stored copy</Button>
            ) : (
              'Not stored (only the results were saved)'
            )}
          </dd>
        </dl>
        {d.comments && <p className="mt-3 text-sm whitespace-pre-wrap text-ink">{d.comments}</p>}
      </Card>
    </div>
  );
}
