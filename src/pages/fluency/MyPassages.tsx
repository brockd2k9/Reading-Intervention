import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Eye, FileText, FileUp, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Badge, Button, Card, Checkbox, EmptyState, Field, Input, Notice, PageHeader, Select, Spinner, Textarea, useFieldId } from '../../components/ui';
import { TagInput } from '../../components/domain';
import { useSettings, useUi } from '../../app/context';
import { navigate } from '../../app/router';
import { db } from '../../lib/db';
import { fromCustom } from '../../lib/fluency/library';
import { DIFFICULTY_LABEL, GENRE_LABEL, GRADE_LABEL, PHONICS_LABEL, TOPIC_LABEL } from '../../lib/fluency/labels';
import { countWords, tokenize } from '../../lib/fluency/wordcount';
import { decodeText, extractFromPdf, paragraphsFromPlainText, type ExtractedPassage } from '../../lib/fluency/importText';
import { deleteCustomPassage, passageUsage, saveCustomPassage, validateCustomPassage } from '../../lib/fluency/store';
import { DIFFICULTIES, GENRES, PASSAGE_GRADES, PHONICS_FOCI, TOPICS, type CustomPassage, type CustomPassageSource, type PassageQuestion, type PhonicsFocus, type QuestionKind } from '../../lib/fluency/types';
import { FluencySubnav, PassageBadges, PassageWords } from './parts';
import { QUESTION_KIND_LABEL } from './PassageDetail';

const MAX_IMPORT_BYTES = 30 * 1024 * 1024;

