import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookText, ExternalLink, FolderOpen, Lightbulb, Link2, NotebookPen, Pencil, Plus, Puzzle, Trash2, Wrench, type LucideIcon } from 'lucide-react';
import { db } from '../../lib/db';
import { saveResource, deleteResource } from '../../lib/repo';
import { useSettings, useUi } from '../../app/context';
import { navigate } from '../../app/router';
import { Badge, Button, EmptyState, Field, IconButton, Input, Modal, PageHeader, SampleBadge, SearchInput, Select, Spinner, Textarea, cx, useFieldId } from '../../components/ui';
import { TagInput } from '../../components/domain';
import { RESOURCE_TYPE_LABELS } from '../../lib/defaults';
import type { Resource, ResourceType } from '../../lib/types';

const TYPE_ICON: Record<ResourceType, LucideIcon> = {
  passage: BookText,
  activity: Puzzle,
  strategy: Lightbulb,
  note: NotebookPen,
  resource: Wrench,
  link: Link2,
};

export function isSafeUrl(u: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export function wordCount(text: string | undefined): number {
  return (text ?? '').trim().split(/\s+/).filter(Boolean).length;
}

export function ResourcesPage({ query }: { query: URLSearchParams }) {
  const { fmt } = useSettings();
  const { toast, confirm } = useUi();
  const all = useLiveQuery(() => db.resources.toArray(), []);
  const [search, setSearch] = useState('');
  const [type, setType] = useState<ResourceType | ''>('');
  const [category, setCategory] = useState('');
  const [editing, setEditing] = useState<Resource | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [viewing, setViewing] = useState<Resource | null>(null);

  useEffect(() => {
    if (query.get('new') === '1') setFormOpen(true);
  }, [query]);

  const categories = useMemo(() => [...new Set((all ?? []).map((r) => r.category).filter(Boolean))].sort(), [all]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (all ?? [])
      .filter((r) => (!type || r.type === type) && (!category || r.category === category))
      .filter((r) => !q || [r.title, r.category, r.content ?? '', r.url ?? '', ...r.tags].some((x) => x.toLowerCase().includes(q)))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [all, search, type, category]);

  const remove = async (r: Resource) => {
    const ok = await confirm({ title: 'Delete resource?', message: `"${r.title}" will be deleted.`, confirmLabel: 'Delete', tone: 'danger' });
    if (!ok) return;
    await deleteResource(r.id);
    setViewing(null);
    toast('Resource deleted', 'success', { label: 'Undo', run: () => db.resources.put(r) });
  };

  return (
    <>
      <PageHeader
        title="Resources"
        description="Your library of passages, activities, strategies, notes and links. Add only materials you have the right to use."
        actions={
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            Add resource
          </Button>
        }
      />
      <div className="card">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
          <SearchInput value={search} onChange={setSearch} placeholder="Search title, text or tags" className="w-full sm:w-72" label="Search resources" />
          <Select aria-label="Filter by type" value={type} onChange={(e) => setType(e.target.value as ResourceType | '')} className="w-auto">
            <option value="">All types</option>
            {Object.entries(RESOURCE_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Select aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)} className="w-auto">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <span className="ml-auto text-[13px] text-muted">{rows.length} resources</span>
        </div>
        {!all ? (
          <Spinner />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title={all.length ? 'No resources match your filters' : 'Your resource library is empty'}
            action={!all.length && <Button variant="primary" icon={Plus} onClick={() => setFormOpen(true)}>Add your first resource</Button>}
          >
            {all.length ? 'Try a different search, type or category.' : 'Save reading passages you have permission to use, activity ideas, intervention strategies, notes and reference links.'}
          </EmptyState>
        ) : (
          <div className="overflow-hidden"><ul className="-mr-px -mb-px grid sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((r) => {
              const Icon = TYPE_ICON[r.type] ?? FolderOpen;
              return (
                <li key={r.id} className="flex flex-col border-r border-b border-line bg-surface p-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-blue-soft text-blue-ink">
                      <Icon size={16} aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <button type="button" className="text-left font-medium text-heading hover:underline" onClick={() => setViewing(r)}>
                        {r.title}
                      </button>
                      <p className="text-[12px] text-muted">
                        {RESOURCE_TYPE_LABELS[r.type]}
                        {r.category ? ` · ${r.category}` : ''}
                        {r.type === 'passage' && r.content ? ` · ${wordCount(r.content)} words` : ''}
                      </p>
                    </div>
                    {r.isSample && <SampleBadge />}
                  </div>
                  {r.content && <p className="mt-2 line-clamp-3 text-[13px] whitespace-pre-line text-soft">{r.content}</p>}
                  {r.url && isSafeUrl(r.url) && (
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 truncate text-[13px] text-blue-ink hover:underline">
                      <ExternalLink size={13} aria-hidden /> {new URL(r.url).hostname}
                    </a>
                  )}
                  <div className="mt-auto flex items-center gap-1 pt-3">
                    <div className="flex min-w-0 flex-1 flex-wrap gap-1">
                      {r.tags.slice(0, 4).map((t) => (
                        <Badge key={t}>{t}</Badge>
                      ))}
                    </div>
                    <IconButton
                      icon={Pencil}
                      label={`Edit ${r.title}`}
                      onClick={() => {
                        setEditing(r);
                        setFormOpen(true);
                      }}
                    />
                    <IconButton icon={Trash2} label={`Delete ${r.title}`} onClick={() => remove(r)} className="hover:text-danger" />
                  </div>
                </li>
              );
            })}
          </ul></div>
        )}
      </div>

      <ResourceForm
        open={formOpen}
        resource={editing}
        categories={categories}
        onClose={() => {
          setFormOpen(false);
          if (query.get('new')) navigate('/resources', { replace: true });
        }}
      />

      <Modal
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.title ?? ''}
        description={viewing ? `${RESOURCE_TYPE_LABELS[viewing.type]}${viewing.category ? ` · ${viewing.category}` : ''} · Updated ${fmt(viewing.updatedAt)}` : ''}
        size="lg"
        footer={
          viewing && (
            <>
              <Button icon={Trash2} variant="ghost" onClick={() => remove(viewing)}>
                Delete
              </Button>
              <Button
                icon={Pencil}
                onClick={() => {
                  setEditing(viewing);
                  setViewing(null);
                  setFormOpen(true);
                }}
              >
                Edit
              </Button>
              <Button variant="primary" onClick={() => setViewing(null)}>
                Close
              </Button>
            </>
          )
        }
      >
        {viewing && (
          <div>
            {viewing.content && <div className={cx('rounded-md bg-surface-2 p-4 whitespace-pre-line text-ink', viewing.type === 'passage' ? 'text-[16px] leading-8' : 'text-[14px] leading-relaxed')}>{viewing.content}</div>}
            {viewing.type === 'passage' && viewing.content && <p className="mt-2 text-[12.5px] text-muted">{wordCount(viewing.content)} words</p>}
            {viewing.url && isSafeUrl(viewing.url) && (
              <p className="mt-3 text-[13px]">
                <a href={viewing.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-blue-ink hover:underline">
                  <ExternalLink size={13} aria-hidden /> {viewing.url}
                </a>
                <span className="block text-[12px] text-muted">Opens in your web browser and requires an internet connection.</span>
              </p>
            )}
            {viewing.tags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1">
                {viewing.tags.map((t) => (
                  <Badge key={t}>{t}</Badge>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}

function ResourceForm({ open, onClose, resource, categories }: { open: boolean; onClose: () => void; resource: Resource | null; categories: string[] }) {
  const { toast } = useUi();
  const [title, setTitle] = useState('');
  const [type, setType] = useState<ResourceType>('activity');
  const [category, setCategory] = useState('');
  const [content, setContent] = useState('');
  const [url, setUrl] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const ids = { title: useFieldId('t'), type: useFieldId('ty'), cat: useFieldId('c'), content: useFieldId('co'), url: useFieldId('u'), tags: useFieldId('tg'), list: useFieldId('cl') };

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setTitle(resource?.title ?? '');
    setType(resource?.type ?? 'activity');
    setCategory(resource?.category ?? '');
    setContent(resource?.content ?? '');
    setUrl(resource?.url ?? '');
    setTags(resource?.tags ?? []);
  }, [open, resource]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!title.trim()) err.title = 'Enter a title.';
    if (url.trim() && !isSafeUrl(url.trim())) err.url = 'Enter a full web address starting with https:// or http://';
    if (type === 'link' && !url.trim()) err.url = 'Enter the web address for this link.';
    setErrors(err);
    if (Object.keys(err).length) return;
    await saveResource({
      id: resource?.id,
      title: title.trim(),
      type,
      category: category.trim(),
      content: content.trim() || undefined,
      url: url.trim() || undefined,
      tags,
    });
    toast(resource ? 'Resource updated' : 'Resource added');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={resource ? 'Edit resource' : 'Add resource'}
      size="lg"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="resource-form">
            {resource ? 'Save changes' : 'Add resource'}
          </Button>
        </>
      }
    >
      <form id="resource-form" onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" required htmlFor={ids.title} error={errors.title} className="sm:col-span-2">
            <Input id={ids.title} value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!errors.title || undefined} />
          </Field>
          <Field label="Type" htmlFor={ids.type}>
            <Select id={ids.type} value={type} onChange={(e) => setType(e.target.value as ResourceType)}>
              {Object.entries(RESOURCE_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Category" htmlFor={ids.cat} hint="Choose an existing category or type a new one.">
            <Input id={ids.cat} list={ids.list} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Fluency" />
            <datalist id={ids.list}>
              {[...new Set([...categories, 'Phonemic awareness', 'Phonics', 'Fluency', 'Vocabulary', 'Comprehension', 'Passages', 'Planning'])].map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
        </div>
        <Field label={type === 'passage' ? 'Passage text' : 'Details'} htmlFor={ids.content} hint={type === 'passage' ? `${wordCount(content)} words. Only add passages you wrote or have permission to use.` : undefined}>
          <Textarea id={ids.content} value={content} onChange={(e) => setContent(e.target.value)} rows={type === 'passage' ? 9 : 6} />
        </Field>
        <Field label="Web address" htmlFor={ids.url} error={errors.url} hint="Optional. Opens in your browser when clicked.">
          <Input id={ids.url} type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" aria-invalid={!!errors.url || undefined} />
        </Field>
        <Field label="Tags" htmlFor={ids.tags}>
          <TagInput id={ids.tags} value={tags} onChange={setTags} placeholder="e.g. grade 2, vowel teams" />
        </Field>
      </form>
    </Modal>
  );
}
