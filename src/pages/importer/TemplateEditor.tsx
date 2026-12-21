import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, ArrowDown, ArrowUp, ChevronDown, ChevronRight, Info, Plus, Save, Trash2 } from 'lucide-react';
import { db, newId } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import { navigate } from '../../app/router';
import { Badge, Button, Card, Checkbox, Field, Input, Notice, PageHeader, Select, Spinner, Textarea, cx } from '../../components/ui';
import type { ImportAssessmentType, ImportTemplate, PunctuationRule, QuestionKind, TemplateQuestion, TemplateSection } from '../../lib/importer/types';
import { PHONICS_SKILL_SETS } from '../../lib/importer/skillSets';
import { parseAccepted } from '../../lib/importer/recognize';
import { TYPE_LABELS, saveImportTemplate, sectionMax, storeDocument, templateMax, validateTemplate } from '../../lib/importer/store';
import { openDocument } from '../../lib/importer/document';
import { canvasToDataUrl, releaseCanvas } from '../../lib/importer/analyze';
import { clearFile, setTemplateDraft, useImportSession, type TemplateDraft } from './session';
import { CertaintyBadge, PagePreview, type Highlight } from './parts';

export const KIND_LABELS: Record<QuestionKind, string> = {
  'multiple-choice': 'Multiple choice',
  'true-false': 'True / false',
  'short-text': 'Short answer',
  spelling: 'Spelling word',
  numeric: 'Number',
  written: 'Written response (teacher scores)',
  item: 'Oral / observed item (teacher marks)',
};

/** Review of a newly recognized template (from the session draft). */
export function TemplateReviewPage() {
  const { templateDraft } = useImportSession();
  if (!templateDraft) {
    return (
      <>
        <PageHeader title="Review template" crumbs={[{ label: 'Assessment Importer', href: '#/importer' }, { label: 'Review template' }]} />
        <Notice tone="amber" icon={Info}>
          There is no template waiting for review. <a href="#/importer" className="underline">Import a blank assessment</a> to start.
        </Notice>
      </>
    );
  }
  return <TemplateEditor draft={templateDraft} isNew />;
}

/** Editing a saved template. */
export function TemplateEditPage({ id }: { id: string }) {
  const t = useLiveQuery(async () => (await db.importTemplates.get(id)) ?? null, [id]);
  const [pages, setPages] = useState<TemplateDraft['pages']>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!t?.sourceDocumentId) return;
      const doc = await db.importDocuments.get(t.sourceDocumentId);
      if (!doc) return;
      const src = await openDocument(new Uint8Array(await doc.data.arrayBuffer()), doc.fileName);
      try {
        const out: TemplateDraft['pages'] = [];
        for (let i = 0; i < Math.min(src.numPages, 20); i++) {
          const c = await src.render(i, 1000);
          out.push({ layout: { page: i, aspect: c.height / c.width, source: 'text', lines: [], blanks: [], ocrConfidence: null, rotation: 0 }, preview: canvasToDataUrl(c), previewWidth: c.width, previewHeight: c.height });
          releaseCanvas(c);
        }
        if (!cancelled) setPages(out);
      } finally {
        src.destroy();
      }
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [t?.sourceDocumentId]);
  if (t === undefined) return <Spinner />;
  if (t === null)
    return (
      <Notice tone="amber" icon={AlertTriangle}>
        This template no longer exists. <a href="#/importer?tab=templates" className="underline">Back to templates</a>
      </Notice>
    );
  const draft: TemplateDraft = {
    recognition: { template: t, evidence: Object.fromEntries(t.questions.filter((q) => q.answerRegion).map((q) => [q.id, q.answerRegion!])), title: { certainty: 'high', notes: [] }, type: { certainty: 'high', notes: [], scores: {} }, form: null, issues: [], pages: [] },
    pages,
    warnings: [],
    usedOcr: false,
    file: null,
  };
  return <TemplateEditor key={t.id + pages.length} draft={draft} isNew={false} />;
}

