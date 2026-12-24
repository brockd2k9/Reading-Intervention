import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../lib/db';
import { BUILT_IN_PASSAGES } from '../../lib/fluency/passages';
import { fromBuiltIn, fromCustom } from '../../lib/fluency/library';
import type { Passage } from '../../lib/fluency/types';

export const BUILT_IN_LIST: Passage[] = BUILT_IN_PASSAGES.map(fromBuiltIn);

/** Built-in and teacher-made passages. undefined while loading. */
export function usePassages(): Passage[] | undefined {
  const custom = useLiveQuery(() => db.customPassages.toArray(), []);
  return useMemo(() => (custom ? [...BUILT_IN_LIST, ...custom.map(fromCustom)] : undefined), [custom]);
}

/** One passage; null when not found, undefined while loading. */
export function usePassage(id: string | undefined | null): Passage | null | undefined {
  const builtIn = id ? BUILT_IN_LIST.find((p) => p.id === id) : undefined;
  const custom = useLiveQuery(async () => (id && !builtIn ? ((await db.customPassages.get(id)) ?? null) : null), [id, !!builtIn]);
  if (!id) return null;
  if (builtIn) return builtIn;
  if (custom === undefined) return undefined;
  return custom ? fromCustom(custom) : null;
}

export function useFavorites(): Set<string> {
  const rows = useLiveQuery(() => db.passageFavorites.toArray(), []);
  return useMemo(() => new Set((rows ?? []).map((r) => r.passageId)), [rows]);
}
