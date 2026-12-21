/**
 * The 13 phonics skill sets used to organize imported phonics assessments (version 1.1).
 *
 * These sit alongside the Skill Tracker's categories rather than replacing them: imported results
 * are recorded per skill set (scores over time), and the teacher may choose to also update
 * individual Skill Tracker statuses when finalizing. Nothing changes a mastery status automatically.
 */
export interface PhonicsSkillSet {
  id: number; // 1-13
  name: string;
  /** Words and phrases used to recognize the skill set in a section heading. */
  aliases: RegExp;
  /** Skill Tracker category ids that relate to this skill set (for optional status updates). */
  trackerCategories: string[];
}

export const PHONICS_SKILL_SETS: PhonicsSkillSet[] = [
  { id: 1, name: 'Letter Names', aliases: /\bletter[- ]?names?\b|\bname the letters?\b|\balphabet\b/i, trackerCategories: ['cat-alphabet'] },
  { id: 2, name: 'Letter Sounds', aliases: /\bletter[- ]?sounds?\b|\bsounds? of (the )?letters?\b|\bletter[- ]sound\b/i, trackerCategories: ['cat-letter-sounds'] },
  { id: 3, name: 'VC and CVC', aliases: /\bc?vc\b|\bcvc\b|\bvc and cvc\b|\bshort[- ]vowel words?\b/i, trackerCategories: ['cat-short-vowels', 'cat-blending'] },
  {
    id: 4,
    name: 'Common Beginning and Ending Consonant Digraphs',
    aliases: /\bconsonant digraphs?\b|\b(beginning|ending) digraphs?\b|\bdigraphs?\b(?!.*vowel)/i,
    trackerCategories: ['cat-digraphs'],
  },
  { id: 5, name: 'CVCC and CCVC', aliases: /\bcvcc\b|\bccvc\b|\bconsonant blends?\b|\bblends?\b/i, trackerCategories: ['cat-blends'] },
  { id: 6, name: 'Silent e', aliases: /\bsilent[- ]?e\b|\bvce\b|\bmagic[- ]?e\b|\bfinal[- ]?e\b|\bcvce\b/i, trackerCategories: ['cat-long-vowels'] },
  { id: 7, name: 'R-Controlled Vowels', aliases: /\br[- ]?controlled\b|\bbossy[- ]?r\b/i, trackerCategories: ['cat-r-controlled'] },
  {
    id: 8,
    name: 'Advanced Consonant Sounds and Silent Consonants',
    aliases: /\badvanced consonants?\b|\bsilent consonants?\b|\bsoft [cg]\b|\bhard and soft\b|\bsilent letters?\b/i,
    trackerCategories: ['cat-letter-sounds', 'cat-decoding'],
  },
  {
    id: 9,
    name: 'Vowel Digraphs, Diphthongs, and Advanced Vowel Sounds',
    aliases: /\bvowel (digraphs?|teams?|patterns?)\b|\bdiphthongs?\b|\badvanced vowels?\b/i,
    trackerCategories: ['cat-vowel-teams'],
  },
  { id: 10, name: 'Common Prefixes and Common Suffixes', aliases: /\bprefix(es)?\b|\bsuffix(es)?\b|\baffix(es)?\b/i, trackerCategories: ['cat-syllables', 'cat-word-recognition'] },
  { id: 11, name: 'Two Syllables', aliases: /\b(two|2)[- ]?syllables?\b/i, trackerCategories: ['cat-syllables'] },
  { id: 12, name: 'Three Syllables', aliases: /\b(three|3)[- ]?syllables?\b/i, trackerCategories: ['cat-syllables'] },
  { id: 13, name: 'Four Syllables', aliases: /\b(four|4)[- ]?syllables?\b/i, trackerCategories: ['cat-syllables'] },
];

export function skillSetName(id: number | undefined): string {
  const s = PHONICS_SKILL_SETS.find((x) => x.id === id);
  return s ? `Skill Set ${s.id}: ${s.name}` : '';
}

/**
 * Suggests a skill set for a heading. "Skill Set 6" (explicit number) is certain; a match on the
 * name or a known phrase is a suggestion the teacher confirms.
 */
export function matchSkillSet(heading: string): { id: number; certainty: 'high' | 'medium' } | null {
  const explicit = heading.match(/\bskill[- ]?set\s*#?\s*(\d{1,2})\b/i);
  if (explicit) {
    const n = Number(explicit[1]);
    if (n >= 1 && n <= 13) return { id: n, certainty: 'high' };
  }
  // Prefer the most specific alias: later skill sets have more specific phrases (e.g. vowel digraphs
  // before plain digraphs, syllable counts before prefixes).
  for (const s of [...PHONICS_SKILL_SETS].reverse()) {
    if (s.aliases.test(heading)) return { id: s.id, certainty: 'medium' };
  }
  return null;
}
