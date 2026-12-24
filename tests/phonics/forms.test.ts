import { describe, expect, it } from 'vitest';
import { BUILT_IN_CONFIGS, BUILT_IN_FORMS, FORM_A, FORM_B, TASK_MAX } from '../../src/lib/phonics/forms';
import { ALL_SETS, scoreSession, taskMax } from '../../src/lib/phonics/scoring';
import { PHONICS_SKILL_SETS } from '../../src/lib/importer/skillSets';

describe('built-in Quick Phonics forms', () => {
  it('cover all 13 skill sets with the required tasks and maximum scores', () => {
    const expected = Object.entries(TASK_MAX);
    for (const f of BUILT_IN_FORMS) {
      expect(f.tasks.map((t) => [t.id, taskMax(t)])).toEqual(expected);
      expect([...new Set(f.tasks.map((t) => t.skillSet))]).toEqual(ALL_SETS);
      const res = scoreSession({ form: f, skillSets: ALL_SETS, responses: {} });
      expect(res.map((r) => r.max)).toEqual([26, 26, 30, 20, 20, 20, 20, 20, 20, 10, 10, 10, 10]);
      expect(res.map((r) => r.name)).toEqual(PHONICS_SKILL_SETS.map((s) => s.name));
    }
  });

  it('use the same task ids on every form so results compare task by task', () => {
    expect(FORM_A.tasks.map((t) => t.id)).toEqual(FORM_B.tasks.map((t) => t.id));
  });

  it('letter names: all 26 letters once, 13 uppercase and 13 lowercase', () => {
    for (const f of BUILT_IN_FORMS) {
      const items = f.tasks.find((t) => t.id === 's1a')!.items;
      expect(items.map((i) => i.display.toLowerCase()).sort().join('')).toBe('abcdefghijklmnopqrstuvwxyz');
      expect(items.filter((i) => i.display === i.display.toUpperCase())).toHaveLength(13);
    }
  });

  it('letter sounds: 26 letters, 21 consonants and 5 vowels', () => {
    for (const f of BUILT_IN_FORMS) {
      const items = f.tasks.find((t) => t.id === 's2a')!.items;
      expect(items.map((i) => i.display).sort().join('')).toBe('abcdefghijklmnopqrstuvwxyz');
      expect(items.filter((i) => i.group === 'consonant')).toHaveLength(21);
      expect(items.filter((i) => i.group === 'vowel').map((i) => i.display).sort()).toEqual(['a', 'e', 'i', 'o', 'u']);
    }
  });

  it('every item has a unique id, something to show and an expected response', () => {
    for (const f of BUILT_IN_FORMS) {
      const ids = f.tasks.flatMap((t) => t.items.map((i) => i.id));
      expect(new Set(ids).size).toBe(ids.length);
      for (const t of f.tasks) for (const i of t.items) expect(i.display.trim() && i.expected.trim()).toBeTruthy();
    }
  });

  it('forms A and B use different words', () => {
    const words = (f: typeof FORM_A) => new Set(f.tasks.filter((t) => t.skillSet >= 3).flatMap((t) => t.items.map((i) => i.display)));
    const a = words(FORM_A);
    const shared = [...words(FORM_B)].filter((w) => a.has(w));
    expect(shared.length).toBeLessThanOrEqual(2);
  });

  it('pattern words contain their pattern', () => {
    for (const f of BUILT_IN_FORMS) {
      for (const t of f.tasks.filter((x) => [4, 5, 7, 9].includes(x.skillSet))) {
        for (const i of t.items) for (const p of (i.pattern ?? '').split('/')) expect(i.display, `${i.id}`).toContain(p);
      }
      for (const i of f.tasks.filter((x) => x.skillSet === 6).flatMap((t) => t.items)) expect(i.display.endsWith('e')).toBe(true);
    }
  });

  it('built-in configurations name valid skill sets', () => {
    for (const c of BUILT_IN_CONFIGS) expect(c.skillSets.every((n) => n >= 1 && n <= 13)).toBe(true);
    expect(BUILT_IN_CONFIGS.map((c) => c.name)).toEqual(
      expect.arrayContaining(['Beginning Phonics Assessment', 'Short Vowel Assessment', 'Advanced Phonics Assessment', 'Multisyllabic Word Assessment']),
    );
  });
});
