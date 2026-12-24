import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, FolderPlus } from 'lucide-react';
import { Button, Field, Input, Modal, cx } from '../../components/ui';
import { useUi } from '../../app/context';
import { db } from '../../lib/db';
import { COLLECTION_NAME_MAX, createCollection, renameCollection, setInCollection } from '../../lib/fluency/store';
import type { PassageCollection } from '../../lib/fluency/types';

/** Teacher collections, oldest first (the order they were made). undefined while loading. */
export function useCollections(): PassageCollection[] | undefined {
  return useLiveQuery(async () => (await db.passageCollections.toArray()).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name)), []);
}

/** Create or rename a collection. */
export function CollectionNameDialog({
  existing,
  addPassageId,
  onClose,
  onSaved,
}: {
  existing?: PassageCollection;
  /** When creating from a passage, the new collection starts with it. */
  addPassageId?: string;
  onClose: () => void;
  onSaved?: (c: { id: string; name: string }) => void;
}) {
  const { toast } = useUi();
  const [name, setName] = useState(existing?.name ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      if (existing) {
        await renameCollection(existing.id, name);
        toast('Collection renamed');
        onSaved?.({ id: existing.id, name: name.trim() });
      } else {
        const c = await createCollection(name, addPassageId ? [addPassageId] : []);
        toast(addPassageId ? `Added to the new collection "${c.name}"` : `Collection "${c.name}" created`);
        onSaved?.(c);
      }
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={existing ? 'Rename collection' : 'New collection'}
      description={existing ? undefined : 'Group passages you use together, such as warm-up reads or a benchmark set. A passage can be in several collections.'}
      initialFocus="#collection-name"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => void save()} disabled={busy || !name.trim()} data-testid="collection-save">
            {existing ? 'Rename' : 'Create collection'}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void save();
        }}
      >
        <Field label="Name" htmlFor="collection-name" error={error || undefined}>
          <Input id="collection-name" value={name} maxLength={COLLECTION_NAME_MAX} onChange={(e) => setName(e.target.value)} aria-invalid={!!error} />
        </Field>
      </form>
    </Modal>
  );
}

/** A small menu anchored to a button. Closes on Escape, on a click outside, or when an item asks it to. */
export function PopMenu({ button, children, label, align = 'right' }: { button: (p: { open: boolean; toggle: () => void; id: string }) => ReactNode; children: (close: () => void) => ReactNode; label: string; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useRef(`menu-${Math.random().toString(36).slice(2, 9)}`).current;
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        (ref.current?.querySelector('[aria-haspopup]') as HTMLElement | null)?.focus();
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    const first = ref.current?.querySelector<HTMLElement>('[role="menu"] button, [role="menu"] a');
    first?.focus();
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      {button({ open, toggle: () => setOpen((o) => !o), id })}
      {open && (
        <div
          id={id}
          role="menu"
          aria-label={label}
          className={cx('absolute top-full z-30 mt-1.5 w-64 rounded-xl border border-line bg-surface p-1.5 text-[13.5px] shadow-[0_10px_30px_rgba(20,20,60,0.14)]', align === 'right' ? 'right-0' : 'left-0')}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export const menuItem = 'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-ink hover:bg-surface-3 focus:bg-surface-3 focus:outline-none';

/** Menu rows that add a passage to (or take it out of) each collection, plus "New collection…". */
export function CollectionChoices({ passageId, collections, onNew }: { passageId: string; collections: PassageCollection[]; onNew: () => void }) {
  const { toast } = useUi();
  return (
    <>
      <p className="px-2.5 pt-1 pb-1 text-[11px] font-semibold tracking-[0.12em] text-muted uppercase">Collections</p>
      {collections.length === 0 && <p className="px-2.5 pb-1.5 text-[12.5px] text-muted">No collections yet.</p>}
      {collections.map((c) => {
        const on = c.passageIds.includes(passageId);
        return (
          <button
            key={c.id}
            type="button"
            role="menuitemcheckbox"
            aria-checked={on}
            className={menuItem}
            onClick={async () => {
              await setInCollection(c.id, passageId, !on);
              toast(on ? `Removed from "${c.name}"` : `Added to "${c.name}"`);
            }}
          >
            <span className={cx('flex h-4 w-4 shrink-0 items-center justify-center rounded border', on ? 'border-primary bg-primary text-primary-fg' : 'border-line-strong')}>{on && <Check size={12} strokeWidth={3} aria-hidden />}</span>
            <span className="truncate">{c.name}</span>
          </button>
        );
      })}
      <button type="button" role="menuitem" className={cx(menuItem, 'text-primary-ink')} onClick={onNew}>
        <FolderPlus size={16} aria-hidden />
        New collection…
      </button>
    </>
  );
}
