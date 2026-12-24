import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookOpenText, Ellipsis, FilterX, FolderOpen, Library, Pencil, Plus, Printer, SlidersHorizontal, Star, Tag, Timer, Trash2, Type } from 'lucide-react';
import { Button, Checkbox, EmptyState, PageHeader, SearchInput, Select, Spinner, cx } from '../../components/ui';
import { useUi } from '../../app/context';
import { deleteCollection, toggleFavorite } from '../../lib/fluency/store';
import { EMPTY_FILTERS, activeFilterCount, filterPassages, sortPassages, type PassageFilters, type PassageSort } from '../../lib/fluency/library';
import { DIFFICULTY_LABEL, GENRE_LABEL, GRADE_LABEL, LENGTH_LABEL, PHONICS_LABEL, TOPIC_LABEL } from '../../lib/fluency/labels';
import { DIFFICULTIES, FILTER_TOPICS, GENRES, PASSAGE_GRADES, PHONICS_FOCI, type Passage, type PassageCollection } from '../../lib/fluency/types';
import { FluencySubnav } from './parts';
import { useFavorites, usePassages } from './data';
import { PassageCover } from './Cover';
import { CollectionChoices, CollectionNameDialog, PopMenu, menuItem, useCollections } from './Collections';

/** Which group of passages is showing: everything, favorites, or one collection. */
type View = 'all' | 'favorites' | string;

// Filters and the chosen collection survive moving to a passage and back during this visit.
let remembered: { filters: PassageFilters; sort: PassageSort; view: View } = { filters: EMPTY_FILTERS, sort: 'grade', view: 'all' };

function Group<T extends string>({ legend, values, labels, chosen, onChange }: { legend: string; values: readonly T[]; labels: Record<T, string>; chosen: T[]; onChange: (v: T[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">{legend}</legend>
      <div className="space-y-1.5">
        {values.map((v) => (
          <Checkbox key={v} checked={chosen.includes(v)} onChange={(on) => onChange(on ? [...chosen, v] : chosen.filter((x) => x !== v))} label={labels[v]} />
        ))}
      </div>
    </fieldset>
  );
}

const TOPIC_FILTER_LABELS = { ...Object.fromEntries(FILTER_TOPICS.map((t) => [t, TOPIC_LABEL[t]])), other: 'Other topics' } as Record<(typeof FILTER_TOPICS)[number] | 'other', string>;

/** A pill that selects a collection (radio) or toggles a tag (pressed). */
function Chip({ selected, onClick, children, role, size = 'md', testId }: { selected: boolean; onClick: () => void; children: React.ReactNode; role: 'radio' | 'toggle'; size?: 'md' | 'sm'; testId?: string }) {
  return (
    <button
      type="button"
      role={role === 'radio' ? 'radio' : undefined}
      aria-checked={role === 'radio' ? selected : undefined}
      aria-pressed={role === 'toggle' ? selected : undefined}
      onClick={onClick}
      data-testid={testId}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap transition-colors',
        size === 'md' ? 'px-4 py-2 text-[14px]' : 'px-3 py-1 text-[13px]',
        selected ? 'border-primary/50 bg-primary-soft text-primary-ink' : 'border-line bg-surface text-ink hover:border-primary/40 hover:bg-surface-2',
      )}
    >
      {children}
    </button>
  );
}

function excerpt(text: string, n = 150): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > n ? flat.slice(0, n).replace(/\s+\S*$/, '') + '…' : flat;
}

