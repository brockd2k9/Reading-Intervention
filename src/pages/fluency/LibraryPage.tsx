import { useEffect, useMemo, useState } from 'react';
import { BookOpenText, FilterX, Plus, SlidersHorizontal } from 'lucide-react';
import { Button, Checkbox, EmptyState, PageHeader, SearchInput, Select, Spinner, cx } from '../../components/ui';
import { toggleFavorite } from '../../lib/fluency/store';
import { EMPTY_FILTERS, activeFilterCount, filterPassages, sortPassages, type PassageFilters, type PassageSort } from '../../lib/fluency/library';
import { DIFFICULTY_LABEL, GENRE_LABEL, GRADE_LABEL, LENGTH_LABEL, PHONICS_LABEL, TOPIC_LABEL } from '../../lib/fluency/labels';
import { DIFFICULTIES, FILTER_TOPICS, GENRES, PASSAGE_GRADES, PHONICS_FOCI } from '../../lib/fluency/types';
import { FavoriteStar, FluencySubnav, PassageBadges } from './parts';
import { useFavorites, usePassages } from './data';

// Filters survive moving to a passage and back during this visit.
let remembered: { filters: PassageFilters; sort: PassageSort } = { filters: EMPTY_FILTERS, sort: 'grade' };

function Group<T extends string>({ legend, values, labels, chosen, onChange }: { legend: string; values: readonly T[]; labels: Record<T, string>; chosen: T[]; onChange: (v: T[]) => void }) {
  return (
    <fieldset className="border-t border-line pt-3">
      <legend className="mb-1.5 text-[12px] font-semibold tracking-wide text-muted uppercase">{legend}</legend>
      <div className="space-y-1.5">
        {values.map((v) => (
          <Checkbox key={v} checked={chosen.includes(v)} onChange={(on) => onChange(on ? [...chosen, v] : chosen.filter((x) => x !== v))} label={labels[v]} />
        ))}
      </div>
    </fieldset>
  );
}

const TOPIC_FILTER_LABELS = { ...Object.fromEntries(FILTER_TOPICS.map((t) => [t, TOPIC_LABEL[t]])), other: 'Other' } as Record<(typeof FILTER_TOPICS)[number] | 'other', string>;