export function MyPassagesPage() {
  const list = useLiveQuery(() => db.customPassages.toArray(), []);
  const { fmt } = useSettings();
  const { confirm, toast } = useUi();
  if (!list) return <Spinner />;
  const rows = list.map(fromCustom).sort((a, b) => a.title.localeCompare(b.title));
  const remove = async (p: CustomPassage) => {
    const use = await passageUsage(p.id);
    const kept = use.assessments + use.practice;
    if (
      await confirm({
        title: `Delete “${p.title}”?`,
        message: kept
          ? `${use.assessments} assessment${use.assessments === 1 ? '' : 's'} and ${use.practice} practice reading${use.practice === 1 ? '' : 's'} used this passage. Those results are kept (each keeps its own copy of the text). Active assignments for it are removed.`
          : 'The passage is removed from My Passages.',
        confirmLabel: 'Delete passage',
        tone: 'danger',
      })
    ) {
      await deleteCustomPassage(p.id);
      toast('Passage deleted', 'success');
    }
  };
  return (
    <>
      <PageHeader
        title="My Passages"
        description="Passages you write or import. They work like the built-in passages: assessments, practice, printing and reports."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => navigate('/fluency/my-passages/new')}>
            New passage
          </Button>
        }
      />
      <FluencySubnav active="mine" />
      {rows.length === 0 ? (
        <div className="card">
          <EmptyState icon={FileText} title="No passages yet" action={<Button variant="primary" icon={Plus} onClick={() => navigate('/fluency/my-passages/new')}>New passage</Button>}>
            Type or paste a passage, or import one from a TXT or PDF file. Word counts are calculated for you.
          </EmptyState>
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((p) => (
            <li key={p.id} className="card flex flex-wrap items-start gap-3 px-4 py-3" data-testid="my-passage-row">
              <div className="min-w-0 flex-1">
                <a href={`#/fluency/passages/${encodeURIComponent(p.id)}`} className="text-[15px] font-semibold text-heading hover:underline">
                  {p.title}
                </a>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  Updated {fmt((list.find((x) => x.id === p.id)?.updatedAt ?? '').slice(0, 10))}
                  {p.source !== 'typed' ? ` · imported from ${p.source === 'txt' ? 'a TXT file' : 'a PDF'}` : ''}
                </p>
                <div className="mt-2">
                  <PassageBadges p={p} compact />
                </div>
              </div>
              <Button size="sm" icon={Pencil} onClick={() => navigate(`/fluency/my-passages/${encodeURIComponent(p.id)}/edit`)}>
                Edit
              </Button>
              <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Delete ${p.title}`} onClick={() => remove(list.find((x) => x.id === p.id)!)} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

let qid = 0;
const newQuestion = (kind: QuestionKind): PassageQuestion => ({ id: `q${Date.now().toString(36)}${qid++}`, kind, prompt: '', options: kind === 'mc' ? ['', '', ''] : undefined, answer: kind === 'tf' ? 'true' : '' });

export function PassageEditor({ id }: { id?: string }) {
  const existing = useLiveQuery(async () => (id ? ((await db.customPassages.get(id)) ?? null) : null), [id]);
  if (id && existing === undefined) return <Spinner />;
  if (id && existing === null)
    return (
      <div className="card">
        <EmptyState icon={FileText} title="Passage not found">
          It may have been deleted.
        </EmptyState>
      </div>
    );
  return <EditorForm key={id ?? 'new'} initial={existing ?? null} />;
}

function EditorForm({ initial }: { initial: CustomPassage | null }) {
  const { settings } = useSettings();
  const { toast, confirm } = useUi();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [text, setText] = useState(initial?.text ?? '');
  const [grade, setGrade] = useState(initial?.grade ?? '2');
  const [difficulty, setDifficulty] = useState(initial?.difficulty ?? 'developing');
  const [genre, setGenre] = useState(initial?.genre ?? 'fiction');
  const [topic, setTopic] = useState(initial?.topic ?? 'everyday');
  const [phonics, setPhonics] = useState<PhonicsFocus[]>(initial?.phonicsFocus ?? ['general']);
  const [vocab, setVocab] = useState<string[]>(initial?.vocabulary ?? []);
  const [questions, setQuestions] = useState<PassageQuestion[]>(initial?.questions ?? []);
  const [notes, setNotes] = useState(initial?.teacherNotes ?? '');
  const [source, setSource] = useState<CustomPassageSource>(initial?.source ?? 'typed');
  const [preview, setPreview] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState<{ message: string; fraction: number } | null>(null);
  const [extracted, setExtracted] = useState<ExtractedPassage | null>(null);
  const [checked, setChecked] = useState(true);
  const abort = useRef<AbortController | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ids = { t: useFieldId('pt'), x: useFieldId('px'), g: useFieldId('pg'), d: useFieldId('pd'), ge: useFieldId('pge'), to: useFieldId('pto'), v: useFieldId('pv'), n: useFieldId('pn') };
  const words = useMemo(() => countWords(text), [text]);
  const tokens = useMemo(() => tokenize(text), [text]);

  const onFile = async (f: File) => {
    if (f.size > MAX_IMPORT_BYTES) return toast('That file is too large (over 30 MB).', 'error');
    if (text.trim() && !(await confirm({ title: 'Replace the passage text?', message: 'The imported text will replace the text in the editor.', confirmLabel: 'Replace' }))) return;
    const bytes = new Uint8Array(await f.arrayBuffer());
    const isPdf = /\.pdf$/i.test(f.name) || (bytes[0] === 0x25 && bytes[1] === 0x50);
    const isImage = /\.(png|jpe?g)$/i.test(f.name);
    if (!isPdf && !isImage) {
      const t = paragraphsFromPlainText(decodeText(bytes));
      setText(t);
      if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim());
      setSource('txt');
      setExtracted(null);
      setChecked(true);
      toast(`Imported ${countWords(t)} words. Check the paragraphs before saving.`, 'success');
      return;
    }
    const ctl = new AbortController();
    abort.current = ctl;
    setImporting({ message: 'Opening the document', fraction: 0 });
    try {
      const r = await extractFromPdf(bytes, f.name, { signal: ctl.signal, maxPages: Math.min(settings.importer.maxPages, 10), onProgress: (message, fraction) => setImporting({ message, fraction }) });
      if (ctl.signal.aborted) return;
      setText(r.text);
      if (!title.trim() && r.title) setTitle(r.title);
      setSource('pdf');
      setExtracted(r);
      setChecked(!r.usedOcr);
    } catch (e) {
      if (!ctl.signal.aborted) toast(e instanceof Error ? e.message : 'The document could not be read.', 'error');
    } finally {
      setImporting(null);
      abort.current = null;
    }
  };

  const save = async () => {
    const input = { id: initial?.id, title, text, grade, difficulty, genre, topic, phonicsFocus: phonics.length ? phonics : ['general' as const], vocabulary: vocab, questions, teacherNotes: notes.trim() || undefined, source };
    const errs = validateCustomPassage(input);
    if (!words) errs.push('The passage has no words.');
    if (!checked) errs.push('Confirm that you have checked the recognized text against the original.');
    setErrors(errs);
    if (errs.length) return;
    const rec = await saveCustomPassage(input);
    toast(initial ? 'Passage saved' : 'Passage added to My Passages', 'success');
    navigate(`/fluency/passages/${encodeURIComponent(rec.id)}`);
  };

  const setQ = (i: number, patch: Partial<PassageQuestion>) => setQuestions((qs) => qs.map((q, k) => (k === i ? { ...q, ...patch } : q)));
  const draft = fromCustom({ id: 'preview', title: title || 'Untitled passage', text, grade, difficulty, genre, topic, phonicsFocus: phonics, vocabulary: vocab, questions, createdAt: new Date().toISOString(), updatedAt: '', source });

  return (
    <>
      <PageHeader crumbs={[{ label: 'Fluency', href: '#/fluency' }, { label: 'My Passages', href: '#/fluency/my-passages' }, { label: initial ? 'Edit' : 'New passage' }]} title={initial ? `Edit “${initial.title}”` : 'New passage'} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Card
            title="Passage"
            actions={
              <>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".txt,text/plain,.pdf,application/pdf,.png,.jpg,.jpeg"
                  className="sr-only"
                  aria-label="Import a TXT or PDF file"
                  data-testid="passage-file"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void onFile(f);
                  }}
                />
                <Button size="sm" icon={FileUp} onClick={() => fileRef.current?.click()} disabled={!!importing}>
                  Import TXT or PDF
                </Button>
                <Button size="sm" icon={Eye} onClick={() => setPreview((p) => !p)} aria-pressed={preview}>
                  {preview ? 'Edit text' : 'Preview'}
                </Button>
              </>
            }
          >
            {importing && (
              <div className="mb-4 flex items-center gap-3 rounded-md border border-line bg-surface-2 px-3 py-2 text-[13px]" role="status">
                <Loader2 size={16} className="animate-spin" aria-hidden />
                <span className="flex-1">{importing.message}…</span>
                <Button size="sm" icon={X} onClick={() => abort.current?.abort()}>
                  Cancel
                </Button>
              </div>
            )}
            {extracted && (
              <div className="mb-4 space-y-2">
                {extracted.warnings.map((w) => (
                  <Notice key={w} tone="amber">
                    {w}
                  </Notice>
                ))}
                {extracted.usedOcr && (
                  <Notice tone="amber" title="Words to check">
                    {extracted.uncertainWords.length ? (
                      <>
                        Text recognition was unsure about {extracted.uncertainWords.length} word{extracted.uncertainWords.length === 1 ? '' : 's'}:{' '}
                        <span data-testid="uncertain-words">{extracted.uncertainWords.slice(0, 40).map((w) => `“${w.word}” (${w.confidence}%)`).join(', ')}</span>
                        {extracted.uncertainWords.length > 40 ? '…' : ''}
                      </>
                    ) : (
                      'No words were flagged, but text recognition can still make mistakes.'
                    )}
                    <div className="mt-2">
                      <Checkbox checked={checked} onChange={setChecked} label="I have checked this text against the original document and corrected it." />
                    </div>
                  </Notice>
                )}
                {!extracted.usedOcr && <Notice tone="blue">The text was read from the PDF's own text layer. Check paragraph breaks and remove headers, page numbers or questions that are not part of the passage.</Notice>}
              </div>
            )}
            <div className="space-y-4">
              <Field label="Passage title" htmlFor={ids.t} required>
                <Input id={ids.t} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} />
              </Field>
              {preview ? (
                <div className="rounded-md border border-line p-5" data-testid="passage-preview">
                  <h2 className="mb-3 text-[22px] font-semibold text-heading">{title || 'Untitled passage'}</h2>
                  <PassageWords tokens={tokens} fontSize={settings.fluency.fontSize} />
                </div>
              ) : (
                <Field label="Passage text" htmlFor={ids.x} required hint="Leave a blank line between paragraphs.">
                  <Textarea id={ids.x} rows={14} value={text} onChange={(e) => setText(e.target.value)} className="font-[inherit] text-[15px] leading-relaxed" />
                </Field>
              )}
              <p className="text-[13px] text-soft" aria-live="polite" data-testid="live-word-count">
                <strong className="text-heading tabular-nums">{words}</strong> words · {tokens.paragraphs.length} paragraph{tokens.paragraphs.length === 1 ? '' : 's'}
                <span className="text-muted"> · counted with the app's word-counting rules (contractions and hyphenated words are one word; numbers count; punctuation does not)</span>
              </p>
            </div>
          </Card>

          <Card title="Comprehension questions (optional)" description="Multiple choice and true/false questions with an answer are scored automatically; written answers are scored by you.">
            <div className="space-y-4">
              {questions.map((q, i) => (
                <div key={q.id} className="rounded-md border border-line p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{i + 1}</Badge>
                    <Select value={q.kind} onChange={(e) => setQ(i, { ...newQuestion(e.target.value as QuestionKind), id: q.id, prompt: q.prompt })} className="w-44" aria-label={`Question ${i + 1} type`}>
                      {(Object.keys(QUESTION_KIND_LABEL) as QuestionKind[]).map((k) => (
                        <option key={k} value={k}>
                          {QUESTION_KIND_LABEL[k]}
                        </option>
                      ))}
                    </Select>
                    <Button size="sm" variant="ghost" icon={Trash2} className="ml-auto" aria-label={`Remove question ${i + 1}`} onClick={() => setQuestions((qs) => qs.filter((_, k) => k !== i))} />
                  </div>
                  <Input className="mt-2" value={q.prompt} placeholder="Question" aria-label={`Question ${i + 1}`} onChange={(e) => setQ(i, { prompt: e.target.value })} />
                  {q.kind === 'mc' && (
                    <div className="mt-2 space-y-1.5">
                      {(q.options ?? []).map((o, k) => (
                        <div key={k} className="flex items-center gap-2">
                          <input type="radio" name={`ans-${q.id}`} checked={!!o && q.answer === o} onChange={() => setQ(i, { answer: o })} aria-label={`Choice ${k + 1} is the answer`} disabled={!o} />
                          <Input
                            value={o}
                            placeholder={`Choice ${String.fromCharCode(65 + k)}`}
                            aria-label={`Question ${i + 1} choice ${k + 1}`}
                            onChange={(e) => {
                              const opts = [...(q.options ?? [])];
                              const was = opts[k];
                              opts[k] = e.target.value;
                              setQ(i, { options: opts, answer: q.answer === was ? e.target.value : q.answer });
                            }}
                          />
                        </div>
                      ))}
                      <Button size="sm" variant="ghost" icon={Plus} onClick={() => setQ(i, { options: [...(q.options ?? []), ''] })} disabled={(q.options ?? []).length >= 6}>
                        Add a choice
                      </Button>
                      <p className="text-[12px] text-muted">Select the circle next to the correct choice. Without one, you score the answer.</p>
                    </div>
                  )}
                  {q.kind === 'tf' && (
                    <Select className="mt-2 w-40" value={q.answer} onChange={(e) => setQ(i, { answer: e.target.value })} aria-label={`Question ${i + 1} answer`}>
                      <option value="true">True</option>
                      <option value="false">False</option>
                    </Select>
                  )}
                  {(q.kind === 'short' || q.kind === 'open') && <Input className="mt-2" value={q.answer ?? ''} placeholder="Possible answer (for you; optional)" aria-label={`Question ${i + 1} possible answer`} onChange={(e) => setQ(i, { answer: e.target.value })} />}
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                {(Object.keys(QUESTION_KIND_LABEL) as QuestionKind[]).map((k) => (
                  <Button key={k} size="sm" icon={Plus} onClick={() => setQuestions((qs) => [...qs, newQuestion(k)])}>
                    {QUESTION_KIND_LABEL[k]}
                  </Button>
                ))}
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Details">
            <div className="space-y-3">
              <Field label="Grade recommendation" htmlFor={ids.g}>
                <Select id={ids.g} value={grade} onChange={(e) => setGrade(e.target.value as typeof grade)}>
                  {PASSAGE_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {GRADE_LABEL[g]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Difficulty" htmlFor={ids.d}>
                <Select id={ids.d} value={difficulty} onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}>
                  {DIFFICULTIES.map((g) => (
                    <option key={g} value={g}>
                      {DIFFICULTY_LABEL[g]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Genre" htmlFor={ids.ge}>
                <Select id={ids.ge} value={genre} onChange={(e) => setGenre(e.target.value as typeof genre)}>
                  {GENRES.map((g) => (
                    <option key={g} value={g}>
                      {GENRE_LABEL[g]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Topic" htmlFor={ids.to}>
                <Select id={ids.to} value={topic} onChange={(e) => setTopic(e.target.value as typeof topic)}>
                  {TOPICS.map((g) => (
                    <option key={g} value={g}>
                      {TOPIC_LABEL[g]}
                    </option>
                  ))}
                </Select>
              </Field>
              <fieldset>
                <legend className="label">Phonics focus</legend>
                <div className="grid grid-cols-1 gap-1.5">
                  {PHONICS_FOCI.map((f) => (
                    <Checkbox key={f} checked={phonics.includes(f)} onChange={(on) => setPhonics((ph) => (on ? [...ph, f] : ph.filter((x) => x !== f)))} label={PHONICS_LABEL[f]} />
                  ))}
                </div>
              </fieldset>
              <Field label="Vocabulary" htmlFor={ids.v} hint="Press Enter after each word.">
                <TagInput id={ids.v} value={vocab} onChange={setVocab} placeholder="Add a word" />
              </Field>
              <Field label="Teacher notes" htmlFor={ids.n} hint="Shown on the teacher print layout, never on the student copy.">
                <Textarea id={ids.n} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
            </div>
          </Card>
          <Card title="Summary">
            <PassageBadges p={draft} />
          </Card>
          {errors.length > 0 && (
            <Notice tone="red" title="Please fix">
              <ul className="list-disc pl-4">
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </Notice>
          )}
          <div className="flex justify-end gap-2">
            <Button onClick={() => history.back()}>Cancel</Button>
            <Button variant="primary" onClick={save} disabled={!!importing}>
              Save passage
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