function TemplateEditor({ draft, isNew }: { draft: TemplateDraft; isNew: boolean }) {
  const { settings } = useSettings();
  const { toast, confirm } = useUi();
  const rec = draft.recognition;
  const [t, setT] = useState<ImportTemplate>(() => structuredClone(rec.template));
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(() => new Set(rec.template.questions.filter((q) => q.detection?.certainty === 'low').map((q) => q.id)));
  const [keepPdf, setKeepPdf] = useState(settings.importer.keepSourceDocuments);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(0);
  const evidence = rec.evidence;

  const update = (patch: Partial<ImportTemplate>) => setT((x) => ({ ...x, ...patch }));
  const updSection = (id: string, patch: Partial<TemplateSection>) => update({ sections: t.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  const updQuestion = (id: string, patch: Partial<TemplateQuestion>) => update({ questions: t.questions.map((q) => (q.id === id ? { ...q, ...patch } : q)) });
  const moveSection = (id: string, dir: -1 | 1) => {
    const i = t.sections.findIndex((s) => s.id === id);
    const j = i + dir;
    if (j < 0 || j >= t.sections.length) return;
    const s = [...t.sections];
    [s[i], s[j]] = [s[j], s[i]];
    update({ sections: s });
  };
  const moveQuestion = (id: string, dir: -1 | 1) => {
    const q = t.questions.find((x) => x.id === id)!;
    const same = t.questions.filter((x) => x.sectionId === q.sectionId);
    const k = same.indexOf(q);
    const other = same[k + dir];
    if (!other) return;
    const qs = [...t.questions];
    const a = qs.indexOf(q);
    const b = qs.indexOf(other);
    [qs[a], qs[b]] = [qs[b], qs[a]];
    update({ questions: qs });
  };
  const addSection = () => {
    const id = `sec-${newId()}`;
    update({ sections: [...t.sections, { id, name: `Section ${t.sections.length + 1}`, tasks: [] }] });
  };
  const deleteSection = async (s: TemplateSection) => {
    const n = t.questions.filter((q) => q.sectionId === s.id).length;
    if (n && !(await confirm({ title: `Remove “${s.name}”?`, tone: 'danger', confirmLabel: 'Remove section', message: `Its ${n} question${n === 1 ? '' : 's'} will also be removed from the template.` }))) return;
    update({ sections: t.sections.filter((x) => x.id !== s.id), questions: t.questions.filter((q) => q.sectionId !== s.id) });
  };
  const addQuestion = (sectionId: string) => {
    const nums = t.questions.map((q) => parseInt(q.label, 10)).filter((n) => Number.isFinite(n));
    const id = `q-${newId()}`;
    const last = [...t.questions].reverse().find((q) => q.sectionId === sectionId);
    const q: TemplateQuestion = { id, sectionId, label: String((nums.length ? Math.max(...nums) : 0) + 1), prompt: '', kind: last?.kind ?? 'short-text', points: last?.points ?? 1 };
    const qs = [...t.questions];
    const at = last ? qs.indexOf(last) + 1 : qs.length;
    qs.splice(at, 0, q);
    update({ questions: qs });
    setOpen((o) => new Set(o).add(id));
  };

  const highlights: Highlight[] = useMemo(() => {
    const out: Highlight[] = [];
    for (const s of t.sections) if (evidence[s.id]) out.push({ id: s.id, box: evidence[s.id], tone: 'navy', label: s.name });
    for (const q of t.questions) {
      const box = q.answerRegion ?? evidence[q.id];
      if (!box) continue;
      const c = q.detection?.certainty;
      out.push({ id: q.id, box, tone: c === 'low' ? 'red' : c === 'medium' ? 'amber' : 'blue', label: `Question ${q.label}` });
    }
    if (evidence.title) out.push({ id: 'title', box: evidence.title, tone: rec.title.certainty === 'high' ? 'sage' : 'amber', label: 'Title' });
    return out;
  }, [t, evidence, rec.title.certainty]);

  const select = (id: string) => {
    setSelected(id);
    const q = t.questions.find((x) => x.id === id);
    const box = q?.answerRegion ?? evidence[id];
    if (box) setPage(box.page);
    if (q) {
      setOpen((o) => new Set(o).add(id));
      document.getElementById(`qrow-${id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  };

  const save = async () => {
    const errs = validateTemplate(t);
    setErrors(errs);
    if (errs.length) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setSaving(true);
    try {
      let rec2 = t;
      if (isNew && draft.file && keepPdf) {
        const doc = await storeDocument({ kind: 'template-source', templateId: t.id, fileName: draft.file.name, size: draft.file.size, mime: draft.file.type === 'pdf' ? 'application/pdf' : `image/${draft.file.type}`, data: new Blob([draft.file.bytes.slice()]) });
        rec2 = { ...t, sourceDocumentId: doc.id };
      }
      await saveImportTemplate(rec2);
      if (isNew) {
        setTemplateDraft(null);
        clearFile(); // the processed PDF is no longer needed in memory
      }
      toast(isNew ? 'Template saved' : 'Template updated');
      navigate('/importer?tab=templates');
    } catch (e) {
      setErrors([e instanceof Error ? e.message : String(e)]);
    } finally {
      setSaving(false);
    }
  };

  const total = templateMax(t);
  const unkeyed = t.questions.filter((q) => !['written', 'item'].includes(q.kind) && !q.answerKey?.accepted.length).length;
  const flagged = t.questions.filter((q) => q.detection && q.detection.certainty !== 'high').length;
  const pg = draft.pages[page];

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Assessment Importer', href: '#/importer' }, { label: 'Templates', href: '#/importer?tab=templates' }, { label: isNew ? 'Review new template' : 'Edit template' }]}
        title={isNew ? 'Review the recognized template' : `Edit “${rec.template.name}”`}
        description={
          isNew
            ? 'Check everything below against the page. Items marked “Check this” or “Please confirm” were uncertain. Nothing is saved until you choose Save template.'
            : 'Changes apply to future grading. Results already saved keep the questions and answers they were graded with.'
        }
        actions={
          <>
            <Button
              onClick={async () => {
                if (isNew && !(await confirm({ title: 'Discard this template?', confirmLabel: 'Discard', tone: 'danger', message: 'The recognized structure will be lost. Nothing has been saved.' }))) return;
                if (isNew) {
                  setTemplateDraft(null);
                  clearFile();
                }
                navigate(isNew ? '/importer' : '/importer?tab=templates');
              }}
            >
              {isNew ? 'Discard' : 'Cancel'}
            </Button>
            <Button variant="primary" icon={Save} disabled={saving} onClick={() => void save()}>
              Save template
            </Button>
          </>
        }
      />

      {errors.length > 0 && (
        <div className="mb-4">
          <Notice tone="red" icon={AlertTriangle} title="Fix these before saving">
            <ul className="list-disc pl-5">
              {errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </Notice>
        </div>
      )}
      {(draft.warnings.length > 0 || rec.issues.length > 0) && (
        <div className="mb-4">
          <Notice tone="amber" icon={AlertTriangle} title="Points to check">
            <ul className="list-disc space-y-0.5 pl-5">
              {[...draft.warnings, ...rec.issues].map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </Notice>
        </div>
      )}

      <div className={cx('grid gap-5', draft.pages.length ? 'xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)]' : '')}>
        {draft.pages.length > 0 && (
          <div className="xl:sticky xl:top-4 xl:self-start">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[13px] font-medium text-heading">
                Page {page + 1} of {draft.pages.length}
                {pg?.layout.source === 'ocr' && <span className="ml-2 font-normal text-muted">Scanned · recognition estimate {pg.layout.ocrConfidence}%</span>}
              </p>
              <div className="flex gap-1">
                <Button size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
                  Previous
                </Button>
                <Button size="sm" disabled={page >= draft.pages.length - 1} onClick={() => setPage(page + 1)}>
                  Next
                </Button>
              </div>
            </div>
            {pg && <PagePreview src={pg.preview} width={pg.previewWidth} height={pg.previewHeight} page={page} highlights={highlights} selected={selected} onSelect={select} label={`Page ${page + 1} of the assessment`} />}
            <p className="mt-2 text-[12px] text-muted">
              <span className="mr-3 inline-block h-2.5 w-2.5 rounded-sm border-2 border-blue align-middle" /> detected
              <span className="mx-3 inline-block h-2.5 w-2.5 rounded-sm border-2 border-amber align-middle" /> please confirm
              <span className="mx-3 inline-block h-2.5 w-2.5 rounded-sm border-2 border-danger align-middle" /> check this
            </p>
          </div>
        )}

        <div className="min-w-0 space-y-5">
          <Card title="Assessment details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={<span className="flex items-center gap-2">Name {isNew && <CertaintyBadge certainty={rec.title.certainty} />}</span>} hint={isNew ? rec.title.notes.join(' ') : undefined} required htmlFor="tpl-name">
                <Input id="tpl-name" value={t.name} onChange={(e) => update({ name: e.target.value })} />
              </Field>
              <Field label={<span className="flex items-center gap-2">Assessment type {isNew && <CertaintyBadge certainty={rec.type.certainty} />}</span>} hint={isNew ? rec.type.notes.join(' ') : undefined} htmlFor="tpl-type">
                <Select id="tpl-type" value={t.type} onChange={(e) => update({ type: e.target.value as ImportAssessmentType })}>
                  {Object.entries(TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Form or version" hint="For example “Form A”. Results from different forms are never treated as equivalent." htmlFor="tpl-form">
                <Input id="tpl-form" value={t.form} onChange={(e) => update({ form: e.target.value })} placeholder="Optional" />
              </Field>
              <Field label="Description" htmlFor="tpl-desc">
                <Input id="tpl-desc" value={t.description ?? ''} onChange={(e) => update({ description: e.target.value || undefined })} placeholder="Optional" />
              </Field>
              <Field label="Scoring instructions" className="sm:col-span-2" htmlFor="tpl-instr" hint="Shown while grading and on reports.">
                <Textarea id="tpl-instr" rows={2} value={t.scoringInstructions ?? ''} onChange={(e) => update({ scoringInstructions: e.target.value || undefined })} />
              </Field>
              <div className="sm:col-span-2">
                <Checkbox checked={t.hasComments} onChange={(v) => update({ hasComments: v })} label="This assessment has a comments section" description="A comments box is offered while grading." />
              </div>
            </div>
          </Card>

          <Card title="Scoring rules" description="Used whenever a copy is graded with this template.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Automatic grading threshold for scans and handwriting" hint="Answers read with a lower confidence estimate always wait for your review." htmlFor="r-conf">
                <Select id="r-conf" value={t.rules.autoAcceptConfidence} onChange={(e) => update({ rules: { ...t.rules, autoAcceptConfidence: Number(e.target.value) } })}>
                  {[80, 85, 90, 95, 101].map((v) => (
                    <option key={v} value={v}>
                      {v > 100 ? 'Never grade scanned answers automatically' : `${v}% or higher`}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Unanswered questions" htmlFor="r-un">
                <Select id="r-un" value={t.rules.unanswered} onChange={(e) => update({ rules: { ...t.rules, unanswered: e.target.value as 'zero' | 'exclude' } })}>
                  <option value="zero">Score 0 and count them</option>
                  <option value="exclude">Do not count them (leave out of the maximum)</option>
                </Select>
              </Field>
              <Field label="Percentages" htmlFor="r-dec">
                <Select id="r-dec" value={t.rules.percentDecimals} onChange={(e) => update({ rules: { ...t.rules, percentDecimals: Number(e.target.value) } })}>
                  <option value={0}>Whole numbers</option>
                  <option value={1}>One decimal place</option>
                  <option value={2}>Two decimal places</option>
                </Select>
              </Field>
              <div className="space-y-3 pt-1">
                <Checkbox checked={t.rules.allowPartialCredit} onChange={(v) => update({ rules: { ...t.rules, allowPartialCredit: v } })} label="Allow partial credit" />
                <Checkbox checked={t.rules.reviewAllOcr} onChange={(v) => update({ rules: { ...t.rules, reviewAllOcr: v } })} label="Review every answer read from a scan" />
              </div>
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-soft">
              {t.sections.length} section{t.sections.length === 1 ? '' : 's'} · {t.questions.length} question{t.questions.length === 1 ? '' : 's'} · <span className="font-semibold text-heading">{total} points in total</span>
              {flagged > 0 && <span className="ml-2 text-amber-ink">· {flagged} to check</span>}
              {unkeyed > 0 && <span className="ml-2 text-amber-ink">· {unkeyed} without a correct answer (you will score these)</span>}
            </p>
            <Button size="sm" icon={Plus} onClick={addSection}>
              Add section
            </Button>
          </div>

          {t.sections.map((s, si) => {
            const qs = t.questions.filter((q) => q.sectionId === s.id);
            const max = sectionMax(t, s.id);
            return (
              <Card
                key={s.id}
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    {s.name || 'Untitled section'} <CertaintyBadge certainty={s.detection?.certainty} />
                  </span>
                }
                description={`${qs.length} question${qs.length === 1 ? '' : 's'} · ${max} points${s.statedMax !== undefined && s.statedMax !== max ? ` · the document says ${s.statedMax}` : ''}`}
                actions={
                  <>
                    <Button size="sm" variant="ghost" icon={ArrowUp} aria-label={`Move ${s.name} up`} disabled={si === 0} onClick={() => moveSection(s.id, -1)} />
                    <Button size="sm" variant="ghost" icon={ArrowDown} aria-label={`Move ${s.name} down`} disabled={si === t.sections.length - 1} onClick={() => moveSection(s.id, 1)} />
                    <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove ${s.name}`} onClick={() => void deleteSection(s)} />
                  </>
                }
              >
                {s.detection && s.detection.notes.length > 0 && <p className="mb-3 text-[12.5px] text-amber-ink">{s.detection.notes.join(' ')}</p>}
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Section name" htmlFor={`s-n-${s.id}`}>
                    <Input id={`s-n-${s.id}`} value={s.name} onChange={(e) => updSection(s.id, { name: e.target.value })} />
                  </Field>
                  <Field label="Phonics skill set" htmlFor={`s-k-${s.id}`}>
                    <Select id={`s-k-${s.id}`} value={s.skillSet ?? ''} onChange={(e) => updSection(s.id, { skillSet: e.target.value ? Number(e.target.value) : undefined })}>
                      <option value="">None</option>
                      {PHONICS_SKILL_SETS.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.id}. {k.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Custom category" htmlFor={`s-c-${s.id}`} hint="Optional, for skills outside the 13 sets.">
                    <Input id={`s-c-${s.id}`} value={s.category ?? ''} onChange={(e) => updSection(s.id, { category: e.target.value || undefined })} />
                  </Field>
                </div>
                <Tasks section={s} onChange={(tasks) => updSection(s.id, { tasks })} />
                <div className="mt-4 overflow-x-auto rounded-md border border-line">
                  <table className="w-full text-[13px]">
                    <thead className="bg-surface-2 text-left text-[12px] text-muted">
                      <tr>
                        <th className="w-8 px-2 py-2" />
                        <th className="w-16 px-2 py-2 font-medium">No.</th>
                        <th className="px-2 py-2 font-medium">Question</th>
                        <th className="w-44 px-2 py-2 font-medium">Kind</th>
                        <th className="w-20 px-2 py-2 font-medium">Points</th>
                        <th className="px-2 py-2 font-medium">Correct answer</th>
                        <th className="w-24 px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {qs.map((q, qi) => (
                        <QuestionRow
                          key={q.id}
                          q={q}
                          t={t}
                          open={open.has(q.id)}
                          selected={selected === q.id}
                          toggle={() =>
                            setOpen((o) => {
                              const n = new Set(o);
                              if (n.has(q.id)) n.delete(q.id);
                              else n.add(q.id);
                              return n;
                            })
                          }
                          onFocus={() => {
                            setSelected(q.id);
                            const box = q.answerRegion ?? evidence[q.id];
                            if (box) setPage(box.page);
                          }}
                          onChange={(patch) => updQuestion(q.id, patch)}
                          onMove={(d) => moveQuestion(q.id, d)}
                          first={qi === 0}
                          last={qi === qs.length - 1}
                          onDelete={() => update({ questions: t.questions.filter((x) => x.id !== q.id) })}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
                <Button className="mt-3" size="sm" icon={Plus} onClick={() => addQuestion(s.id)}>
                  Add question
                </Button>
              </Card>
            );
          })}

          <Card>
            {isNew && draft.file && (
              <div className="mb-4">
                <Checkbox
                  checked={keepPdf}
                  onChange={setKeepPdf}
                  label="Keep a copy of the blank PDF in this browser"
                  description="Lets you see the page while editing this template later. The copy stays on this computer and is not included in backups. You can delete stored copies in Settings."
                />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-muted">Saving makes this template available for grading. Student results are not changed.</p>
              <Button variant="primary" icon={Save} disabled={saving} onClick={() => void save()}>
                Save template
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

function Tasks({ section, onChange }: { section: TemplateSection; onChange: (tasks: TemplateSection['tasks']) => void }) {
  return (
    <div className="mt-3">
      <p className="text-[12px] font-medium text-muted">Tasks (optional sub-divisions, scored separately)</p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {section.tasks.map((k) => (
          <span key={k.id} className="flex items-center gap-1 rounded-md border border-line bg-surface-2 py-0.5 pr-1 pl-2">
            <input aria-label="Task name" className="w-44 bg-transparent text-[12.5px] outline-none" value={k.name} onChange={(e) => onChange(section.tasks.map((x) => (x.id === k.id ? { ...x, name: e.target.value } : x)))} />
            <button type="button" aria-label={`Remove task ${k.name}`} className="text-muted hover:text-danger" onClick={() => onChange(section.tasks.filter((x) => x.id !== k.id))}>
              <Trash2 size={13} />
            </button>
          </span>
        ))}
        <Button size="sm" variant="ghost" icon={Plus} onClick={() => onChange([...section.tasks, { id: `task-${newId()}`, name: `Task ${section.tasks.length + 1}` }])}>
          Add task
        </Button>
      </div>
    </div>
  );
}

const keyText = (q: TemplateQuestion) => (q.answerKey?.accepted ?? []).join(' / ');

function QuestionRow({
  q,
  t,
  open,
  selected,
  toggle,
  onFocus,
  onChange,
  onMove,
  onDelete,
  first,
  last,
}: {
  q: TemplateQuestion;
  t: ImportTemplate;
  open: boolean;
  selected: boolean;
  toggle: () => void;
  onFocus: () => void;
  onChange: (p: Partial<TemplateQuestion>) => void;
  onMove: (d: -1 | 1) => void;
  onDelete: () => void;
  first: boolean;
  last: boolean;
}) {
  const [keyDraft, setKeyDraft] = useState(keyText(q));
  useEffect(() => setKeyDraft(keyText(q)), [q.answerKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const setKey = (accepted: string[]) => onChange({ answerKey: accepted.length ? { ...(q.answerKey ?? {}), accepted } : undefined });
  const section = t.sections.find((s) => s.id === q.sectionId);
  const choice = q.kind === 'multiple-choice' || q.kind === 'true-false';
  const tone = q.detection?.certainty === 'low' ? 'bg-danger-soft/40' : q.detection?.certainty === 'medium' ? 'bg-amber-soft/40' : '';
  return (
    <>
      <tr id={`qrow-${q.id}`} className={cx(tone, selected && 'outline-2 outline-primary')} onFocusCapture={onFocus}>
        <td className="px-2 py-1.5 align-top">
          <button type="button" aria-label={open ? 'Hide details' : 'Show details'} aria-expanded={open} className="mt-1.5 text-muted hover:text-ink" onClick={toggle}>
            {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          </button>
        </td>
        <td className="px-2 py-1.5 align-top">
          <input aria-label="Question number" className="input h-8 px-2" value={q.label} onChange={(e) => onChange({ label: e.target.value })} />
        </td>
        <td className="px-2 py-1.5 align-top">
          <input aria-label={`Question ${q.label} text`} className="input h-8 px-2" value={q.prompt} onChange={(e) => onChange({ prompt: e.target.value })} placeholder="Question text (optional)" />
          {q.detection && q.detection.certainty !== 'high' && <p className="mt-1 text-[12px] text-amber-ink">{q.detection.notes.join(' ')}</p>}
        </td>
        <td className="px-2 py-1.5 align-top">
          <select
            aria-label={`Question ${q.label} kind`}
            className="input h-8 appearance-auto px-2"
            value={q.kind}
            onChange={(e) => {
              const kind = e.target.value as QuestionKind;
              onChange({ kind, options: kind === 'true-false' ? ['T', 'F'] : kind === 'multiple-choice' ? (q.options && q.options[0] !== 'T' ? q.options : ['A', 'B', 'C', 'D']) : q.options, answerKey: kind === 'written' || kind === 'item' ? undefined : q.answerKey });
            }}
          >
            {Object.entries(KIND_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </td>
        <td className="px-2 py-1.5 align-top">
          <input aria-label={`Question ${q.label} points`} type="number" min={0.5} step={0.5} className="input h-8 px-2" value={q.points} onChange={(e) => onChange({ points: Number(e.target.value) })} />
        </td>
        <td className="px-2 py-1.5 align-top">
          {q.kind === 'written' || q.kind === 'item' ? (
            <span className="mt-1.5 block text-[12.5px] text-muted">Scored by you</span>
          ) : choice ? (
            <select aria-label={`Question ${q.label} correct choice`} className="input h-8 appearance-auto px-2" value={q.answerKey?.accepted[0] ?? ''} onChange={(e) => setKey(e.target.value ? [e.target.value] : [])}>
              <option value="">No answer key</option>
              {(q.options ?? []).map((o) => (
                <option key={o} value={o}>
                  {q.kind === 'true-false' ? (o === 'T' ? 'True' : 'False') : `${o}${q.optionText?.[o] ? ` – ${q.optionText[o]}` : ''}`}
                </option>
              ))}
            </select>
          ) : (
            <input
              aria-label={`Question ${q.label} correct answer`}
              className="input h-8 px-2"
              value={keyDraft}
              placeholder="No answer key (you score it)"
              onChange={(e) => setKeyDraft(e.target.value)}
              onBlur={() => setKey(parseAccepted(keyDraft))}
            />
          )}
        </td>
        <td className="px-2 py-1.5 text-right align-top whitespace-nowrap">
          <button type="button" aria-label="Move up" disabled={first} className="p-1 text-muted hover:text-ink disabled:opacity-30" onClick={() => onMove(-1)}>
            <ArrowUp size={14} />
          </button>
          <button type="button" aria-label="Move down" disabled={last} className="p-1 text-muted hover:text-ink disabled:opacity-30" onClick={() => onMove(1)}>
            <ArrowDown size={14} />
          </button>
          <button type="button" aria-label={`Delete question ${q.label}`} className="p-1 text-muted hover:text-danger" onClick={onDelete}>
            <Trash2 size={14} />
          </button>
        </td>
      </tr>
      {open && (
        <tr className={tone}>
          <td />
          <td colSpan={6} className="px-2 pb-3">
            <div className="grid gap-3 rounded-md border border-line bg-surface p-3 sm:grid-cols-3">
              <Field label="Section" htmlFor={`q-sec-${q.id}`}>
                <Select id={`q-sec-${q.id}`} value={q.sectionId} onChange={(e) => onChange({ sectionId: e.target.value, taskId: undefined })}>
                  {t.sections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Task" htmlFor={`q-task-${q.id}`}>
                <Select id={`q-task-${q.id}`} value={q.taskId ?? ''} onChange={(e) => onChange({ taskId: e.target.value || undefined })}>
                  <option value="">None</option>
                  {(section?.tasks ?? []).map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </Select>
              </Field>
              {q.kind === 'multiple-choice' && (
                <Field label="Choices" hint="Letters separated by commas, e.g. A, B, C, D" htmlFor={`q-opt-${q.id}`}>
                  <Input
                    id={`q-opt-${q.id}`}
                    defaultValue={(q.options ?? []).join(', ')}
                    onBlur={(e) => onChange({ options: [...new Set(e.target.value.split(/[\s,]+/).map((x) => x.trim().toUpperCase()).filter(Boolean))] })}
                  />
                </Field>
              )}
              {(q.kind === 'short-text' || q.kind === 'spelling') && (
                <>
                  <Field label="Accepted answers" hint="Separate alternatives with “/”, e.g. color / colour" htmlFor={`q-key-${q.id}`}>
                    <Input id={`q-key-${q.id}`} value={keyDraft} onChange={(e) => setKeyDraft(e.target.value)} onBlur={() => setKey(parseAccepted(keyDraft))} />
                  </Field>
                  <Field label="Punctuation" htmlFor={`q-p-${q.id}`}>
                    <Select id={`q-p-${q.id}`} value={q.answerKey?.punctuation ?? 'ignore-trailing'} onChange={(e) => q.answerKey && onChange({ answerKey: { ...q.answerKey, punctuation: e.target.value as PunctuationRule } })} disabled={!q.answerKey}>
                      <option value="ignore-trailing">Ignore a final period or comma</option>
                      <option value="strict">Must match exactly</option>
                      <option value="ignore-all">Ignore all punctuation (e.g. apostrophes)</option>
                    </Select>
                  </Field>
                  <div className="space-y-2 pt-6">
                    <Checkbox checked={!!q.answerKey?.caseSensitive} disabled={!q.answerKey} onChange={(v) => q.answerKey && onChange({ answerKey: { ...q.answerKey, caseSensitive: v } })} label="Capital letters must match" />
                  </div>
                  {q.kind === 'short-text' && (
                    <Field label="Answers required" hint="For “name three…” questions: partial credit for each accepted answer given." htmlFor={`q-rc-${q.id}`}>
                      <Input id={`q-rc-${q.id}`} type="number" min={1} value={q.answerKey?.requiredCount ?? 1} disabled={!q.answerKey} onChange={(e) => q.answerKey && onChange({ answerKey: { ...q.answerKey, requiredCount: Number(e.target.value) > 1 ? Number(e.target.value) : undefined } })} />
                    </Field>
                  )}
                  {q.kind === 'spelling' && <p className="text-[12px] text-muted sm:col-span-3">Spelling is compared letter for letter. Near misses are marked incorrect, never accepted as “close enough”.</p>}
                </>
              )}
              {q.kind === 'numeric' && (
                <>
                  <Field label="Allowed difference" htmlFor={`q-tol-${q.id}`}>
                    <Input id={`q-tol-${q.id}`} type="number" min={0} step="any" value={q.answerKey?.tolerance ?? 0} disabled={!q.answerKey} onChange={(e) => q.answerKey && onChange({ answerKey: { ...q.answerKey, tolerance: Number(e.target.value) } })} />
                  </Field>
                  <Field label="Difference measured as" htmlFor={`q-tt-${q.id}`}>
                    <Select id={`q-tt-${q.id}`} value={q.answerKey?.toleranceType ?? 'absolute'} disabled={!q.answerKey} onChange={(e) => q.answerKey && onChange({ answerKey: { ...q.answerKey, toleranceType: e.target.value as 'absolute' | 'percent' } })}>
                      <option value="absolute">A number (e.g. ± 0.5)</option>
                      <option value="percent">A percentage of the answer</option>
                    </Select>
                  </Field>
                </>
              )}
              {q.kind === 'written' && <Rubric q={q} onChange={onChange} />}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function Rubric({ q, onChange }: { q: TemplateQuestion; onChange: (p: Partial<TemplateQuestion>) => void }) {
  const levels = q.rubric ?? [];
  return (
    <div className="sm:col-span-3">
      <p className="label">Rubric (optional)</p>
      <p className="mb-2 text-[12px] text-muted">Written responses are never scored automatically. A rubric gives you one-click score choices while grading.</p>
      <div className="space-y-2">
        {levels.map((l, i) => (
          <div key={i} className="flex gap-2">
            <Input aria-label="Rubric level" value={l.label} onChange={(e) => onChange({ rubric: levels.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)) })} placeholder="e.g. Complete answer with two details" />
            <Input aria-label="Rubric points" type="number" min={0} max={q.points} step={0.5} className="w-24" value={l.points} onChange={(e) => onChange({ rubric: levels.map((x, k) => (k === i ? { ...x, points: Number(e.target.value) } : x)) })} />
            <Button variant="ghost" icon={Trash2} aria-label="Remove level" onClick={() => onChange({ rubric: levels.filter((_, k) => k !== i) })} />
          </div>
        ))}
        <Button size="sm" variant="ghost" icon={Plus} onClick={() => onChange({ rubric: [...levels, { label: '', points: levels.length ? Math.max(0, levels[levels.length - 1].points - 1) : q.points }] })}>
          Add level
        </Button>
        {levels.length === 0 && <Badge>No rubric: you enter a score</Badge>}
      </div>
    </div>
  );
}
