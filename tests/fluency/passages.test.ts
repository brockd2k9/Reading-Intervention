// Verifies the 100 built-in passages with the application's own word-counting engine.
import { describe, expect, it } from 'vitest';
import { BUILT_IN_PASSAGES, PASSAGE_SOURCES } from '../../src/lib/fluency/passages';
import { WORD_COUNTS } from '../../src/lib/fluency/passages/counts';
import { countWords, tokenize, bareWord } from '../../src/lib/fluency/wordcount';
import { GRADE_WORD_RANGE } from '../../src/lib/fluency/lengths';
import { DIFFICULTIES, GENRES, PASSAGE_GRADES, PHONICS_FOCI, TOPICS } from '../../src/lib/fluency/types';
import { fromBuiltIn } from '../../src/lib/fluency/library';

const P = BUILT_IN_PASSAGES;

describe('built-in passage library', () => {
  it('has 100 passages with the required grade distribution', () => {
    expect(P).toHaveLength(100);
    const by = (gs: string[]) => P.filter((p) => gs.includes(p.grade)).length;
    expect(by(['K', '1'])).toBe(25);
    expect(by(['2'])).toBe(20);
    expect(by(['3'])).toBe(20);
    expect(by(['4'])).toBe(15);
    expect(by(['5'])).toBe(10);
    expect(by(['6'])).toBe(10);
  });

  it('stores word counts that match the word-counting engine', () => {
    for (const p of PASSAGE_SOURCES) {
      expect(WORD_COUNTS[p.id], p.id).toBe(countWords(p.text));
      expect(fromBuiltIn(BUILT_IN_PASSAGES.find((b) => b.id === p.id)!).wordCount).toBe(countWords(p.text));
    }
    expect(Object.keys(WORD_COUNTS).sort()).toEqual(P.map((p) => p.id).sort());
  });

  it('keeps each passage within its grade length range', () => {
    for (const p of P) {
      const [lo, hi] = GRADE_WORD_RANGE[p.grade];
      expect(p.wordCount, `${p.id} ${p.title}`).toBeGreaterThanOrEqual(lo);
      expect(p.wordCount, `${p.id} ${p.title}`).toBeLessThanOrEqual(hi);
    }
  });

  it('has unique ids and titles and no missing content', () => {
    expect(new Set(P.map((p) => p.id)).size).toBe(100);
    expect(new Set(P.map((p) => p.title.trim().toLowerCase())).size).toBe(100);
    for (const p of P) {
      expect(p.id).toMatch(/^flp-(k|1|2|3|4|5|6)-\d{2}$/);
      expect(p.title.trim().length, p.id).toBeGreaterThan(2);
      expect(p.text.trim().length, p.id).toBeGreaterThan(50);
      expect(p.vocabulary.length, `${p.id} vocabulary`).toBeGreaterThanOrEqual(2);
      expect(p.phonicsFocus.length, `${p.id} phonics`).toBeGreaterThanOrEqual(1);
      expect(p.text, p.id).not.toMatch(/TODO|lorem|\[.*?\]|\{|\}/i);
      if (p.wordCount > 90) expect(p.text.includes('\n\n'), `${p.id} paragraphs`).toBe(true);
    }
  });

  it('uses valid labels', () => {
    for (const p of P) {
      expect(PASSAGE_GRADES).toContain(p.grade);
      expect(DIFFICULTIES).toContain(p.difficulty);
      expect(GENRES).toContain(p.genre);
      expect(TOPICS).toContain(p.topic);
      for (const f of p.phonicsFocus) expect(PHONICS_FOCI).toContain(f);
    }
  });

  it('lists vocabulary that appears in the passage text', () => {
    for (const p of P) {
      const words = new Set(tokenize(p.text).words.map(bareWord));
      for (const v of p.vocabulary) for (const w of v.toLowerCase().split(/\s+/)) expect(words.has(w), `${p.id}: "${v}"`).toBe(true);
    }
  });

  it('has well-formed comprehension questions', () => {
    for (const p of P) {
      const ids = new Set<string>();
      for (const q of p.questions) {
        expect(ids.has(q.id), `${p.id} ${q.id}`).toBe(false);
        ids.add(q.id);
        expect(q.prompt.trim().length).toBeGreaterThan(5);
        if (q.kind === 'mc') {
          expect(q.options!.length).toBeGreaterThanOrEqual(3);
          expect(q.options).toContain(q.answer);
          expect(new Set(q.options).size).toBe(q.options!.length);
        }
        if (q.kind === 'tf') expect(['true', 'false']).toContain(q.answer);
      }
    }
  });

  it('has no duplicated or near-duplicated passage text', () => {
    // Share of word 6-grams in common between any two passages.
    const grams = P.map((p) => {
      const w = tokenize(p.text).words.map(bareWord);
      const s = new Set<string>();
      for (let i = 0; i + 6 <= w.length; i++) s.add(w.slice(i, i + 6).join(' '));
      return s;
    });
    let worst = { share: 0, a: '', b: '' };
    for (let i = 0; i < P.length; i++)
      for (let j = i + 1; j < P.length; j++) {
        let shared = 0;
        for (const g of grams[i]) if (grams[j].has(g)) shared++;
        const share = shared / Math.min(grams[i].size, grams[j].size);
        if (share > worst.share) worst = { share, a: P[i].id, b: P[j].id };
      }
    expect(worst.share, `${worst.a} and ${worst.b}`).toBeLessThan(0.05);
    // Repeated sentences across passages.
    const seen = new Map<string, string>();
    for (const p of P)
      for (const s of p.text.split(/(?<=[.!?])\s+/)) {
        const k = s.toLowerCase().replace(/[^a-z ]/g, '').trim();
        if (k.split(' ').length < 7) continue;
        expect(seen.get(k) && seen.get(k) !== p.id ? `${seen.get(k)} / ${p.id}: ${s}` : '').toBe('');
        seen.set(k, p.id);
      }
  });
});
