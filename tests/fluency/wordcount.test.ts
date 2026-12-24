import { describe, expect, it } from 'vitest';
import { bareWord, countWords, normalizePassageText, splitParagraphs, tokenize } from '../../src/lib/fluency/wordcount';

describe('word counting rules', () => {
  it('counts simple words separated by spaces and line breaks', () => {
    expect(countWords('The cat sat on the mat.')).toBe(6);
    expect(countWords('The cat\nsat on\n\nthe mat.')).toBe(6);
    expect(countWords('   ')).toBe(0);
    expect(countWords('')).toBe(0);
  });

  it('counts contractions and possessives as one word', () => {
    expect(countWords("Don't stop, it's Sam's turn and they'll wait.")).toBe(8);
    expect(countWords('I’m sure we’re late.')).toBe(4); // curly apostrophes
  });

  it('counts hyphenated words as one word', () => {
    expect(countWords('A well-known twenty-one-year-old ate ice-cream.')).toBe(5);
  });

  it('splits words joined by dashes or an ellipsis', () => {
    expect(countWords('Wait—listen.')).toBe(2);
    expect(countWords('Wait – listen.')).toBe(2);
    expect(countWords('Wait--listen.')).toBe(2);
    expect(countWords('Well...maybe.')).toBe(2);
    expect(countWords('Well…maybe.')).toBe(2);
  });

  it('never counts punctuation on its own', () => {
    expect(countWords('Run - jump & hop !')).toBe(3);
    expect(countWords('“Look!” said Ana.')).toBe(3);
    expect(countWords('... — ! ?')).toBe(0);
  });

  it('counts numbers as one word each', () => {
    expect(countWords('In 1990 about 1,200 people paid $4 for 3.5 hours at 9:30 with 50% off.')).toBe(15);
    expect(countWords('From 1990–2000 and the 1800s.')).toBe(6);
  });

  it('keeps paragraphs and numbers words across them', () => {
    const t = tokenize('One two.\n\nThree four five.\r\n\r\nSix');
    expect(t.paragraphs).toHaveLength(3);
    expect(t.count).toBe(6);
    const indexes = t.paragraphs.flat().filter((x) => x.kind === 'word').map((x) => x.index);
    expect(indexes).toEqual([0, 1, 2, 3, 4, 5]);
    expect(t.words[2]).toBe('Three');
  });

  it('keeps attached punctuation for display without changing the count', () => {
    const t = tokenize('“Hi,” she said—quietly.');
    expect(t.words).toEqual(['“Hi,”', 'she', 'said', 'quietly.']);
    expect(t.paragraphs[0].some((x) => x.kind === 'punct' && x.text === '—')).toBe(true);
  });

  it('normalizes paragraphs the same way it counts them', () => {
    expect(splitParagraphs('a\nb\n\n\n c ')).toEqual(['a b', 'c']);
    expect(normalizePassageText('a\r\nb\r\n\r\nc')).toBe('a b\n\nc');
  });

  it('strips punctuation for matching', () => {
    expect(bareWord('“Ship!”')).toBe('ship');
    expect(bareWord('Don’t')).toBe("don't");
    expect(bareWord('well-known,')).toBe('well-known');
  });
});
