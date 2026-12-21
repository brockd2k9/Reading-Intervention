/**
 * Assessment structure recognition.
 *
 * Input: the page layouts of a blank (or completed) assessment. Output: a draft template that the
 * teacher reviews and corrects before saving. Every detected element carries a certainty and a
 * plain-language note. Nothing is invented: point values that are not printed are marked as
 * assumptions, and an answer key is only created from key text that is present in the document.
 */
import type { Blank, Line, PageLayout } from './layout';
import type {
  AnswerKey,
  Certainty,
  Detection,
  FormLabel,
  ImportAssessmentType,
  ImportTemplate,
  LayoutAnchor,
  NormBox,
  PageBox,
  QuestionKind,
  ScoringRules,
  TemplateQuestion,
  TemplateSection,
  TemplateTask,
} from './types';
import { matchSkillSet } from './skillSets';

export const DEFAULT_RULES: ScoringRules = {
  autoAcceptConfidence: 90,
  reviewAllOcr: false,
  allowPartialCredit: true,
  unanswered: 'zero',
  percentDecimals: 1,
};

export interface RecognitionResult {
  template: ImportTemplate;
  /** Where each detected element is on the page: keys "title", "form", section ids, question ids. */
  evidence: Record<string, PageBox>;
  title: Detection;
  type: Detection & { scores: Record<string, number> };
  form: Detection | null;
  /** Problems the teacher should look at before saving. */
  issues: string[];
  pages: { page: number; source: 'text' | 'ocr'; confidence: number | null; lines: number }[];
}

