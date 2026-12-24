import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { RimDatabase, useDatabase, db } from '../../src/lib/db';
import { createBackup, validateBackupText, restoreBackup, removeSampleData } from '../../src/lib/backup';
import { loadSampleData, buildSampleData } from '../../src/lib/sample';
import { BUILT_IN_PASSAGES } from '../../src/lib/fluency/passages';
import { createCollection, deleteCollection, deleteCustomPassage, renameCollection, saveCustomPassage, setInCollection } from '../../src/lib/fluency/store';

let n = 0;
beforeEach(async () => {
  const fresh = new RimDatabase(`collections-${++n}`);
  useDatabase(fresh);
  await fresh.open();
});

const custom = { title: 'Rain Day', text: 'It is raining. We read a book.', grade: '1' as const, difficulty: 'beginning' as const, genre: 'narrative' as const, topic: 'weather' as const, phonicsFocus: ['general' as const], vocabulary: [], questions: [], source: 'typed' as const };

describe('passage collections', () => {
  it('creates, renames and deletes collections; names are required, trimmed and unique', async () => {
    const c = await createCollection('  Warm-up   reads ');
    expect(c.name).toBe('Warm-up reads');
    expect(c.passageIds).toEqual([]);
    await expect(createCollection('   ')).rejects.toThrow(/name/);
    await expect(createCollection('warm-up READS')).rejects.toThrow(/already a collection/);
    await expect(createCollection('x'.repeat(61))).rejects.toThrow(/60 characters/);
    const other = await createCollection('Benchmarks');
    await expect(renameCollection(other.id, 'Warm-up reads')).rejects.toThrow(/already a collection/);
    await renameCollection(other.id, 'Benchmark set');
    expect((await db.passageCollections.get(other.id))?.name).toBe('Benchmark set');
    await renameCollection(c.id, 'WARM-UP reads'); // renaming to a different case of its own name is fine
    await deleteCollection(c.id);
    expect((await db.passageCollections.toArray()).map((x) => x.name)).toEqual(['Benchmark set']);
  });

  it('adds and removes passages in order without duplicates; built-in and custom passages mix', async () => {
    const c = await createCollection('Grade 2 set', ['flp-2-01', 'flp-2-01']);
    expect(c.passageIds).toEqual(['flp-2-01']);
    const cp = await saveCustomPassage(custom);
    expect(await setInCollection(c.id, 'flp-2-05', true)).toBe(true);
    expect(await setInCollection(c.id, cp.id, true)).toBe(true);
    expect(await setInCollection(c.id, 'flp-2-05', true)).toBe(true); // already there: unchanged
    expect((await db.passageCollections.get(c.id))?.passageIds).toEqual(['flp-2-01', 'flp-2-05', cp.id]);
    expect(await setInCollection(c.id, 'flp-2-01', false)).toBe(false);
    expect((await db.passageCollections.get(c.id))?.passageIds).toEqual(['flp-2-05', cp.id]);
    await expect(setInCollection('missing', 'flp-2-01', true)).rejects.toThrow(/no longer exists/);
  });

  it('deleting a collection keeps the passages; deleting a custom passage removes it from every collection', async () => {
    const cp = await saveCustomPassage(custom);
    const a = await createCollection('A', ['flp-k-01', cp.id]);
    const b = await createCollection('B', [cp.id]);
    await deleteCustomPassage(cp.id);
    expect((await db.passageCollections.get(a.id))?.passageIds).toEqual(['flp-k-01']);
    expect((await db.passageCollections.get(b.id))?.passageIds).toEqual([]);
    await deleteCollection(a.id);
    expect(await db.passageCollections.count()).toBe(1);
  });

  it('backs up and restores collections, and rejects a damaged one', async () => {
    await createCollection('Warm-up reads', ['flp-k-01', 'flp-2-01']);
    const text = JSON.stringify(await createBackup());
    await db.passageCollections.clear();
    const v = validateBackupText(text);
    expect(v.ok).toBe(true);
    await restoreBackup(v.backup!, 'merge');
    expect((await db.passageCollections.toArray()).map((c) => [c.name, c.passageIds])).toEqual([['Warm-up reads', ['flp-k-01', 'flp-2-01']]]);
    const bad = validateBackupText(JSON.stringify({ app: 'reading-intervention-manager', formatVersion: 1, data: { passageCollections: [{ id: 'c', name: 'X', passageIds: 'flp-k-01' }, { id: 'd', passageIds: [] }] } }));
    expect(bad.ok).toBe(false);
    expect(bad.errors.join(' ')).toMatch(/has no passage list/);
    expect(bad.errors.join(' ')).toMatch(/"name"/);
  });

  it('restores a 1.3 backup that has no collections table', async () => {
    const old = { app: 'reading-intervention-manager', formatVersion: 1, appVersion: '1.3.1', exportedAt: '2026-12-24T00:00:00.000Z', settings: null, data: { passageFavorites: [{ passageId: 'flp-2-01', createdAt: '2026-12-01T00:00:00Z' }] } };
    const v = validateBackupText(JSON.stringify(old));
    expect(v.ok).toBe(true);
    await restoreBackup(v.backup!, 'replace');
    expect(await db.passageCollections.count()).toBe(0);
    expect(await db.passageFavorites.count()).toBe(1);
  });

  it('sample collections name real passages and are removed with the sample data', async () => {
    const ids = new Set(BUILT_IN_PASSAGES.map((p) => p.id));
    const sample = buildSampleData('2026-12-24').passageCollections as { passageIds: string[] }[];
    expect(sample.length).toBe(2);
    for (const c of sample) for (const id of c.passageIds) expect(ids.has(id)).toBe(true);
    await loadSampleData();
    const mine = await createCollection('Mine', ['flp-3-01']);
    expect(await db.passageCollections.count()).toBe(3);
    await removeSampleData();
    expect((await db.passageCollections.toArray()).map((c) => c.id)).toEqual([mine.id]);
  });
});
