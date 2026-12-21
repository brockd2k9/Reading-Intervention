import { useMemo, useRef, useState, type DragEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ClipboardCheck,
  Copy,
  Download,
  FilePlus2,
  FileScan,
  FileUp,
  Info,
  Keyboard,
  Pencil,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { db, newId, nowISO } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import { navigate, withQuery } from '../../app/router';
import { Badge, Button, Card, EmptyState, Notice, PageHeader, SearchInput, Spinner, Tabs, cx } from '../../components/ui';
import { downloadText, readFileText } from '../../lib/download';
import { fullName } from '../../lib/insights';
import type { ImportTemplate } from '../../lib/importer/types';
import { DEFAULT_RULES } from '../../lib/importer/recognize';
import { rankTemplates } from '../../lib/importer/extract';
import {
  TYPE_LABELS,
  deleteImportTemplate,
  templateResultCount,
  duplicateImportTemplate,
  exportTemplatesJson,
  parseTemplatesJson,
  saveImportTemplate,
  setTemplateArchived,
  templateMax,
} from '../../lib/importer/store';
import { cancelJob, clearFile, firstPageText, openFile, runAnalyze, runExtract, setTemplateDraft, startManualGrading, useImportSession, type ImportFile } from './session';
import { JobPanel, formatBytes } from './parts';

type Tab = 'import' | 'templates' | 'results';

export function ImporterPage({ query }: { query: URLSearchParams }) {
  const tabParam = (query.get('tab') as Tab | null) ?? 'import';
  const tab: Tab = ['import', 'templates', 'results'].includes(tabParam) ? tabParam : 'import';
  const templates = useLiveQuery(() => db.importTemplates.toArray(), []);
  const importedCount = useLiveQuery(() => db.assessments.filter((a) => !!a.imported).count(), []);
  return (
    <>
      <PageHeader
        title="Assessment Importer"
        description="Turn a blank assessment PDF into a reusable template, then grade completed copies with it. Everything is processed on this computer; nothing is uploaded."
      />
      <Tabs
        label="Assessment importer sections"
        value={tab}
        onChange={(t) => navigate(withQuery('/importer', { tab: t === 'import' ? undefined : t }), { replace: true })}
        tabs={[
          { value: 'import', label: 'Import a document' },
          { value: 'templates', label: 'Templates', count: templates?.filter((t) => !t.archived).length },
          { value: 'results', label: 'Imported results', count: importedCount },
        ]}
      />
      <div className="mt-5">
        {tab === 'import' && <ImportTab templates={templates} preselect={query.get('template')} />}
        {tab === 'templates' && <TemplateLibrary templates={templates} />}
        {tab === 'results' && <ImportedResults />}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- import

function ImportTab({ templates, preselect }: { templates: ImportTemplate[] | undefined; preselect: string | null }) {
  const { settings } = useSettings();
  const { file, job } = useImportSession();
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [workflow, setWorkflow] = useState<'blank' | 'completed' | null>(preselect ? 'completed' : null);
  const [templateId, setTemplateId] = useState(preselect ?? '');
  const [ranking, setRanking] = useState<{ id: string; score: number }[] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const active = (templates ?? []).filter((t) => !t.archived);

  const choose = async (f: File | undefined) => {
    if (!f) return;
    setOpenError(null);
    setOpening(true);
    setRanking(null);
    try {
      await openFile(f);
    } catch (e) {
      setOpenError(e instanceof Error ? e.message : String(e));
    } finally {
      setOpening(false);
    }
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    void choose(e.dataTransfer.files?.[0]);
  };

  const findTemplate = async (f: ImportFile) => {
    const text = await firstPageText(f);
    if (text === null) return;
    const r = rankTemplates(text, active).map((x) => ({ id: x.template.id, score: x.score }));
    setRanking(r);
    if (r[0] && r[0].score >= 0.6 && (r.length < 2 || r[0].score - r[1].score >= 0.1)) setTemplateId(r[0].id);
  };

  const start = async () => {
    if (!file) return;
    if (workflow === 'blank') {
      if (await runAnalyze(file, settings)) navigate('/importer/review-template');
    } else if (workflow === 'completed') {
      const t = active.find((x) => x.id === templateId);
      if (!t) return;
      const score = ranking?.find((r) => r.id === t.id)?.score ?? null;
      if (await runExtract(file, t, settings, score)) navigate('/importer/grade');
    }
  };

  if (job?.status === 'running') {
    return (
      <div className="max-w-2xl">
        <JobPanel job={job} onCancel={() => void cancelJob()} title={job.kind === 'analyze' ? 'Recognizing the assessment structure' : 'Reading the completed assessment'} />
      </div>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-5">
        {job?.status === 'error' && (
          <Notice tone="red" icon={AlertTriangle} title="Processing stopped">
            {job.error}
          </Notice>
        )}
        {job?.status === 'cancelled' && <Notice tone="amber" icon={Info}>Processing was cancelled. Nothing was saved.</Notice>}
        {openError && (
          <Notice tone="red" icon={AlertTriangle} title="This file could not be opened">
            {openError}
          </Notice>
        )}
        {!file ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
            className={cx('flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-14 text-center transition-colors', drag ? 'border-primary bg-blue-soft' : 'border-line-strong bg-surface')}
          >
            <FileUp size={34} className="text-muted" aria-hidden />
            <p className="mt-3 text-[15px] font-semibold text-heading">{opening ? 'Opening the document…' : 'Drop an assessment PDF here'}</p>
            <p className="mt-1 max-w-md text-[13px] text-muted">A blank assessment to create a template, or a completed student copy to grade. Typed PDFs, fillable PDFs and scans (PDF, PNG or JPEG) are supported.</p>
            <Button className="mt-4" variant="primary" icon={Upload} disabled={opening} onClick={() => input.current?.click()}>
              Browse for a file
            </Button>
            <input
              ref={input}
              type="file"
              accept=".pdf,application/pdf,image/png,image/jpeg"
              className="sr-only"
              aria-label="Choose an assessment file"
              onChange={(e) => {
                void choose(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        ) : (
          <Card
            title="Document"
            actions={
              <Button
                size="sm"
                icon={X}
                onClick={() => {
                  clearFile();
                  setRanking(null);
                  setWorkflow(null);
                }}
              >
                Remove
              </Button>
            }
          >
            <div className="flex flex-wrap gap-5">
              <img src={file.thumbnail} alt="First page preview" className="h-44 rounded border border-line bg-white shadow-sm" />
              <dl className="grid content-start gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
                <div>
                  <dt className="text-muted">File</dt>
                  <dd className="font-medium break-all text-ink">{file.name}</dd>
                </div>
                <div>
                  <dt className="text-muted">Size</dt>
                  <dd className="text-ink">{formatBytes(file.size)}</dd>
                </div>
                <div>
                  <dt className="text-muted">Type</dt>
                  <dd className="text-ink">{file.type === 'pdf' ? 'PDF document' : `${file.type.toUpperCase()} image`}</dd>
                </div>
                <div>
                  <dt className="text-muted">Pages</dt>
                  <dd className="text-ink">
                    {file.pages}
                    {file.pages > settings.importer.maxPages && <span className="ml-1 text-amber-ink">(only the first {settings.importer.maxPages} will be processed)</span>}
                  </dd>
                </div>
              </dl>
            </div>

            <fieldset className="mt-6">
              <legend className="text-[13px] font-semibold text-heading">What is this document?</legend>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <WorkflowOption
                  active={workflow === 'blank'}
                  onClick={() => setWorkflow('blank')}
                  icon={FilePlus2}
                  title="A blank assessment"
                  text="Recognize its title, sections, questions and scores, review them, and save a reusable template."
                />
                <WorkflowOption
                  active={workflow === 'completed'}
                  onClick={() => {
                    setWorkflow('completed');
                    if (!ranking && active.length) void findTemplate(file);
                  }}
                  icon={ClipboardCheck}
                  title="A completed student assessment"
                  text="Read the student's answers, grade them with a saved template, and review the results."
                />
              </div>
            </fieldset>

            {workflow === 'completed' && (
              <div className="mt-5">
                {active.length === 0 ? (
                  <Notice tone="amber" icon={Info} title="No templates yet">
                    A completed copy is graded with a template. Import the blank version of this assessment first (choose “A blank assessment” with the blank PDF), or{' '}
                    <button type="button" className="font-medium underline" onClick={() => newTemplateByHand()}>
                      create a template by hand
                    </button>
                    .
                  </Notice>
                ) : (
                  <div>
                    <label className="label" htmlFor="imp-template">
                      Grade with this template
                    </label>
                    <select id="imp-template" className="input appearance-auto" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                      <option value="">Choose a template</option>
                      {(ranking ? [...active].sort((a, b) => (ranking.find((r) => r.id === b.id)?.score ?? 0) - (ranking.find((r) => r.id === a.id)?.score ?? 0)) : active).map((t) => {
                        const s = ranking?.find((r) => r.id === t.id)?.score;
                        return (
                          <option key={t.id} value={t.id}>
                            {t.name}
                            {t.form ? ` (${t.form})` : ''}
                            {s !== undefined && s > 0 ? ` · ${Math.round(s * 100)}% match` : ''}
                          </option>
                        );
                      })}
                    </select>
                    <p className="mt-1 text-[12.5px] text-muted">
                      {ranking === null
                        ? 'Looking for a matching template…'
                        : ranking[0] && ranking[0].score >= 0.6
                          ? 'Templates are ordered by how closely their printed text matches this copy. Check that the form (for example Form A or Form B) is the same.'
                          : 'No template clearly matches this copy. Choose one, or import the blank version of this assessment first.'}
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-2">
              <Button variant="primary" icon={FileScan} disabled={!workflow || (workflow === 'completed' && !templateId)} onClick={() => void start()}>
                {workflow === 'completed' ? 'Read and grade' : 'Recognize structure'}
              </Button>
            </div>
          </Card>
        )}
      </div>

      <aside className="space-y-4">
        <Card title="Other ways to start" bodyClassName="p-4 space-y-2">
          <Button className="w-full justify-start" icon={Pencil} onClick={() => newTemplateByHand()}>
            Create a template by hand
          </Button>
          <ManualEntry templates={active} />
        </Card>
        <Notice tone="sage" icon={ShieldCheck} title="Private and offline">
          Documents are read on this computer by the built-in PDF reader and text recognition engine. Nothing is sent over the internet.{' '}
          {settings.importer.keepSourceDocuments ? 'Copies of imported PDFs are kept in this browser (change this in Settings).' : 'Uploaded PDFs are not kept after processing unless you choose to keep one.'}
        </Notice>
        <Notice tone="blue" icon={Info} title="About handwriting">
          Handwriting recognition is not perfect. Answers read from scans or handwriting show a confidence estimate, and anything uncertain waits for your review. Nothing is saved until you finalize it.
        </Notice>
      </aside>
    </div>
  );
}

function WorkflowOption({ active, onClick, icon: Icon, title, text }: { active: boolean; onClick: () => void; icon: typeof FilePlus2; title: string; text: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cx('flex items-start gap-3 rounded-md border p-4 text-left transition-colors', active ? 'border-primary bg-blue-soft' : 'border-line-strong bg-surface hover:bg-surface-2')}
    >
      <Icon size={20} className={active ? 'text-primary' : 'text-muted'} aria-hidden />
      <span>
        <span className="block font-semibold text-heading">{title}</span>
        <span className="mt-0.5 block text-[12.5px] text-muted">{text}</span>
      </span>
    </button>
  );
}

function ManualEntry({ templates }: { templates: ImportTemplate[] }) {
  const [id, setId] = useState('');
  if (!templates.length) return null;
  return (
    <div className="rounded-md border border-line p-3">
      <p className="flex items-center gap-2 text-[13px] font-medium text-heading">
        <Keyboard size={15} aria-hidden /> Enter results by hand
      </p>
      <p className="mt-0.5 text-[12.5px] text-muted">Score a paper copy without scanning it.</p>
      <div className="mt-2 flex gap-2">
        <select className="input appearance-auto" aria-label="Template for manual entry" value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Choose a template</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.form ? ` (${t.form})` : ''}
            </option>
          ))}
        </select>
        <Button
          disabled={!id}
          onClick={() => {
            const t = templates.find((x) => x.id === id);
            if (!t) return;
            startManualGrading(t);
            navigate('/importer/grade');
          }}
        >
          Start
        </Button>
      </div>
    </div>
  );
}

export function blankTemplate(): ImportTemplate {
  const id = newId();
  const sec = `sec-${newId()}`;
  const now = nowISO();
  return {
    id,
    name: '',
    type: 'general',
    form: '',
    sections: [{ id: sec, name: 'Section 1', tasks: [] }],
    questions: [{ id: `q-${newId()}`, sectionId: sec, label: '1', prompt: '', kind: 'short-text', points: 1 }],
    rules: { ...DEFAULT_RULES },
    hasComments: false,
    formLabels: [],
    linkedTemplateId: `imp-${id}`,
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
}

function newTemplateByHand() {
  const template = blankTemplate();
  setTemplateDraft({
    recognition: { template, evidence: {}, title: { certainty: 'high', notes: [] }, type: { certainty: 'high', notes: [], scores: {} }, form: null, issues: [], pages: [] },
    pages: [],
    warnings: [],
    usedOcr: false,
    file: null,
  });
  navigate('/importer/review-template');
}

// ---------------------------------------------------------------- template library

function TemplateLibrary({ templates }: { templates: ImportTemplate[] | undefined }) {
  const { fmt } = useSettings();
  const { confirm, toast } = useUi();
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState('');
  const importRef = useRef<HTMLInputElement>(null);
  const usage = useLiveQuery(async () => {
    const m = new Map<string, number>();
    await db.assessments.each((a) => {
      if (a.imported) m.set(a.imported.importTemplateId, (m.get(a.imported.importTemplateId) ?? 0) + 1);
    });
    return m;
  }, []);
  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (templates ?? [])
      .filter((t) => t.archived === showArchived)
      .filter((t) => !q || `${t.name} ${t.form} ${TYPE_LABELS[t.type]}`.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [templates, showArchived, search]);

  if (!templates) return <Spinner />;

  const onDelete = async (t: ImportTemplate) => {
    const inUse = await templateResultCount(t.id);
    if (inUse > 0) {
      const archive = await confirm({
        title: `“${t.name}” cannot be deleted`,
        confirmLabel: t.archived ? 'OK' : 'Archive instead',
        message: `${inUse} saved result${inUse === 1 ? ' uses' : 's use'} this template, so it is kept to explain those results. Archive it to hide it from the list; it can be restored at any time.`,
      });
      if (archive && !t.archived) {
        await setTemplateArchived(t.id, true);
        toast('Template archived');
      }
      return;
    }
    const ok = await confirm({ title: `Delete “${t.name}”?`, tone: 'danger', confirmLabel: 'Delete template', message: 'The template and any stored copy of its blank PDF will be removed. Saved student results are not affected.' });
    if (!ok) return;
    const r = await deleteImportTemplate(t.id);
    if (!r.ok) toast(`“${t.name}” has ${r.inUse} saved result${r.inUse === 1 ? '' : 's'} and cannot be deleted. Archive it instead to hide it.`, 'error');
    else toast('Template deleted');
  };

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    const { templates: list, errors } = parseTemplatesJson(await readFileText(f));
    for (const t of list) await saveImportTemplate(t);
    if (list.length) toast(`${list.length} template${list.length === 1 ? '' : 's'} imported`);
    if (errors.length) toast(errors.join(' '), 'error');
  };

  return (
    <Card
      title="Template library"
      description="Templates store the structure, answer key and scoring rules of an assessment. They are kept separately from student results."
      actions={
        <>
          <Button size="sm" icon={Upload} onClick={() => importRef.current?.click()}>
            Import file
          </Button>
          <Button size="sm" icon={Download} disabled={!templates.length} onClick={() => downloadText(exportTemplatesJson(templates.filter((t) => !t.archived)), 'assessment-templates.json', 'application/json')}>
            Export all
          </Button>
          <Button size="sm" variant="primary" icon={Pencil} onClick={() => newTemplateByHand()}>
            New template
          </Button>
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="Import a template file"
            onChange={(e) => {
              void onImport(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search templates" label="Search templates" />
        <label className="flex items-center gap-2 text-[13px] text-soft">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="accent-[var(--c-primary)]" /> Show archived
        </label>
      </div>
      {list.length === 0 ? (
        <EmptyState icon={FilePlus2} title={showArchived ? 'No archived templates' : 'No templates yet'} compact>
          {showArchived ? 'Archived templates appear here.' : 'Import a blank assessment PDF on the “Import a document” tab, or create a template by hand.'}
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line rounded-md border border-line">
          {list.map((t) => (
            <li key={t.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium text-heading">
                  {t.name}
                  {t.form && <Badge tone="navy">{t.form}</Badge>}
                  <Badge>{TYPE_LABELS[t.type]}</Badge>
                  {t.archived && <Badge tone="amber">Archived</Badge>}
                </p>
                <p className="mt-1 text-[12.5px] text-muted">
                  {t.sections.length} section{t.sections.length === 1 ? '' : 's'} · {t.questions.length} question{t.questions.length === 1 ? '' : 's'} · {templateMax(t)} points ·{' '}
                  {t.questions.filter((q) => q.answerKey?.accepted.length).length} with answer key · {usage?.get(t.id) ?? 0} saved result{(usage?.get(t.id) ?? 0) === 1 ? '' : 's'}
                </p>
                <p className="text-[12px] text-muted">
                  Created {fmt(t.createdAt.slice(0, 10))} · Modified {fmt(t.updatedAt.slice(0, 10))}
                  {t.sourceFileName ? ` · From ${t.sourceFileName}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {!t.archived && (
                  <Button size="sm" icon={ClipboardCheck} onClick={() => navigate(withQuery('/importer', { template: t.id }))}>
                    Grade a copy
                  </Button>
                )}
                <Button size="sm" icon={Pencil} onClick={() => navigate(`/importer/templates/${t.id}`)}>
                  Edit
                </Button>
                <Button
                  size="sm"
                  icon={Copy}
                  onClick={async () => {
                    await duplicateImportTemplate(t.id);
                    toast('Template duplicated');
                  }}
                >
                  Duplicate
                </Button>
                <Button size="sm" icon={Download} onClick={() => downloadText(exportTemplatesJson([t]), `${t.name.replace(/[^\w-]+/g, '-').toLowerCase() || 'template'}.json`, 'application/json')}>
                  Export
                </Button>
                <Button
                  size="sm"
                  icon={t.archived ? ArchiveRestore : Archive}
                  onClick={async () => {
                    await setTemplateArchived(t.id, !t.archived);
                    toast(t.archived ? 'Template restored' : 'Template archived');
                  }}
                >
                  {t.archived ? 'Restore' : 'Archive'}
                </Button>
                <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Delete ${t.name}`} onClick={() => void onDelete(t)}>
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- results

function ImportedResults() {
  const { fmt } = useSettings();
  const rows = useLiveQuery(async () => {
    const [as, students] = await Promise.all([db.assessments.filter((a) => !!a.imported).toArray(), db.students.toArray()]);
    const sm = new Map(students.map((s) => [s.id, s]));
    return as.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).map((a) => ({ a, s: sm.get(a.studentId) }));
  }, []);
  if (!rows) return <Spinner />;
  if (!rows.length)
    return (
      <EmptyState icon={ClipboardCheck} title="No imported results yet">
        Graded assessments appear here and in each student's assessment history.
      </EmptyState>
    );
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead className="border-b border-line bg-surface-2 text-left text-[12px] text-muted">
          <tr>
            <th className="px-4 py-2.5 font-medium">Date</th>
            <th className="px-4 py-2.5 font-medium">Student</th>
            <th className="px-4 py-2.5 font-medium">Assessment</th>
            <th className="px-4 py-2.5 font-medium">Form</th>
            <th className="px-4 py-2.5 text-right font-medium">Score</th>
            <th className="px-4 py-2.5 text-right font-medium">Teacher corrections</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(({ a, s }) => (
            <tr key={a.id} className="hover:bg-surface-2">
              <td className="px-4 py-2.5 whitespace-nowrap">
                <a className="font-medium text-blue-ink hover:underline" href={`#/assessments/${a.id}`}>
                  {fmt(a.date)}
                </a>
              </td>
              <td className="px-4 py-2.5">{fullName(s)}</td>
              <td className="px-4 py-2.5">{a.imported!.templateName}</td>
              <td className="px-4 py-2.5">{a.imported!.form || '—'}</td>
              <td className="px-4 py-2.5 text-right whitespace-nowrap">
                {a.imported!.totals.score} / {a.imported!.totals.max}
                {a.imported!.totals.percent !== null && <span className="ml-1 text-muted">({a.imported!.totals.percent}%)</span>}
              </td>
              <td className="px-4 py-2.5 text-right">{a.imported!.review.corrected}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