let idCounter = 0;
const uid = (p: string) => `${p}-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

// ---------------------------------------------------------------- patterns

const QUESTION_RE = /^\s*(?:(?:q(?:uestion)?|item|no\.?|#)\s*)?(\d{1,3})([a-z])?\s*[.):\]]\s*(.*)$/i;
const BARE_NUMBER_BLANK_RE = /^\s*(\d{1,3})\s+(_{3,}.*)$/;
const SUBPART_RE = /^\s*\(?([a-h])[.)]\s+(.*)$/;
const SECTION_RE = /^\s*(section|part|skill[- ]?set|subtest|unit|activity|task|test)\s*#?\s*([A-Z0-9]{1,3}|[IVX]{1,4})\b\s*[:.\-–—)]?\s*(.*)$/i;
const OPTION_LINE_RE = /^\s*\(?([A-Da-d])[.)]\s+(.+)$/;
const TF_RE = /\btrue\s*(or|\/)\s*false\b|\(\s*T\s*\/\s*F\s*\)|\bT\s+F\s*$|\bcircle\s+(T|true)\b/i;
const WRITTEN_RE = /\b(explain|describe|why\b|how do you know|in your own words|write (a|one|two|three|\d) (complete )?sentences?|summari[sz]e|compare|what do you think|use (details|evidence)|retell)\b/i;
const NUMERIC_RE = /\d\s*[+\-−×x*÷/]\s*\d|=\s*_*\s*$|\bhow many\b|\bhow much\b/i;
const KEY_HEADING_RE = /^\s*(answer\s*key|answers?|scoring\s*key|key|teacher('s)?\s*(key|copy))\s*:?\s*$/i;
const INLINE_ANSWER_RE = /^\s*(?:answer|ans\.?|correct answer)\s*[:=]\s*(.+)$/i;
const COMMENTS_RE = /^\s*(teacher('s)?\s+)?(comments?|notes?|observations?)\s*:?/i;
const SCORING_HINT_RE = /\b(score|scoring|points?|award|credit|correct|percent|mark (each|as)|count)\b/i;
const LABEL_RE = /\b(student'?s?\s+name|name|date|teacher|examiner|grade|class|form|version|total score|score)\s*:/gi;

const TYPE_WORDS: Record<ImportAssessmentType, [RegExp, number][]> = {
  spelling: [[/\bspell(ing|ed)?\b/gi, 3], [/\bdictation\b/gi, 2], [/\bspelling (words|test|list|inventory)\b/gi, 3]],
  phonics: [
    [/\bphonics?\b/gi, 3],
    [/\bdecod(e|ing)\b/gi, 2],
    [/\bletter (names?|sounds?)\b/gi, 2],
    [/\bc?cvc+\b/gi, 2],
    [/\b(digraphs?|blends?|diphthongs?|r-controlled|silent e|syllables?|prefix(es)?|suffix(es)?)\b/gi, 1],
    [/\bnonsense words?\b/gi, 2],
    [/\bskill set\b/gi, 2],
  ],
  comprehension: [[/\bcomprehension\b/gi, 3], [/\bread the (passage|story|text)\b/gi, 2], [/\b(main idea|inference|infer|details?|author|character|setting)\b/gi, 1]],
  fluency: [[/\bfluency\b/gi, 3], [/\bwords correct per minute\b|\bwcpm\b/gi, 3], [/\b(oral reading|timed reading|one minute|1-minute)\b/gi, 2]],
  vocabulary: [[/\bvocabulary\b/gi, 3], [/\b(synonyms?|antonyms?|definitions?|context clues?|meaning of)\b/gi, 1]],
  math: [[/\bmath(ematics)?\b/gi, 3], [/\b(addition|subtraction|multiplication|division|fractions?|equations?)\b/gi, 1], [/\d\s*[+\-−×÷]\s*\d/g, 1]],
  general: [],
  custom: [],
};

// ---------------------------------------------------------------- helpers

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
const stripBlanks = (s: string) => norm(s.replace(/_{2,}/g, ' ').replace(/\(\s*\)/g, ' '));
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
const det = (certainty: Certainty, ...notes: string[]): Detection => ({ certainty, notes: notes.filter(Boolean) });
const box = (l: NormBox & { page: number }): PageBox => ({ page: l.page, x: l.x, y: l.y, w: l.w, h: l.h });
const letterShare = (s: string) => (s.replace(/[^a-z]/gi, '').length || 0) / (s.replace(/\s/g, '').length || 1);

/** Maximum score stated in a piece of text, e.g. "Score: ___ / 10", "out of 26", "(20 points)". */
export function statedMax(text: string): { max?: number; percent: boolean } {
  const t = text.replace(/_+/g, ' ');
  const percent = /%|\bpercent(age)?\b/i.test(t);
  const pats = [/(?<![\d/])\/\s*(\d{1,3})\b(?!\s*\/)/, /\bout of\s+(\d{1,3})\b/i, /\b(\d{1,3})\s*(?:possible\s*)?(?:points?|pts?\.?|marks?)\b/i, /\b(\d{1,3})\s*possible\b/i];
  for (const p of pats) {
    const m = t.match(p);
    if (m) {
      const n = Number(m[1]);
      if (n > 0 && n <= 500) return { max: n, percent };
    }
  }
  return { percent };
}

/** Point value written next to a question, e.g. "(2 points)", "[3]". */
export function questionPoints(text: string): number | undefined {
  const m =
    text.match(/\(\s*(\d+(?:\.\d+)?)\s*(?:points?|pts?\.?|marks?)\s*\)/i) ??
    text.match(/\[\s*(\d+(?:\.\d+)?)\s*(?:points?|pts?\.?)?\s*\]/i) ??
    text.match(/[-–—]\s*(\d+(?:\.\d+)?)\s*(?:points?|pts?\.?|marks?)\s*$/i);
  if (!m) return undefined;
  const n = Number(m[1]);
  return n > 0 && n <= 100 ? n : undefined;
}

function removePoints(text: string) {
  return norm(
    text
      .replace(/\(\s*\d+(?:\.\d+)?\s*(?:points?|pts?\.?|marks?)\s*\)/gi, '')
      .replace(/\[\s*\d+(?:\.\d+)?\s*(?:points?|pts?\.?)?\s*\]/gi, '')
      .replace(/[-–—]\s*\d+(?:\.\d+)?\s*(?:points?|pts?\.?|marks?)\s*$/i, ''),
  );
}

/** Options written on one line: "A. cat  B. cot  C. cut". */
function inlineOptions(text: string): { letter: string; text: string }[] {
  const re = /(?:^|\s)\(?([A-Da-d])[.)]\s+/g;
  const hits: { letter: string; index: number; end: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) hits.push({ letter: m[1].toUpperCase(), index: m.index, end: re.lastIndex });
  if (hits.length < 2) return [];
  // Letters must run in order from A.
  if (hits.some((h, i) => h.letter !== String.fromCharCode(65 + i))) return [];
  return hits.map((h, i) => ({ letter: h.letter, text: norm(text.slice(h.end, hits[i + 1]?.index ?? text.length)) }));
}

/** Parses answer text into accepted alternatives ("cat / kat", "B or C"). */
export function parseAccepted(value: string): string[] {
  return norm(value)
    .split(/\s+\/\s+|\s+or\s+|\s*;\s*|\s*\|\s*/i)
    .map((s) => s.replace(/^["“']|["”']$/g, '').trim())
    .filter(Boolean);
}

// ---------------------------------------------------------------- main

interface QDraft {
  q: TemplateQuestion;
  line: Line;
  pointsStated: boolean;
  optionsFromLines: { letter: string; text: string; line: Line }[];
  extraLines: Line[];
}

export function recognizeStructure(input: { pages: PageLayout[]; fileName: string; now?: string }): RecognitionResult {
  const { pages, fileName } = input;
  const now = input.now ?? new Date().toISOString();
  const issues: string[] = [];
  const evidence: Record<string, PageBox> = {};
  const rawLines = pages.flatMap((p) => p.lines.flatMap(splitColumns));
  // OCR lines with very low confidence are usually smudges, stamps or merged rows, not text.
  // A lone question number next to an answer line is kept even when its confidence is low (flagged below).
  const garbage = rawLines.filter((l) => l.source === 'ocr' && (l.confidence ?? 100) < 30 && !/^\s*\d{1,3}\s*[.)]?\s*_*\s*$/.test(l.text));
  const all: Line[] = rawLines.filter((l) => !garbage.includes(l)).sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
  const blanks: Blank[] = pages.flatMap((p) => p.blanks);
  const aspectOf = (page: number) => pages.find((p) => p.page === page)?.aspect ?? 1.29;
  const bodySize = median(all.map((l) => l.size)) || 0.012;

  if (garbage.length) {
    const pg = [...new Set(garbage.map((l) => l.page + 1))].join(', ');
    issues.push(`Some areas could not be read (page ${pg}). Check those areas of the page for questions that are missing below.`);
  }
  for (const p of pages) {
    if (p.source === 'ocr' && p.ocrConfidence !== null && p.ocrConfidence < 60) {
      issues.push(`Page ${p.page + 1} is a scan and its text was hard to read (recognition confidence ${p.ocrConfidence}%). Check every detected item on this page.`);
    }
    if (p.lines.length === 0) issues.push(`No text was found on page ${p.page + 1}.`);
  }

  // ---- Form labels (Name, Date, Form...) and printed form/version
  const formLabels: FormLabel[] = [];
  const labelLines = new Set<Line>();
  let form = '';
  let formDet: Detection | null = null;
  for (const l of all) {
    LABEL_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    let found = false;
    while ((m = LABEL_RE.exec(l.text))) {
      const word = m[1].toLowerCase();
      const key: FormLabel['key'] = /name/.test(word)
        ? 'name'
        : word === 'date'
          ? 'date'
          : /teacher|examiner/.test(word)
            ? 'teacher'
            : /grade|class/.test(word)
              ? 'grade'
              : /form|version/.test(word)
                ? 'form'
                : 'score';
      const after = l.text.slice(m.index + m[0].length);
      const printedForm = key === 'form' ? after.match(/^\s*([A-Z0-9]{1,3})\b(?!\s*_)/) : null;
      if (printedForm) {
        form = `${word[0].toUpperCase()}${word.slice(1)} ${printedForm[1]}`;
        formDet = det('high', 'Form printed on the assessment.');
        evidence.form = box(l);
        found = true;
        continue;
      }
      // Only a label followed by a blank (or nothing) is a field to fill in.
      if (!/^\s*(_{2,}|$)/.test(after) && key !== 'score') continue;
      // A score blank inside a section heading belongs to that section, not to the whole assessment.
      if (key === 'score' && (SECTION_RE.test(l.text) || !/^\s*(total\s+)?score\s*:/i.test(l.text))) continue;
      found = true;
      const labelFrac = (m.index + m[0].length) / Math.max(1, l.text.length);
      const startX = l.x + l.w * labelFrac;
      const dy = (b: Blank) => Math.abs(b.y + b.h / 2 - (l.y + l.h));
      const near = blanks.filter((b) => b.page === l.page && dy(b) < l.h * 1.2 && b.x >= startX - 0.01);
      // Prefer blanks on this very line over one on the next line that happens to start further left.
      const closest = Math.min(...near.map(dy));
      const sameLine = near.filter((b) => dy(b) <= closest + l.h * 0.35).sort((a, b) => a.x - b.x);
      const lh = Math.max(l.h, 0.012);
      const region: PageBox = sameLine[0]
        ? { page: l.page, x: sameLine[0].x, y: sameLine[0].y - lh * 1.4, w: sameLine[0].w, h: lh * 1.4 + sameLine[0].h + 0.003 }
        : { page: l.page, x: startX, y: l.y - lh * 0.3, w: Math.min(0.35, 0.97 - startX), h: lh * 1.6 };
      if (!formLabels.some((f) => f.key === key)) formLabels.push({ key, label: m[1].replace(/\s+/g, ' '), region });
    }
    if (found && !QUESTION_RE.test(l.text)) labelLines.add(l);
  }
  if (!form) {
    const fm = all.slice(0, 40).find((l) => /\b(form|version)\s+([A-Z0-9]{1,2})\b/i.test(l.text));
    if (fm) {
      const mm = fm.text.match(/\b(form|version)\s+([A-Z0-9]{1,2})\b/i)!;
      form = `${mm[1][0].toUpperCase()}${mm[1].slice(1).toLowerCase()} ${mm[2].toUpperCase()}`;
      formDet = det('medium', `Found "${norm(mm[0])}" in the text.`);
      evidence.form = box(fm);
    }
  }

  // The overall maximum is often printed on the score line ("Score: ____ out of 40").
  let totalStated: number | undefined;
  for (const l of labelLines) {
    if (/^\s*(total\s+)?score\s*:/i.test(l.text)) totalStated = statedMax(l.text).max ?? totalStated;
  }

  // ---- Title
  const firstPage = all.filter((l) => l.page === (pages[0]?.page ?? 0));
  const candidates = firstPage.filter(
    (l) =>
      l.y < 0.4 &&
      !labelLines.has(l) &&
      !QUESTION_RE.test(l.text) &&
      stripBlanks(l.text).length >= 3 &&
      letterShare(l.text) > 0.6 &&
      !KEY_HEADING_RE.test(l.text) &&
      !/^\s*page\s+\d/i.test(l.text) &&
      (l.source === 'text' || ((l.confidence ?? 0) >= 50 && l.h < bodySize * 3)),
  );
  let titleLine: Line | null = null;
  let titleDet = det('low', 'No clear title was found; the file name is used. Enter the assessment name.');
  if (candidates.length) {
    const scored = candidates.map((l) => ({ l, s: (l.size / bodySize) * 3 + (l.bold ? 1 : 0) + (1 - l.y) * 1.5 + (Math.abs(l.x + l.w / 2 - 0.5) < 0.08 ? 0.7 : 0) - (stripBlanks(l.text).length > 80 ? 3 : 0) }));
    scored.sort((a, b) => b.s - a.s);
    titleLine = scored[0].l;
    const ratio = titleLine.size / bodySize;
    titleDet =
      ratio >= 1.3
        ? det('high', 'Largest text at the top of the first page.')
        : titleLine.bold || titleLine.source === 'ocr'
          ? det('medium', 'Taken from the top of the first page; check it.')
          : det('low', 'The title is not visually distinct; check it.');
    evidence.title = box(titleLine);
  }
  const name = titleLine ? stripBlanks(titleLine.text).replace(/[:\-–—]\s*$/, '') : fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ');

  // ---- Assessment type
  const typeScores: Record<string, number> = {};
  const fullText = all.map((l) => l.text).join('\n');
  for (const [t, words] of Object.entries(TYPE_WORDS)) {
    let s = 0;
    for (const [re, w] of words) {
      s += (fullText.match(re)?.length ?? 0) * w;
      s += (name.match(re)?.length ?? 0) * w * 3;
    }
    typeScores[t] = s;
  }
  const ranked = Object.entries(typeScores).sort((a, b) => b[1] - a[1]);
  let type: ImportAssessmentType = 'general';
  let typeDet: Detection;
  if (ranked[0][1] === 0) typeDet = det('low', 'No subject keywords were found; set to General assessment.');
  else {
    type = ranked[0][0] as ImportAssessmentType;
    const margin = ranked[0][1] - ranked[1][1];
    typeDet = margin >= 4 ? det('high', 'Based on keywords in the title and text.') : det('medium', `Close call with ${ranked[1][0]}; check the type.`);
  }

  // ---- Answer key (printed) - separate it from the questions
  const keyStart = all.findIndex((l) => KEY_HEADING_RE.test(l.text) || /^\s*answer\s*key\b/i.test(l.text));
  const keyLines = keyStart >= 0 ? all.slice(keyStart + 1) : [];
  const bodyLines = keyStart >= 0 ? all.slice(0, keyStart) : all;
  const keyEntries: { label: string; value: string; line: Line; group: string }[] = [];
  let keyGroup = '';
  for (const l of keyLines) {
    const sec = l.text.match(SECTION_RE);
    if (sec) {
      keyGroup = norm(`${sec[1]} ${sec[2]}`).toLowerCase();
      continue;
    }
    const multi = [...l.text.matchAll(/(?:^|\s)(\d{1,3}[a-z]?)\s*[.):\-]\s*([^\s].*?)(?=\s+\d{1,3}[a-z]?\s*[.):\-]\s|$)/g)];
    for (const mm of multi) keyEntries.push({ label: mm[1].toLowerCase(), value: norm(mm[2]), line: l, group: keyGroup });
  }

  // ---- Walk the body: sections, tasks, questions
  const headingKeywords = new Set<string>();
  for (const l of bodyLines) {
    const m = l.text.match(SECTION_RE);
    if (m) headingKeywords.add(m[1].toLowerCase().replace(/[- ]/g, ''));
  }
  const rank = (k: string) => (['section', 'skillset', 'subtest', 'unit', 'test'].includes(k) ? 0 : k === 'part' ? 1 : 2);
  const sectionRank = Math.min(...[...headingKeywords].map(rank), 9);

  const sections: TemplateSection[] = [];
  const drafts: QDraft[] = [];
  let current: TemplateSection | null = null;
  let currentTask: TemplateTask | null = null;
  let lastQ: QDraft | null = null;
  let hasComments = false;
  const scoringNotes: string[] = [];
  const sectionLines = new Map<string, Line[]>();

  const newSection = (nameText: string, l: Line | null, detection: Detection): TemplateSection => {
    const sec: TemplateSection = { id: uid('sec'), name: nameText, tasks: [], detection };
    const ss = matchSkillSet(nameText);
    if (ss) {
      sec.skillSet = ss.id;
      if (ss.certainty === 'medium') sec.detection = det(detection.certainty, ...detection.notes, 'Skill set suggested from the heading; confirm it.');
    }
    if (l) {
      const sm = statedMax(l.text);
      if (sm.max) sec.statedMax = sm.max;
      evidence[sec.id] = box(l);
    }
    sections.push(sec);
    sectionLines.set(sec.id, []);
    currentTask = null;
    lastQ = null;
    return sec;
  };
  const ensureSection = () => current ?? (current = newSection(type === 'spelling' ? 'Spelling words' : 'Questions', null, det('low', 'No section headings were found; all questions were placed in one section.')));

  const isStyleHeading = (l: Line, i: number) => {
    const t = stripBlanks(l.text);
    if (!t || t.length > 70 || QUESTION_RE.test(l.text) || labelLines.has(l) || l === titleLine) return false;
    if (/[.?]$/.test(t) && t.split(' ').length > 6) return false;
    const big = l.size >= bodySize * 1.18;
    const caps = t.length >= 4 && t === t.toUpperCase() && /[A-Z]{3}/.test(t);
    if (!(big || l.bold || caps)) return false;
    // A heading is followed by questions or items soon after.
    return bodyLines.slice(i + 1, i + 6).some((n) => QUESTION_RE.test(n.text) || BARE_NUMBER_BLANK_RE.test(n.text));
  };

  for (let i = 0; i < bodyLines.length; i++) {
    const l = bodyLines[i];
    const text = l.text;
    if (l === titleLine || labelLines.has(l)) continue;
    if (/^\s*total\b/i.test(text)) {
      const sm = statedMax(text);
      if (sm.max) totalStated = sm.max;
      continue;
    }
    if (COMMENTS_RE.test(text) && stripBlanks(text).length < 40) {
      hasComments = true;
      continue;
    }
    const sec = text.match(SECTION_RE);
    if (sec) {
      const kw = sec[1].toLowerCase().replace(/[- ]/g, '');
      const label = norm(`${sec[1][0].toUpperCase()}${sec[1].slice(1)} ${sec[2]}`);
      const rest = removePoints(stripBlanks(sec[3]).replace(/\(?\s*(score|out of|\/)\s*.*$/i, '')).replace(/[:\-–—]\s*$/, '');
      const full = rest ? `${label}: ${rest}` : label;
      if (rank(kw) > sectionRank && current) {
        const task: TemplateTask = { id: uid('task'), name: full };
        current.tasks.push(task);
        currentTask = task;
        evidence[task.id] = box(l);
        lastQ = null;
      } else {
        current = newSection(full, l, det('high', `Heading "${label}" found.`));
      }
      continue;
    }
    if (isStyleHeading(l, i)) {
      const nm = removePoints(stripBlanks(text)).replace(/\(?\s*(score|out of)\b.*$/i, '').replace(/[:\-–—]\s*$/, '');
      current = newSection(nm || 'Section', l, det('medium', 'Detected from the heading style (size or bold); check the section.'));
      continue;
    }

    const bare = text.match(/^\s*(\d{1,3})\s*$/);
    const bareWithLine = bare && blanks.some((b) => b.page === l.page && b.x > l.x + l.w - 0.005 && b.x < l.x + l.w + 0.12 && Math.abs(b.y - (l.y + l.h)) < Math.max(l.h, 0.012) * 1.2);
    const qm = text.match(QUESTION_RE) ?? text.match(BARE_NUMBER_BLANK_RE) ?? (bareWithLine ? [text, bare![1], '', ''] : null);
    if (qm) {
      // Avoid treating dates ("12. 2026") or scores as questions: the number should be small and in order.
      const num = Number(qm[1]);
      const part = qm.length > 3 ? (qm[2] ?? '') : '';
      const restRaw = qm.length > 3 ? (qm[3] ?? '') : (qm[2] ?? '');
      const section = ensureSection();
      const points = questionPoints(restRaw);
      const prompt = removePoints(stripBlanks(restRaw));
      const q: TemplateQuestion = {
        id: uid('q'),
        sectionId: section.id,
        taskId: (currentTask as TemplateTask | null)?.id,
        label: `${num}${part.toLowerCase()}`,
        prompt,
        kind: 'short-text',
        points: points ?? 1,
      };
      const draft: QDraft = { q, line: l, pointsStated: points !== undefined, optionsFromLines: [], extraLines: [] };
      const inline = inlineOptions(restRaw);
      if (inline.length) {
        q.options = inline.map((o) => o.letter);
        q.optionText = Object.fromEntries(inline.map((o) => [o.letter, o.text]));
        q.prompt = norm(prompt.slice(0, prompt.search(/(?:^|\s)\(?[Aa][.)]\s/)) || prompt);
      }
      drafts.push(draft);
      sectionLines.get(section.id)?.push(l);
      lastQ = draft;
      evidence[q.id] = box(l);
      continue;
    }
    const last = lastQ as QDraft | null;
    if (last) {
      const opt = text.match(OPTION_LINE_RE);
      const sub = text.match(SUBPART_RE);
      const inline = inlineOptions(text);
      const ans = text.match(INLINE_ANSWER_RE);
      if (ans) {
        last.q.answerKey = { accepted: parseAccepted(ans[1]) };
        last.q.detection = det('high', 'Answer printed below the question.');
        continue;
      }
      if (inline.length >= 2 && !last.q.options) {
        last.q.options = inline.map((o) => o.letter);
        last.q.optionText = Object.fromEntries(inline.map((o) => [o.letter, o.text]));
        last.optionsFromLines.push(...inline.map((o) => ({ ...o, line: l })));
        continue;
      }
      if (opt && (/[A-D]/.test(opt[1]) || /[?]$|\b(choose|circle|select|which|mark)\b/i.test(last.q.prompt) || last.optionsFromLines.length)) {
        const letter = opt[1].toUpperCase();
        if (letter === String.fromCharCode(65 + last.optionsFromLines.length)) {
          last.optionsFromLines.push({ letter, text: norm(opt[2]), line: l });
          last.q.options = last.optionsFromLines.map((o) => o.letter);
          last.q.optionText = Object.fromEntries(last.optionsFromLines.map((o) => [o.letter, o.text]));
          continue;
        }
      }
      if (sub && /_{3,}|\?/.test(text)) {
        // Multi-part question: 3a, 3b... grouped as a task.
        const section = ensureSection();
        const parent = last.q.label.replace(/[a-z]$/, '');
        let task = section.tasks.find((t) => t.name.startsWith(`Question ${parent}`) && t.id === last.q.taskId);
        if (!task) {
          const parentHasBlank = /_{3,}/.test(last.line.text);
          task = { id: uid('task'), name: `Question ${parent}${!parentHasBlank && last.q.prompt ? `: ${last.q.prompt}` : ''}` };
          section.tasks.push(task);
          last.q.taskId = task.id;
          if (!parentHasBlank && !/[a-z]$/.test(last.q.label)) {
            // The numbered line only introduces its parts: it is a heading, not a scored question.
            drafts.splice(drafts.indexOf(last), 1);
            delete evidence[last.q.id];
            evidence[task.id] = box(last.line);
          }
        }
        const pts = questionPoints(sub[2]);
        const q: TemplateQuestion = { id: uid('q'), sectionId: section.id, taskId: task.id, label: `${parent}${sub[1]}`, prompt: removePoints(stripBlanks(sub[2])), kind: 'short-text', points: pts ?? 1 };
        const d: QDraft = { q, line: l, pointsStated: pts !== undefined, optionsFromLines: [], extraLines: [] };
        drafts.push(d);
        evidence[q.id] = box(l);
        lastQ = d;
        continue;
      }
      // Continuation of the prompt (same page, close below, indented or plain text).
      if (l.page === last.line.page && l.y - (last.line.y + last.line.h) < last.line.h * 2.5 && !/^_+$/.test(stripBlanks(text) || '_')) {
        const t = stripBlanks(text);
        if (t && last.q.prompt.length < 300 && !last.q.options) last.q.prompt = norm(`${last.q.prompt} ${t}`);
        last.extraLines.push(l);
        continue;
      }
      last.extraLines.push(l);
    }
    // Instructions and scoring notes
    const t = stripBlanks(text);
    if (t && current) {
      const sm = statedMax(text);
      if (sm.max && current.statedMax === undefined) current.statedMax = sm.max;
      if (!current.instructions) current.instructions = t;
      else if (current.instructions.length < 400) current.instructions = norm(`${current.instructions} ${t}`);
    }
    if (t && SCORING_HINT_RE.test(t) && t.length > 12) scoringNotes.push(t);
  }

  // ---- Item grids without numbers (e.g. a letter-name grid "m s t a p ...") in phonics sections
  for (const sec of sections) {
    if (drafts.some((d) => d.q.sectionId === sec.id)) continue;
    const ev = evidence[sec.id];
    if (!ev) continue;
    const nextSec = sections[sections.indexOf(sec) + 1];
    const nextEv = nextSec ? evidence[nextSec.id] : null;
    const gridLines = bodyLines.filter(
      (l) =>
        (l.page > ev.page || (l.page === ev.page && l.y > ev.y + ev.h * 0.5)) &&
        (!nextEv || l.page < nextEv.page || (l.page === nextEv.page && l.y < nextEv.y - 0.002)) &&
        l.words.length >= 3 &&
        l.words.every((w) => /^[A-Za-z]{1,8}[.,]?$/.test(w.text)) &&
        !SECTION_RE.test(l.text),
    );
    if (!gridLines.length || (type !== 'phonics' && type !== 'spelling' && !sec.skillSet)) continue;
    let n = 0;
    for (const gl of gridLines) {
      for (const w of gl.words) {
        n++;
        const q: TemplateQuestion = { id: uid('q'), sectionId: sec.id, label: String(n), prompt: w.text.replace(/[.,]$/, ''), kind: 'item', points: 1 };
        q.answerRegion = { page: gl.page, x: Math.max(0, w.x - 0.01), y: Math.max(0, w.y - w.h * 0.4), w: w.w + 0.02, h: w.h * 1.8 };
        q.detection = det('medium', 'Item read from a grid of letters or words; each item is scored correct or incorrect by the teacher.');
        drafts.push({ q, line: gl, pointsStated: false, optionsFromLines: [], extraLines: [] });
        evidence[q.id] = box({ ...w, page: gl.page });
      }
    }
  }

  // ---- Per-question kind, answer area and notes
  const sectionById = new Map(sections.map((s) => [s.id, s]));
  for (const [idx, d] of drafts.entries()) {
    const q = d.q;
    const sec = sectionById.get(q.sectionId)!;
    const notes: string[] = [...(q.detection?.notes ?? [])];
    let certainty: Certainty = q.detection?.certainty ?? 'high';
    const context = `${sec.name} ${sec.instructions ?? ''}`;
    if (q.kind !== 'item') {
      let kind: QuestionKind = 'short-text';
      if (q.options && q.options.length >= 2) kind = 'multiple-choice';
      else if (TF_RE.test(q.prompt) || TF_RE.test(context)) kind = 'true-false';
      else if (type === 'spelling' || /\bspell/i.test(context)) kind = 'spelling';
      else if (WRITTEN_RE.test(q.prompt) || d.extraLines.filter((l) => /^_+$/.test(l.text.replace(/\s/g, ''))).length >= 2) kind = 'written';
      else if (type === 'math' || NUMERIC_RE.test(q.prompt)) kind = 'numeric';
      q.kind = kind;
      if (kind === 'multiple-choice' && (q.options?.length ?? 0) < 3) {
        certainty = 'medium';
        notes.push('Only two options were found; check the choices.');
      }
      if (kind === 'true-false') q.options = ['T', 'F'];
    }
    if (!d.pointsStated && q.kind !== 'item') {
      notes.push('Point value not printed; 1 point assumed.');
      if (certainty === 'high') certainty = 'medium';
    }
    // Answer region
    if (!q.answerRegion) {
      const l = d.line;
      const lh = Math.max(l.h, 0.012);
      // The answer area may reach up toward the line above, but not into it.
      const above = all.filter((x) => x.page === l.page && x !== l && x.y + x.h <= l.y + l.h * 0.3 && x.x < l.x + 0.4);
      const ceiling = above.length ? Math.max(...above.map((x) => x.y + x.h)) + 0.004 : 0;
      const nextLine = drafts[idx + 1]?.line;
      const bottom = nextLine && nextLine.page === l.page ? nextLine.y - 0.002 : Math.min(0.97, l.y + lh * 6);
      const sameLine = blanks.filter((b) => b.page === l.page && b.y + b.h > l.y - lh * 0.2 && b.y < l.y + l.h + lh * 0.6 && b.x > l.x + 0.01).sort((a, b) => a.x - b.x);
      const below = blanks.filter((b) => b.page === l.page && b.y > l.y + l.h + lh * 0.3 && b.y < bottom && b.x < l.x + 0.3);
      if (q.kind === 'written' && below.length) {
        const u = [...sameLine, ...below];
        const x = Math.min(...u.map((b) => b.x));
        const y = Math.min(l.y + l.h, ...u.map((b) => b.y - lh * 1.3));
        const x2 = Math.max(...u.map((b) => b.x + b.w));
        const y2 = Math.max(...u.map((b) => b.y + b.h));
        q.answerRegion = { page: l.page, x, y, w: x2 - x, h: y2 - y + 0.003 };
      } else if (sameLine.length) {
        const b = sameLine[0];
        const top = Math.max(ceiling, b.y - lh * 1.5);
        q.answerRegion = { page: l.page, x: Math.max(0, b.x - 0.005), y: top, w: b.w + 0.01, h: b.y + b.h + 0.004 - top };
      } else if (below.length && q.kind !== 'multiple-choice') {
        const b = below[0];
        q.answerRegion = { page: l.page, x: Math.max(0, b.x - 0.005), y: Math.max(0, b.y - lh * 1.5), w: b.w + 0.01, h: lh * 1.5 + b.h + 0.004 };
      } else if (q.kind !== 'multiple-choice') {
        const x = Math.min(0.9, l.x + l.w + 0.01);
        q.answerRegion = { page: l.page, x, y: Math.max(0, l.y - lh * 0.4), w: Math.max(0.05, Math.min(0.35, 0.97 - x)), h: lh * 1.9 };
        notes.push('No answer line was found; the answer area is estimated.');
        if (certainty === 'high') certainty = 'medium';
      }
    }
    // Option mark areas (letters, bubbles or boxes next to each choice).
    if (q.kind === 'multiple-choice' || q.kind === 'true-false') {
      const regions: Record<string, PageBox> = {};
      const src = d.optionsFromLines.length ? d.optionsFromLines : [];
      const lineWords = [d.line, ...src.map((o) => o.line)];
      for (const letter of q.options ?? []) {
        const tokenRe = q.kind === 'true-false' ? new RegExp(`^\\(?(${letter}|${letter === 'T' ? 'true' : 'false'})\\)?[.)]?$`, 'i') : new RegExp(`^\\(?${letter}[.)]$`, 'i');
        let w: (NormBox & { page: number }) | null = null;
        for (const ln of lineWords) {
          const hit = ln.words.find((x) => tokenRe.test(x.text));
          if (hit) {
            w = { ...hit, page: ln.page };
            break;
          }
        }
        if (w) {
          const hx = w.h / aspectOf(w.page);
          regions[letter] = { page: w.page, x: Math.max(0, w.x - hx * 0.7), y: Math.max(0, w.y - w.h * 0.45), w: w.w + hx * 1.4, h: w.h * 1.9 };
        }
      }
      if (Object.keys(regions).length === (q.options ?? []).length) q.optionRegions = regions;
      else if (q.kind === 'multiple-choice') {
        notes.push('Choice positions were not all found; marked answers on scans may need to be entered by hand.');
        if (certainty === 'high') certainty = 'medium';
      }
      if (!q.answerRegion && q.kind === 'multiple-choice') {
        const l = d.line;
        const x = Math.min(0.9, l.x + l.w + 0.01);
        q.answerRegion = { page: l.page, x, y: Math.max(0, l.y - l.h * 0.4), w: Math.max(0.05, Math.min(0.3, 0.97 - x)), h: l.h * 1.9 };
      }
    }
    if (d.line.source === 'ocr' && (d.line.confidence ?? 100) < 70) {
      certainty = 'low';
      notes.push(`This question was read from a scan with low confidence (${d.line.confidence}%). Check the wording.`);
    }
    q.detection = det(certainty, ...notes);
  }

  // ---- Answer key mapping
  const questions = drafts.map((d) => d.q);
  if (keyEntries.length) {
    const labelsRepeat = new Set(questions.map((q) => q.label)).size < questions.length;
    let mapped = 0;
    if (!labelsRepeat) {
      for (const e of keyEntries) {
        const q = questions.find((x) => x.label === e.label);
        if (!q) continue;
        q.answerKey = keyFor(q, e.value);
        q.detection = det(q.detection?.certainty === 'low' ? 'low' : q.detection?.certainty ?? 'high', ...(q.detection?.notes ?? []), 'Answer taken from the answer key in the document.');
        mapped++;
      }
    } else {
      // Numbering restarts in each section: match key groups to sections in order.
      const groups = [...new Set(keyEntries.map((e) => e.group))];
      sections.forEach((s, si) => {
        const g = groups[si];
        if (g === undefined) return;
        for (const e of keyEntries.filter((x) => x.group === g)) {
          const q = questions.find((x) => x.sectionId === s.id && x.label === e.label);
          if (!q) continue;
          q.answerKey = keyFor(q, e.value);
          q.detection = det('medium', ...(q.detection?.notes ?? []), `Answer key entry matched to ${s.name} by order; check it.`);
          mapped++;
        }
      });
    }
    if (mapped < keyEntries.length) issues.push(`${keyEntries.length - mapped} answer key entr${keyEntries.length - mapped === 1 ? 'y' : 'ies'} could not be matched to a question.`);
  }
  for (const q of questions) {
    if (q.answerKey && q.kind === 'multiple-choice' && q.options && q.answerKey.accepted.some((a) => !q.options!.includes(a.toUpperCase()))) {
      q.detection = det('low', ...(q.detection?.notes ?? []), 'The answer key does not match the listed choices; check it.');
    }
  }

  // ---- Points: use section totals where question values are not printed
  for (const sec of sections) {
    const qs = drafts.filter((d) => d.q.sectionId === sec.id);
    if (!qs.length) continue;
    const anyStated = qs.some((d) => d.pointsStated);
    if (sec.statedMax !== undefined && !anyStated && qs.length && sec.statedMax % qs.length === 0 && sec.statedMax / qs.length > 1) {
      const each = sec.statedMax / qs.length;
      for (const d of qs) {
        d.q.points = each;
        d.q.detection = det('medium', ...(d.q.detection?.notes ?? []).filter((n) => !n.startsWith('Point value not printed')), `${each} points each, from the section total of ${sec.statedMax}.`);
      }
    }
    const sum = qs.reduce((a, d) => a + d.q.points, 0);
    if (sec.statedMax !== undefined && Math.abs(sum - sec.statedMax) > 1e-9) {
      issues.push(`${sec.name}: the document says ${sec.statedMax} points, but the detected questions add up to ${sum}. Check for missing or extra questions.`);
      sec.detection = det('low', ...(sec.detection?.notes ?? []), `Stated total ${sec.statedMax} does not match ${sum} detected points.`);
    }
    // Gaps in numbering
    const nums = qs.map((d) => Number(d.q.label.replace(/[a-z]$/, ''))).filter((n) => Number.isFinite(n));
    const uniq = [...new Set(nums)].sort((a, b) => a - b);
    for (let i = 1; i < uniq.length; i++) {
      if (uniq[i] - uniq[i - 1] > 1) {
        issues.push(`${sec.name}: question ${uniq[i - 1] + 1}${uniq[i] - uniq[i - 1] > 2 ? `–${uniq[i] - 1}` : ''} was not found.`);
      }
    }
  }
  const empty = sections.filter((s) => !questions.some((q) => q.sectionId === s.id));
  for (const s of empty) {
    issues.push(`${s.name}: no questions were detected. Add them by hand or remove the section.`);
    s.detection = det('low', ...(s.detection?.notes ?? []), 'No questions detected.');
  }
  if (!questions.length) issues.push('No questions were detected. The document structure is unclear: add sections and questions by hand.');
  const totalPoints = questions.reduce((a, q) => a + q.points, 0);
  if (totalStated !== undefined && Math.abs(totalStated - totalPoints) > 1e-9) {
    issues.push(`The document gives a total of ${totalStated} points, but the detected questions add up to ${totalPoints}.`);
  }
  if (keyEntries.length === 0 && !questions.some((q) => q.answerKey) && questions.some((q) => q.kind !== 'written' && q.kind !== 'item')) {
    issues.push('No answer key was found in the document. Add correct answers to grade automatically; without them, answers are scored by you.');
  }

  // ---- Layout anchors and fingerprint (to recognize and line up completed copies)
  const anchors: LayoutAnchor[] = [];
  const seenAnchor = new Map<string, number>();
  for (const l of all) {
    const t = stripBlanks(l.text).toLowerCase();
    if (t.length >= 4 && letterShare(t) > 0.5) seenAnchor.set(`${l.page}|${t}`, (seenAnchor.get(`${l.page}|${t}`) ?? 0) + 1);
  }
  for (const l of all) {
    const t = stripBlanks(l.text).toLowerCase();
    if (seenAnchor.get(`${l.page}|${t}`) === 1 && anchors.filter((a) => a.page === l.page).length < 60) anchors.push({ page: l.page, text: t, x: l.x, y: l.y });
  }
  const fingerprint = all
    .filter((l) => l.page === (pages[0]?.page ?? 0))
    .map((l) => stripBlanks(l.text).toLowerCase())
    .join(' ')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2)
    .slice(0, 120)
    .join(' ');

  const id = uid('tpl');
  const sources = new Set(pages.map((p) => p.source));
  const template: ImportTemplate = {
    id,
    name: name || 'Imported assessment',
    type,
    form,
    scoringInstructions: scoringNotes.slice(0, 6).join('\n') || undefined,
    sections,
    questions,
    rules: { ...DEFAULT_RULES },
    hasComments,
    formLabels,
    layout: {
      pageCount: pages.length,
      aspects: pages.map((p) => p.aspect),
      anchors,
      fingerprint,
      sourceKind: sources.size > 1 ? 'mixed' : sources.has('ocr') ? 'scan' : 'text',
    },
    sourceFileName: fileName,
    linkedTemplateId: `imp-${id}`,
    archived: false,
    createdAt: now,
    updatedAt: now,
  };
  return {
    template,
    evidence,
    title: titleDet,
    type: { ...typeDet, scores: typeScores },
    form: formDet,
    issues,
    pages: pages.map((p) => ({ page: p.page, source: p.source, confidence: p.ocrConfidence, lines: p.lines.length })),
  };
}

/**
 * Splits a line that holds several numbered items side by side ("1. ____   11. ____"), which
 * happens when a typed document uses spaces instead of separate text boxes for columns.
 */
export function splitColumns(l: Line): Line[] {
  const cuts: number[] = [];
  for (let i = 1; i < l.words.length; i++) {
    if (/^\d{1,3}[.)]$/.test(l.words[i].text) && /_{3,}$/.test(l.words[i - 1].text)) cuts.push(i);
  }
  if (!cuts.length) return [l];
  const parts: Line[] = [];
  let start = 0;
  for (const c of [...cuts, l.words.length]) {
    const ws = l.words.slice(start, c);
    start = c;
    const x = Math.min(...ws.map((w) => w.x));
    const y = Math.min(...ws.map((w) => w.y));
    const x2 = Math.max(...ws.map((w) => w.x + w.w));
    const y2 = Math.max(...ws.map((w) => w.y + w.h));
    parts.push({ ...l, words: ws, text: ws.map((w) => w.text).join(' '), x, y, w: x2 - x, h: y2 - y });
  }
  return parts;
}

function keyFor(q: TemplateQuestion, value: string): AnswerKey {
  const accepted = parseAccepted(value);
  if (q.kind === 'multiple-choice' || q.kind === 'true-false') {
    const letters = accepted.map((a) => {
      const m = a.match(/^\(?([A-Da-d]|T|F|true|false)\)?[.)]?$/i);
      if (!m) return a;
      const v = m[1].toUpperCase();
      return v === 'TRUE' ? 'T' : v === 'FALSE' ? 'F' : v;
    });
    return { accepted: letters };
  }
  if (q.kind === 'numeric') return { accepted, tolerance: 0, toleranceType: 'absolute' };
  if (q.kind === 'spelling') return { accepted, caseSensitive: false, punctuation: 'ignore-trailing' };
  return { accepted, caseSensitive: false, punctuation: 'ignore-trailing' };
}
