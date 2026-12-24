/**
 * The one word-counting engine used everywhere in the fluency system: passage word counts, the
 * numbered words in the assessment screen, teacher print layouts and the custom-passage editor.
 *
 * Counting rules (documented for teachers in the user guide):
 * 1. Words are separated by spaces and line breaks.
 * 2. A word must contain at least one letter or digit. Punctuation on its own ("-", "&", "...")
 *    is not a word. Punctuation attached to a word ("dog," "“Look!”") does not change the count.
 * 3. Contractions and possessives are one word: don't, it's, they'll, Sam's.
 * 4. Hyphenated words are one word: well-known, twenty-one, ice-cream.
 * 5. Dashes between words separate them: "wait—listen" and "wait -- listen" are two words.
 *    An ellipsis between words separates them too.
 * 6. Numbers are one word each, however they are written: 7, 1,200, 3.5, 9:30, $4, 50%, 1990s.
 *    A number range with a dash ("1990–2000") is two words.
 * 7. Paragraphs are separated by a blank line. Single line breaks inside a paragraph are spaces.
 */

export interface Token {
  kind: 'word' | 'punct' | 'space';
  text: string;
  /** Word number from 0, across the whole passage (words only). */
  index?: number;
}

export interface TokenizedPassage {
  paragraphs: Token[][];
  /** Word tokens in reading order. */
  words: string[];
  count: number;
}

const HAS_WORD_CHAR = /[\p{L}\p{N}]/u;
/** Separators: whitespace, em dash, en dash, double hyphen, ellipsis (single character or three dots). */
const SPLIT = /(\s+|—|–|-{2,}|…|\.{3,})/u;

/** Normalize line endings, trim, and split into paragraphs on blank lines. */
export function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n+/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter((p) => p.length > 0);
}

export function isWord(chunk: string): boolean {
  return HAS_WORD_CHAR.test(chunk);
}

export function tokenize(text: string): TokenizedPassage {
  const paragraphs: Token[][] = [];
  const words: string[] = [];
  for (const para of splitParagraphs(text)) {
    const tokens: Token[] = [];
    for (const part of para.split(SPLIT)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) tokens.push({ kind: 'space', text: ' ' });
      else if (isWord(part)) {
        tokens.push({ kind: 'word', text: part, index: words.length });
        words.push(part);
      } else tokens.push({ kind: 'punct', text: part });
    }
    paragraphs.push(tokens);
  }
  return { paragraphs, words, count: words.length };
}

export function countWords(text: string): number {
  return tokenize(text).count;
}

/** A word without surrounding punctuation, lower case, for matching vocabulary and phonics patterns. */
export function bareWord(word: string): string {
  return word
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

/** Text with paragraphs normalized: what is stored for custom passages. */
export function normalizePassageText(text: string): string {
  return splitParagraphs(text)
    .map((p) => p.replace(/[ \t\u00a0]+/g, ' '))
    .join('\n\n');
}