function PassageCard({ p, favorite, collections, onNewCollection }: { p: Passage; favorite: boolean; collections: PassageCollection[]; onNewCollection: (passageId: string) => void }) {
  const href = `#/fluency/passages/${encodeURIComponent(p.id)}`;
  const tags = [GENRE_LABEL[p.genre], TOPIC_LABEL[p.topic], ...p.phonicsFocus.filter((f) => f !== 'general').map((f) => PHONICS_LABEL[f])];
  return (
    <li className="group flex flex-col rounded-2xl border border-line bg-surface shadow-[0_1px_3px_rgba(24,24,60,0.06)] transition-shadow hover:shadow-[0_8px_24px_rgba(24,24,60,0.10)] has-[[aria-expanded=true]]:z-20 relative" data-testid="passage-row">
      <div className="relative h-[132px] shrink-0">
        <PassageCover p={p} className="absolute inset-0 overflow-hidden rounded-t-[15px]" />
        <span className="absolute top-2.5 left-2.5 rounded-md bg-white/95 px-2 py-0.5 text-[11.5px] font-semibold text-[#1d2131] shadow-sm">{GRADE_LABEL[p.grade]}</span>
        <div className="absolute top-2 right-2 flex items-center gap-1.5">
          {favorite && (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow-sm" title="Favorite">
              <Star size={15} aria-hidden className="fill-[#E0A43A] text-[#E0A43A]" />
              <span className="sr-only">Favorite</span>
            </span>
          )}
          <PopMenu
            label={`Options for ${p.title}`}
            button={({ open, toggle, id }) => (
              <button
                type="button"
                onClick={toggle}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={open ? id : undefined}
                aria-label={`Options for ${p.title}`}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#3d4253] shadow-sm hover:bg-white"
              >
                <Ellipsis size={17} aria-hidden />
              </button>
            )}
          >
            {(close) => (
              <>
                <button type="button" role="menuitem" className={menuItem} onClick={() => void toggleFavorite(p.id)}>
                  <Star size={16} aria-hidden className={favorite ? 'fill-[#E0A43A] text-[#E0A43A]' : ''} />
                  {favorite ? `Remove ${p.title} from favorites` : `Add ${p.title} to favorites`}
                </button>
                <a role="menuitem" className={menuItem} href={`#/fluency/assess?passage=${encodeURIComponent(p.id)}`}>
                  <Timer size={16} aria-hidden />
                  Start fluency assessment
                </a>
                <a role="menuitem" className={menuItem} href={`${href}/print?layout=student`}>
                  <Printer size={16} aria-hidden />
                  Print passage
                </a>
                <div className="my-1 border-t border-line" />
                <CollectionChoices
                  passageId={p.id}
                  collections={collections}
                  onNew={() => {
                    close();
                    onNewCollection(p.id);
                  }}
                />
              </>
            )}
          </PopMenu>
        </div>
        <div className="absolute right-2.5 bottom-2.5 left-2.5 flex flex-wrap gap-1">
          {tags.slice(0, 2).map((t) => (
            <span key={t} className="rounded-md bg-[#14162a]/70 px-1.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-[2px]">
              {t}
            </span>
          ))}
          {tags.length > 2 && (
            <span className="rounded-md bg-[#14162a]/70 px-1.5 py-0.5 text-[11px] font-medium text-white" title={tags.slice(2).join(', ')}>
              +{tags.length - 2}
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-1 flex-col px-4 pt-3.5 pb-3">
        <h3 className="font-serif text-[18px] leading-snug font-bold text-heading">
          <a href={href} className="hover:text-primary-ink focus-visible:underline">
            {p.title}
          </a>
        </h3>
        <p className="mt-1.5 line-clamp-3 text-[13.5px] leading-relaxed text-muted">{excerpt(p.text)}</p>
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-2.5 text-[12px]">
          <span className="flex items-center gap-1.5 text-muted">
            <Type size={13} aria-hidden />
            {p.wordCount} words · {DIFFICULTY_LABEL[p.difficulty]}
            {!p.builtIn && <span className="rounded bg-amber-soft px-1.5 text-amber-ink">Mine</span>}
          </span>
          <a href={href} className="flex items-center gap-1 font-semibold text-primary-ink hover:underline" aria-label={`Read ${p.title}`}>
            Read <ArrowRight size={13} aria-hidden />
          </a>
        </div>
      </div>
    </li>
  );
}

export function LibraryPage() {
  const passages = usePassages();
  const favorites = useFavorites();
  const collections = useCollections();
  const { confirm, toast } = useUi();
  const [filters, setFilters] = useState<PassageFilters>(remembered.filters);
  const [sort, setSort] = useState<PassageSort>(remembered.sort);
  const [view, setView] = useState<View>(remembered.view);
  const [showFilters, setShowFilters] = useState(activeFilterCount(remembered.filters) - remembered.filters.topics.length > 0);
  const [naming, setNaming] = useState<null | { existing?: PassageCollection; addPassageId?: string }>(null);
  useEffect(() => {
    remembered = { filters, sort, view };
  }, [filters, sort, view]);

  const collection = view !== 'all' && view !== 'favorites' ? collections?.find((c) => c.id === view) : undefined;
  // A collection that was deleted (or not loaded yet) falls back to all passages.
  const effectiveView: View = view === 'all' || view === 'favorites' ? view : collection ? view : collections ? 'all' : view;

  const results = useMemo(() => {
    if (!passages) return [];
    const inView = collection ? passages.filter((p) => collection.passageIds.includes(p.id)) : passages;
    const filtered = filterPassages(inView, { ...filters, favoritesOnly: effectiveView === 'favorites' }, favorites);
    if (collection && sort === 'grade') {
      // In a collection, keep the teacher's order unless another sort is chosen.
      const order = new Map(collection.passageIds.map((id, i) => [id, i]));
      return [...filtered].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    }
    return sortPassages(filtered, sort);
  }, [passages, collection, filters, favorites, sort, effectiveView]);

  const set = <K extends keyof PassageFilters>(k: K, v: PassageFilters[K]) => setFilters((f) => ({ ...f, [k]: v }));
  const nActive = activeFilterCount({ ...filters, favoritesOnly: false });
  const panelCount = nActive - filters.topics.length;

  if (!passages || !collections) return <Spinner />;

  const heading = effectiveView === 'favorites' ? 'Favorites' : collection ? collection.name : 'All passages';
  const oneOf = <T extends string>(chosen: T[]) => (chosen.length === 1 ? chosen[0] : chosen.length === 0 ? '' : '__several');

  return (
    <>
      <PageHeader
        eyebrow="Passage Library"
        eyebrowIcon={BookOpenText}
        title="Passages"
        description="Browse and manage your passage library. Built-in passages are original and not standardized."
        actions={
          <>
            <Button icon={Timer} onClick={() => (location.hash = '#/fluency/assess')}>
              Start assessment
            </Button>
            <Button variant="primary" icon={Plus} onClick={() => (location.hash = '#/fluency/my-passages/new')}>
              New passage
            </Button>
          </>
        }
      />
      <FluencySubnav active="library" />

      <section aria-labelledby="collections-label" className="mb-6">
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <h2 id="collections-label" className="flex items-center gap-2 text-[12px] font-semibold tracking-[0.12em] text-soft uppercase">
            <FolderOpen size={15} aria-hidden />
            Collections
          </h2>
          <Button size="sm" icon={Plus} onClick={() => setNaming({})} className="rounded-full" data-testid="new-collection">
            New collection
          </Button>
        </div>
        <div role="radiogroup" aria-label="Show passages from" className="flex flex-wrap gap-2" data-testid="collection-chips">
          <Chip role="radio" selected={effectiveView === 'all'} onClick={() => setView('all')}>
            All
          </Chip>
          <Chip role="radio" selected={effectiveView === 'favorites'} onClick={() => setView('favorites')}>
            <Star size={14} aria-hidden className={effectiveView === 'favorites' ? 'fill-current' : ''} />
            Favorites
            <span className="text-[12px] opacity-70">{favorites.size}</span>
          </Chip>
          {collections.map((c) => (
            <Chip key={c.id} role="radio" selected={effectiveView === c.id} onClick={() => setView(c.id)} testId="collection-chip">
              {c.name}
              <span className="text-[12px] opacity-70">{c.passageIds.length}</span>
            </Chip>
          ))}
        </div>
      </section>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Library size={20} className="shrink-0 text-primary" aria-hidden />
          <h2 className="truncate text-[21px] font-bold tracking-tight text-heading" data-testid="view-heading">
            {heading}
          </h2>
          {collection && (
            <>
              <button type="button" onClick={() => setNaming({ existing: collection })} className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-soft hover:border-primary/40 hover:text-primary-ink" aria-label={`Rename ${collection.name}`} title="Rename collection">
                <Pencil size={15} aria-hidden />
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirm({ title: `Delete "${collection.name}"?`, message: 'The collection is removed. Its passages, results and practice are not changed.', confirmLabel: 'Delete collection', tone: 'danger' });
                  if (!ok) return;
                  await deleteCollection(collection.id);
                  setView('all');
                  toast('Collection deleted');
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-line text-soft hover:border-danger/40 hover:text-danger"
                aria-label={`Delete ${collection.name}`}
                title="Delete collection"
              >
                <Trash2 size={15} aria-hidden />
              </button>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput className="w-[260px] max-w-full" value={filters.query} onChange={(v) => set('query', v)} placeholder="Search passages…" label="Search passages" />
          <Select
            aria-label="Grade"
            className="w-auto"
            value={oneOf(filters.grades)}
            onChange={(e) => set('grades', e.target.value ? [e.target.value as Passage['grade']] : [])}
          >
            <option value="">All grades</option>
            {filters.grades.length > 1 && <option value="__several">{filters.grades.length} grades</option>}
            {PASSAGE_GRADES.map((g) => (
              <option key={g} value={g}>
                {GRADE_LABEL[g]}
              </option>
            ))}
          </Select>
          <Select aria-label="Genre" className="w-auto" value={oneOf(filters.genres)} onChange={(e) => set('genres', e.target.value ? [e.target.value as Passage['genre']] : [])}>
            <option value="">All genres</option>
            {filters.genres.length > 1 && <option value="__several">{filters.genres.length} genres</option>}
            {GENRES.map((g) => (
              <option key={g} value={g}>
                {GENRE_LABEL[g]}
              </option>
            ))}
          </Select>
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            aria-expanded={showFilters}
            aria-controls="more-filters"
            className={cx('relative flex h-[38px] items-center gap-1.5 rounded-lg border px-3 text-[13.5px] font-medium', showFilters || panelCount ? 'border-primary/50 bg-primary-soft text-primary-ink' : 'border-line-strong text-soft hover:bg-surface-2')}
          >
            <SlidersHorizontal size={15} aria-hidden />
            More filters{panelCount ? ` (${panelCount})` : ''}
          </button>
        </div>
      </div>

      {showFilters && (
        <div id="more-filters" className="card mb-4 p-4" aria-label="Filters" role="region">
          <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-5">
            <Group legend="Grade" values={PASSAGE_GRADES} labels={GRADE_LABEL} chosen={filters.grades} onChange={(v) => set('grades', v)} />
            <Group legend="Difficulty" values={DIFFICULTIES} labels={DIFFICULTY_LABEL} chosen={filters.difficulties} onChange={(v) => set('difficulties', v)} />
            <Group legend="Genre" values={GENRES} labels={GENRE_LABEL} chosen={filters.genres} onChange={(v) => set('genres', v)} />
            <Group legend="Phonics focus" values={PHONICS_FOCI} labels={PHONICS_LABEL} chosen={filters.phonics} onChange={(v) => set('phonics', v)} />
            <div className="space-y-4">
              <Group legend="Length" values={['short', 'medium', 'long'] as const} labels={LENGTH_LABEL} chosen={filters.lengths} onChange={(v) => set('lengths', v)} />
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">Show</span>
                <Select value={filters.source} onChange={(e) => set('source', e.target.value as PassageFilters['source'])} aria-label="Which passages">
                  <option value="all">Built-in and mine</option>
                  <option value="built-in">Built-in library</option>
                  <option value="mine">My passages</option>
                </Select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">Sort by</span>
                <Select value={sort} onChange={(e) => setSort(e.target.value as PassageSort)} aria-label="Sort passages">
                  <option value="grade">{collection ? 'Collection order' : 'Grade'}</option>
                  <option value="difficulty">Difficulty</option>
                  <option value="words">Word count</option>
                  <option value="title">Title</option>
                  <option value="recent">Recently added</option>
                </Select>
              </label>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <p className="text-[12px] text-muted">Length is relative to the grade. Choices in one group widen the search; different groups narrow it.</p>
            {nActive > 0 && (
              <Button size="sm" variant="ghost" icon={FilterX} onClick={() => setFilters({ ...EMPTY_FILTERS, query: filters.query })}>
                Clear
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label="Topic tags">
        <span className="mr-1 flex items-center gap-1.5 text-[12px] font-semibold tracking-[0.12em] text-soft uppercase">
          <Tag size={14} aria-hidden />
          Tags
        </span>
        {([...FILTER_TOPICS, 'other'] as const).map((t) => (
          <Chip key={t} role="toggle" size="sm" selected={filters.topics.includes(t)} onClick={() => set('topics', filters.topics.includes(t) ? filters.topics.filter((x) => x !== t) : [...filters.topics, t])}>
            {TOPIC_FILTER_LABELS[t].toLowerCase()}
          </Chip>
        ))}
        {nActive > 0 && !showFilters && (
          <Button size="sm" variant="ghost" icon={FilterX} onClick={() => setFilters({ ...EMPTY_FILTERS, query: filters.query })}>
            Clear
          </Button>
        )}
      </div>

      <section aria-label="Passages">
        <p className="mb-3 text-[13px] text-muted" role="status" data-testid="result-count">
          {results.length} {results.length === 1 ? 'passage' : 'passages'}
        </p>
        {results.length === 0 ? (
          <div className="card">
            {collection && collection.passageIds.length === 0 ? (
              <EmptyState icon={FolderOpen} title="This collection is empty">
                Open a passage's menu (the ••• button on its card) in All passages and tick this collection to add it.
              </EmptyState>
            ) : effectiveView === 'favorites' && favorites.size === 0 ? (
              <EmptyState icon={Star} title="No favorites yet">
                Choose “Add to favorites” in a passage's menu to keep it here.
              </EmptyState>
            ) : (
              <EmptyState icon={BookOpenText} title="No passages match" action={<Button onClick={() => setFilters(EMPTY_FILTERS)}>Clear search and filters</Button>}>
                Try fewer filters or a different word.
              </EmptyState>
            )}
          </div>
        ) : (
          <ul className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(250px,1fr))]">
            {results.map((p) => (
              <PassageCard key={p.id} p={p} favorite={favorites.has(p.id)} collections={collections} onNewCollection={(id) => setNaming({ addPassageId: id })} />
            ))}
          </ul>
        )}
      </section>

      {naming && (
        <CollectionNameDialog
          existing={naming.existing}
          addPassageId={naming.addPassageId}
          onClose={() => setNaming(null)}
          onSaved={(c) => {
            if (!naming.existing && !naming.addPassageId) setView(c.id);
          }}
        />
      )}
    </>
  );
}
