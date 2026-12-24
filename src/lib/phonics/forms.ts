/**
 * Built-in Quick Phonics Assessment forms. Every item was written for this application.
 *
 * Words are ordinary English words or made-up words built from the target pattern; they are not
 * taken from any published assessment's word lists, and their order and selection are original.
 * Made-up words were chosen not to be English words in common use.
 */
import type { ErrorCategory, ItemKind, PhonicsConfig, PhonicsForm, PhonicsItem, PhonicsTask, TaskScoring } from './types';

const ONE: TaskScoring = { method: 'item' };
/** Made-up CVC words: 2 points for reading the whole word, 1 for producing every sound without blending. */
const BLEND_2: TaskScoring = {
  method: 'parts',
  pointsPerItem: 2,
  levels: [
    { points: 2, label: 'Whole word' },
    { points: 1, label: 'All sounds, not blended' },
    { points: 0, label: 'Not read correctly' },
  ],
};

const SOUND: Record<string, string> = {
  a: '/ă/ as in apple',
  e: '/ĕ/ as in egg',
  i: '/ĭ/ as in itch',
  o: '/ŏ/ as in octopus',
  u: '/ŭ/ as in up',
  c: '/k/ (accept /s/)',
  g: '/g/ (accept /j/)',
  q: '/kw/',
  x: '/ks/',
  y: '/y/ as in yes',
};
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u']);

function letterNames(prefix: string, letters: string): PhonicsItem[] {
  return letters.split(' ').map((l, i) => ({ id: `${prefix}-${i + 1}`, display: l, expected: `${l.toUpperCase()} (the letter name)`, pattern: l === l.toUpperCase() ? 'uppercase' : 'lowercase' }));
}
function letterSounds(prefix: string, letters: string): PhonicsItem[] {
  return letters.split(' ').map((l, i) => ({
    id: `${prefix}-${i + 1}`,
    display: l,
    expected: SOUND[l] ?? `/${l}/`,
    group: VOWELS.has(l) ? 'vowel' : 'consonant',
    pattern: VOWELS.has(l) ? `short ${l}` : l,
  }));
}
/** "word:pattern word:pattern" — the expected response is the word itself. */
function words(prefix: string, list: string, expected?: (w: string) => string): PhonicsItem[] {
  return list.split(' ').map((entry, i) => {
    const [w, pattern] = entry.split(':');
    return { id: `${prefix}-${i + 1}`, display: w, expected: expected ? expected(w) : w, pattern };
  });
}
const madeUp = (w: string) => `"${w}" (made-up word)`;

interface TaskSpec {
  set: number;
  label: string;
  title: string;
  directions: string;
  kind: ItemKind;
  error: ErrorCategory;
  view?: 'single' | 'list';
  scoring?: TaskScoring;
  items: PhonicsItem[];
}
function task(s: TaskSpec): PhonicsTask {
  return {
    id: `s${s.set}${s.label.toLowerCase()}`,
    skillSet: s.set,
    label: s.label,
    title: s.title,
    directions: s.directions,
    kind: s.kind,
    scoring: s.scoring ?? ONE,
    defaultError: s.error,
    view: s.view ?? 'list',
    items: s.items,
  };
}

const DIR = {
  names: 'Point to each letter in turn and ask the student to tell you its name. Mark the response, then move on.',
  sounds: 'Point to each letter and ask for the sound it makes. For vowels, listen for the short sound; if the student gives the long sound, ask "What other sound can it make?"',
  real: 'Ask the student to read each word aloud. Sounding out is fine; mark the final answer.',
  madeUp: 'Explain that these are made-up words that are not in the dictionary. Ask the student to read each one aloud the way it would sound.',
  madeUpCvc:
    'Explain that these are made-up words. Ask the student to read each one. Give 2 points for reading the whole word, 1 point when every sound is correct but not blended into a word, and 0 otherwise.',
  multi: 'Ask the student to read each word aloud. Note where they divide the word if they break it into parts.',
};