export function LibraryPage() {
  const passages = usePassages();
  const favorites = useFavorites();
  const [filters, setFilters] = useState<PassageFilters>(remembered.filters);
  const [sort, setSort] = useState<PassageSort>(remembered.sort);
  const [showFilters, setShowFilters] = useState(false);
  useEffect(() => {
    remembered = { filters, sort };
  }, [filters, sort]);

  const results = useMemo(() => (passages ? sortPassages(filterPassages(passages, filters, favorites), sort) : []), [passages, filters, favorites, sort]);
  const set = <K extends keyof PassageFilters>(k: K, v: PassageFilters[K]) => setFilters((f) => ({ ...f, [k]: v }));
  const nActive = activeFilterCount(filters);

  if (!passages) return <Spinner />;

  return (
    <>
      <PageHeader
        title="Fluency"
        description="Original reading passages for timed oral reading, repeated reading practice and fluency progress. The passages are not standardized or equated for difficulty."
        actions={
          <>
            <Button icon={Plus} onClick={() => (location.hash = '#/fluency/my-passages/new')}>
              New passage
            </Button>
            <Button variant="primary" icon={BookOpenText} onClick={() => (location.hash = '#/fluency/assess')}>
              Start assessment
            </Button>
          </>
        }
      />
      <FluencySubnav active="library" />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput className="min-w-[240px] flex-1" value={filters.query} onChange={(v) => set('query', v)} placeholder="Search titles, topics, vocabulary or words in the passage" label="Search passages" />
        <label className="flex items-center gap-2 text-[13px] text-muted">
          Sort
          <Select value={sort} onChange={(e) => setSort(e.target.value as PassageSort)} className="w-auto" aria-label="Sort passages">
            <option value="grade">Grade</option>
            <option value="difficulty">Difficulty</option>
            <option value="words">Word count</option>
            <option value="title">Title</option>
            <option value="recent">Recently added</option>
          </Select>
        </label>
        <Button className="lg:hidden" icon={SlidersHorizontal} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
          Filters{nActive ? ` (${nActive})` : ''}
        </Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[230px_1fr]">
        <aside className={cx('card h-fit p-4', !showFilters && 'hidden lg:block')} aria-label="Filters">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-heading">Filters</h2>
            {nActive > 0 && (
              <Button size="sm" variant="ghost" icon={FilterX} onClick={() => setFilters({ ...EMPTY_FILTERS, query: filters.query })}>
                Clear
              </Button>
            )}
          </div>
          <div className="space-y-3">
            <fieldset>
              <legend className="sr-only">Show</legend>
              <Select value={filters.source} onChange={(e) => set('source', e.target.value as PassageFilters['source'])} aria-label="Which passages">
                <option value="all">All passages</option>
                <option value="built-in">Built-in library</option>
                <option value="mine">My passages</option>
              </Select>
              <div className="mt-2">
                <Checkbox checked={filters.favoritesOnly} onChange={(v) => set('favoritesOnly', v)} label="Favorites only" />
              </div>
            </fieldset>
            <Group legend="Grade" values={PASSAGE_GRADES} labels={GRADE_LABEL} chosen={filters.grades} onChange={(v) => set('grades', v)} />
            <Group legend="Difficulty" values={DIFFICULTIES} labels={DIFFICULTY_LABEL} chosen={filters.difficulties} onChange={(v) => set('difficulties', v)} />
            <Group legend="Genre" values={GENRES} labels={GENRE_LABEL} chosen={filters.genres} onChange={(v) => set('genres', v)} />
            <Group legend="Topic" values={[...FILTER_TOPICS, 'other'] as const} labels={TOPIC_FILTER_LABELS} chosen={filters.topics} onChange={(v) => set('topics', v)} />
            <Group legend="Phonics focus" values={PHONICS_FOCI} labels={PHONICS_LABEL} chosen={filters.phonics} onChange={(v) => set('phonics', v)} />
            <Group legend="Length" values={['short', 'medium', 'long'] as const} labels={LENGTH_LABEL} chosen={filters.lengths} onChange={(v) => set('lengths', v)} />
            <p className="text-[11.5px] text-muted">Length is relative to the grade. Choices in one group widen the search; different groups narrow it.</p>
          </div>
        </aside>

        <section aria-label="Passages">
          <p className="mb-2 text-[13px] text-muted" role="status" data-testid="result-count">
            {results.length} {results.length === 1 ? 'passage' : 'passages'}
          </p>
          {results.length === 0 ? (
            <div className="card">
              <EmptyState icon={BookOpenText} title="No passages match" action={<Button onClick={() => setFilters(EMPTY_FILTERS)}>Clear search and filters</Button>}>
                Try fewer filters or a different word.
              </EmptyState>
            </div>
          ) : (
            <ul className="space-y-2">
              {results.map((p) => (
                <li key={p.id} className="card flex items-start gap-3 px-4 py-3" data-testid="passage-row">
                  <div className="min-w-0 flex-1">
                    <a href={`#/fluency/passages/${encodeURIComponent(p.id)}`} className="text-[15px] font-semibold text-heading hover:underline">
                      {p.title}
                    </a>
                    <p className="mt-0.5 line-clamp-1 text-[13px] text-muted">{p.text.split('\n')[0]}</p>
                    <div className="mt-2">
                      <PassageBadges p={p} compact />
                    </div>
                  </div>
                  <span className="hidden text-[12px] text-muted sm:block">{TOPIC_LABEL[p.topic]}</span>
                  <FavoriteStar on={favorites.has(p.id)} onToggle={() => void toggleFavorite(p.id)} title={p.title} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