function buildForm(id: string, name: string, f: Record<string, string>): PhonicsForm {
  const p = (t: string) => `${id}-${t}`;
  const tasks: PhonicsTask[] = [
    task({ set: 1, label: 'A', title: 'Letter names (uppercase and lowercase)', directions: DIR.names, kind: 'letter', error: 'letter-confusion', items: letterNames(p('s1a'), f.names) }),
    task({ set: 2, label: 'A', title: 'Letter sounds', directions: DIR.sounds, kind: 'sound', error: 'letter-sound', items: letterSounds(p('s2a'), f.sounds) }),
    task({ set: 3, label: 'A', title: 'Real VC and CVC words', directions: DIR.real, kind: 'word', error: 'short-vowel', items: words(p('s3a'), f.s3a) }),
    task({ set: 3, label: 'B', title: 'Made-up VC and CVC words (2 points each)', directions: DIR.madeUpCvc, kind: 'made-up', error: 'short-vowel', scoring: BLEND_2, items: words(p('s3b'), f.s3b, madeUp) }),
    task({ set: 4, label: 'A', title: 'Real words with consonant digraphs', directions: DIR.real, kind: 'word', error: 'digraph', items: words(p('s4a'), f.s4a) }),
    task({ set: 4, label: 'B', title: 'Made-up words with consonant digraphs', directions: DIR.madeUp, kind: 'made-up', error: 'digraph', items: words(p('s4b'), f.s4b, madeUp) }),
    task({ set: 5, label: 'A', title: 'Real CVCC and CCVC words', directions: DIR.real, kind: 'word', error: 'blend', items: words(p('s5a'), f.s5a) }),
    task({ set: 5, label: 'B', title: 'Made-up CVCC and CCVC words', directions: DIR.madeUp, kind: 'made-up', error: 'blend', items: words(p('s5b'), f.s5b, madeUp) }),
    task({ set: 6, label: 'A', title: 'Real silent-e words', directions: DIR.real, kind: 'word', error: 'silent-e', items: words(p('s6a'), f.s6a) }),
    task({ set: 6, label: 'B', title: 'Made-up silent-e words', directions: DIR.madeUp, kind: 'made-up', error: 'silent-e', items: words(p('s6b'), f.s6b, madeUp) }),
    task({ set: 7, label: 'A', title: 'Real words with r-controlled vowels', directions: DIR.real, kind: 'word', error: 'r-controlled', items: words(p('s7a'), f.s7a) }),
    task({ set: 7, label: 'B', title: 'Made-up words with r-controlled vowels', directions: DIR.madeUp, kind: 'made-up', error: 'r-controlled', items: words(p('s7b'), f.s7b, madeUp) }),
    task({ set: 8, label: 'A', title: 'Real words with advanced or silent consonants', directions: DIR.real, kind: 'word', error: 'advanced-consonant', items: words(p('s8a'), f.s8a) }),
    task({ set: 8, label: 'B', title: 'Made-up words with advanced or silent consonants', directions: DIR.madeUp, kind: 'made-up', error: 'advanced-consonant', items: words(p('s8b'), f.s8b, madeUp) }),
    task({ set: 9, label: 'A', title: 'Real words with vowel teams and diphthongs', directions: DIR.real, kind: 'word', error: 'vowel-team', items: words(p('s9a'), f.s9a) }),
    task({ set: 9, label: 'B', title: 'Made-up words with vowel teams and diphthongs', directions: DIR.madeUp, kind: 'made-up', error: 'vowel-team', items: words(p('s9b'), f.s9b, madeUp) }),
    task({ set: 10, label: 'A', title: 'Words with common prefixes and suffixes', directions: DIR.real, kind: 'word', error: 'affix', items: words(p('s10a'), f.s10a) }),
    task({ set: 11, label: 'A', title: 'Two-syllable words', directions: DIR.multi, kind: 'word', error: 'syllable-division', items: words(p('s11a'), f.s11a) }),
    task({ set: 12, label: 'A', title: 'Three-syllable words', directions: DIR.multi, kind: 'word', error: 'syllable-division', items: words(p('s12a'), f.s12a) }),
    task({ set: 13, label: 'A', title: 'Four-syllable words', directions: DIR.multi, kind: 'word', error: 'syllable-division', items: words(p('s13a'), f.s13a) }),
  ];
  return { id, name, version: '1.3', builtIn: true, tasks };
}

export const FORM_A: PhonicsForm = {
  ...buildForm('qpa-a', 'Form A', {
    names: 'r m O y K q N C G a p L d Z B S w t e H u f X V J i',
    sounds: 'r z m n q d a s x w o v c f j e k t b g h l y i p u',
    s3a: 'at:short-a if:short-i up:short-u on:short-o lid:short-i bun:short-u peg:short-e rat:short-a hot:short-o fix:short-i',
    s3b: 'ib:short-i ep:short-e vop:short-o kig:short-i sut:short-u zat:short-a fep:short-e wib:short-i dov:short-o lun:short-u',
    s4a: 'ship:sh chin:ch that:th whip:wh sock:ck dash:sh rich:ch moth:th shut:sh check:ch/ck',
    s4b: 'shab:sh chev:ch thim:th whog:wh jeck:ck gesh:sh puth:th chom:ch shep:sh voth:th',
    s5a: 'stop:st flag:fl crab:cr swim:sw plum:pl hand:nd milk:lk lamp:mp best:st gift:ft',
    s5b: 'stib:st frop:fr clun:cl blet:bl smaf:sm trov:tr nisk:sk pilk:lk relp:lp danf:nf',
    s6a: 'cake:a_e bike:i_e rope:o_e cute:u_e these:e_e lane:a_e home:o_e tube:u_e pine:i_e gate:a_e',
    s6b: 'bape:a_e mide:i_e fote:o_e lume:u_e zake:a_e nibe:i_e vute:u_e gope:o_e pafe:a_e sime:i_e',
    s7a: 'car:ar fork:or her:er bird:ir burn:ur park:ar corn:or fern:er girl:ir hurt:ur',
    s7b: 'zar:ar lorp:or terb:er dirp:ir gurt:ur sarb:ar korm:or virt:ir nerl:er furb:ur',
    s8a: 'city:soft-c gem:soft-g bridge:dge catch:tch knee:kn write:wr lamb:mb phone:ph ghost:gh fence:soft-c',
    s8b: 'cim:soft-c gep:soft-g radge:dge plitch:tch knub:kn wrot:wr domb:mb phid:ph cep:soft-c ghin:gh',
    s9a: 'rain:ai play:ay feet:ee team:ea boat:oa light:igh coin:oi toy:oy cloud:ou book:oo',
    s9b: 'zain:ai glay:ay beem:ee feap:ea voat:oa smight:igh loit:oi moy:oy gouf:ou drawk:aw',
    s10a: 'unlock:un- redo:re- jumping:-ing helpful:-ful quickly:-ly sadness:-ness painted:-ed careless:-less preview:pre- dislike:dis-',
    s11a: 'napkin:closed rabbit:closed picnic:closed sunset:compound robot:open tiger:open basket:closed candle:-le insect:closed open:open',
    s12a: 'fantastic:closed banana:open computer:mixed umbrella:mixed hospital:closed volcano:mixed alphabet:mixed important:closed together:mixed animal:mixed',
    s13a: 'watermelon:mixed caterpillar:mixed information:-tion invitation:-tion celebration:-tion alligator:mixed macaroni:open television:-sion transportation:-tion kindergarten:mixed',
  }),
  description: 'Built-in form with original items for all 13 skill sets.',
};

export const FORM_B: PhonicsForm = {
  ...buildForm('qpa-b', 'Form B', {
    names: 'z p i g E V U S F D k h b O A n M X Q y j W T l c r',
    sounds: 'k z r a q x f u p l w j i v h g b t y d e m n o s c',
    s3a: 'am:short-a it:short-i us:short-u ox:short-o wet:short-e sip:short-i mop:short-o cab:short-a rug:short-u den:short-e',
    s3b: 'og:short-o ut:short-u mib:short-i tav:short-a fod:short-o pem:short-e rix:short-i bup:short-u jeg:short-e nid:short-i',
    s4a: 'shop:sh chat:ch thick:th/ck whiz:wh neck:ck mash:sh inch:ch bath:th shell:sh much:ch',
    s4b: 'shav:sh chib:ch thep:th whut:wh dack:ck lish:sh moch:ch rith:th shom:sh cheg:ch',
    s5a: 'spin:sp frog:fr clap:cl sled:sl drum:dr tent:nt belt:lt desk:sk pond:nd mask:sk',
    s5b: 'slom:sl brip:br flen:fl scav:sc dreb:dr prud:pr wust:st jemp:mp tolf:lf bilt:lt',
    s6a: 'made:a_e hide:i_e note:o_e mule:u_e theme:e_e wave:a_e kite:i_e bone:o_e flute:u_e shape:a_e',
    s6b: 'tade:a_e jine:i_e bose:o_e nupe:u_e wape:a_e rike:i_e lote:o_e gade:a_e vime:i_e mabe:a_e',
    s7a: 'star:ar horn:or term:er shirt:ir turn:ur yard:ar sport:or perch:er first:ir curl:ur',
    s7b: 'marb:ar gorf:or shern:er birp:ir lurd:ur darp:ar torb:or nirf:ir jerl:er purk:ur',
    s8a: 'cell:soft-c giant:soft-g edge:dge match:tch knife:kn wrong:wr thumb:mb graph:ph rice:soft-c page:soft-g',
    s8b: 'cyp:soft-c ged:soft-g modge:dge brotch:tch knid:kn wrab:wr gumb:mb phen:ph vace:soft-c gint:soft-g',
    s9a: 'train:ai green:ee beach:ea soap:oa night:igh soil:oi boy:oy shout:ou draw:aw moon:oo',
    s9b: 'frain:ai speet:ee neab:ea coam:oa dright:igh foid:oi noy:oy plout:ou lawm:aw voom:oo',
    s10a: 'unpack:un- rewrite:re- misspell:mis- playing:-ing thankful:-ful slowly:-ly kindness:-ness wanted:-ed hopeless:-less nonstop:non-',
    s11a: 'muffin:closed kitten:closed contest:closed pilot:open music:open magnet:closed puzzle:-le dentist:closed wagon:closed silent:open',
    s12a: 'elephant:mixed tomato:open wonderful:mixed holiday:mixed octopus:closed dinosaur:mixed remember:mixed potato:open understand:closed family:mixed',
    s13a: 'escalator:mixed calculator:mixed helicopter:mixed decoration:-tion dictionary:mixed independent:closed experiment:mixed conversation:-tion photographer:mixed understanding:mixed',
  }),
  description: 'Built-in alternate form with different original items, for reassessment.',
};

export const BUILT_IN_FORMS: PhonicsForm[] = [FORM_A, FORM_B];

/** The scoring structure every built-in form follows (max points per task). */
export const TASK_MAX: Record<string, number> = {
  s1a: 26,
  s2a: 26,
  s3a: 10,
  s3b: 20,
  s4a: 10,
  s4b: 10,
  s5a: 10,
  s5b: 10,
  s6a: 10,
  s6b: 10,
  s7a: 10,
  s7b: 10,
  s8a: 10,
  s8b: 10,
  s9a: 10,
  s9b: 10,
  s10a: 10,
  s11a: 10,
  s12a: 10,
  s13a: 10,
};

export const BUILT_IN_CONFIGS: PhonicsConfig[] = [
  { id: 'qpc-full', name: 'Full Phonics Assessment', description: 'All 13 skill sets.', skillSets: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], builtIn: true },
  { id: 'qpc-beginning', name: 'Beginning Phonics Assessment', description: 'Letter names, letter sounds and VC/CVC words.', skillSets: [1, 2, 3], builtIn: true },
  { id: 'qpc-short-vowel', name: 'Short Vowel Assessment', description: 'Short vowels in VC/CVC words, digraphs and blends.', skillSets: [3, 4, 5], builtIn: true },
  { id: 'qpc-advanced', name: 'Advanced Phonics Assessment', description: 'Silent e, r-controlled vowels, advanced consonants and vowel teams.', skillSets: [6, 7, 8, 9], builtIn: true },
  { id: 'qpc-multisyllabic', name: 'Multisyllabic Word Assessment', description: 'Prefixes and suffixes and two- to four-syllable words.', skillSets: [10, 11, 12, 13], builtIn: true },
];
