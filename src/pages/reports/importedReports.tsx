// Printable reports for results saved through the Assessment Importer.
// Every number is taken from the teacher-reviewed records; nothing is estimated.

import type { ReactNode } from 'react';
import { formLabel } from '../../lib/importer/store';
import type { AppSettings, Assessment } from '../../lib/types';
import type { GradedItem, ImportedDetails } from '../../lib/importer/types';
import { useSettings } from '../../app/context';
import { fullName } from '../../lib/insights';
import { PHONICS_SKILL_SETS, skillSetName } from '../../lib/importer/skillSets';
import { TrendChart, CHART_COLORS } from '../../components/charts';
import { filterRange, type StudentData } from '../progress/sections';
import { Empty, RSection, ReportFooter, ReportHeader, SmallTable, studentMeta, type ReportOptions } from './reportDocs';

type Imported = Assessment & { imported: ImportedDetails };

const pct = (p: number | null) => (p === null ? '—' : `${p}%`);
const sc = (s: number, m: number) => `${s} / ${m}`;
const STATUS: Record<GradedItem['status'], string> = { auto: 'Automatic', confirmed: 'Confirmed', manual: 'Manual', uncertain: 'Needs review', excluded: 'Skipped' };
const OUTCOME: Record<GradedItem['outcome'], string> = { correct: 'Correct', incorrect: 'Incorrect', partial: 'Partly correct', unanswered: 'Unanswered', ungraded: 'Not scored' };

export function importedOf(data: StudentData, opts?: Pick<ReportOptions, 'from' | 'to'>): Imported[] {
  return filterRange(data.assessments, opts?.from, opts?.to)
    .filter((a): a is Imported => !!a.imported)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

function Note({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-[11.5px] leading-relaxed text-[#526477]">{children}</p>;
}

function Totals({ d }: { d: ImportedDetails }) {
  const t = d.totals;
  const cells = [
    ['Total score', sc(t.score, t.max)],
    ['Percent', pct(t.percent)],
    ['Correct', `${t.correct}${t.partial ? ` (+${t.partial} partly)` : ''}`],
    ['Incorrect', String(t.incorrect)],
    ['Unanswered', String(t.unanswered)],
    ['Skipped', String(t.excluded)],
  ];
  return (
    <div className="grid grid-cols-3 gap-2 text-[12px]">
      {cells.map(([l, v]) => (
        <div key={l} className="rounded border border-[#E4E8E5] px-3 py-2">
          <p className="text-[#7B858D]">{l}</p>
          <p className="text-[15px] font-semibold text-[#24364B] tabular-nums">{v}</p>
        </div>
      ))}
    </div>
  );
}

function SectionTable({ d }: { d: ImportedDetails }) {
  const rows: ReactNode[][] = [];
  for (const s of d.sections) {
    rows.push([<strong key="n">{s.name}</strong>, s.skillSet ? skillSetName(s.skillSet) : (s.category ?? '—'), sc(s.score, s.max), pct(s.percent), String(s.correct), String(s.incorrect), String(s.unanswered)]);
    for (const t of d.tasks.filter((x) => x.sectionId === s.sectionId)) rows.push([<span key="t" className="pl-3 text-[#526477]">↳ {t.name}</span>, '', sc(t.score, t.max), pct(t.percent), '', '', '']);
  }
  return <SmallTable head={['Section', 'Skill set / category', 'Score', 'Percent', 'Correct', 'Incorrect', 'Unanswered']} rows={rows} align={['left', 'left', 'right', 'right', 'right', 'right', 'right']} />;
}

function reviewLine(d: ImportedDetails) {
  const r = d.review;
  return `${r.auto} graded automatically, ${r.confirmed} confirmed by the teacher, ${r.manual} graded by hand, ${r.corrected} corrected, ${r.excluded} skipped.`;
}

function assessmentMeta(a: Imported) {
  const d = a.imported;
  return [
    { label: 'Assessment', value: d.templateName },
    { label: 'Form', value: d.form || '—' },
    { label: 'Date given', value: <DateText iso={a.date} /> },
  ];
}

function DateText({ iso }: { iso: string }) {
  const { fmt } = useSettings();
  return <>{fmt(iso)}</>;
}

// ---------------------------------------------------------------- 1. Imported assessment report

export function ImportedAssessmentReport({ data, a, opts, settings }: { data: StudentData; a: Imported; opts: ReportOptions; settings: AppSettings }) {
  const d = a.imported;
  return (
    <>
      <ReportHeader title="Imported Assessment Report" subject={fullName(data.student)} meta={assessmentMeta(a)} opts={opts} settings={settings} />
      <RSection title="Overall result">
        <Totals d={d} />
        <Note>
          Score = points earned on the counted questions. Percent = score ÷ maximum × 100. {reviewLine(d)}
          {d.adjustedAt && ' Scores were adjusted by the teacher after the result was first saved.'}
        </Note>
      </RSection>
      <RSection title="Sections and tasks">
        <SectionTable d={d} />
      </RSection>
      {opts.includeNotes && (a.notes || d.comments) && (
        <RSection title="Notes">
          {a.notes && <p className="text-[12.5px] whitespace-pre-wrap">{a.notes}</p>}
          {d.comments && <p className="mt-1 text-[12.5px] whitespace-pre-wrap">{d.comments}</p>}
        </RSection>
      )}
      <ReportFooter settings={settings} />
    </>
  );
}

// ---------------------------------------------------------------- 2. Question-level grading report

export function QuestionGradingReport({ data, a, opts, settings }: { data: StudentData; a: Imported; opts: ReportOptions; settings: AppSettings }) {
  const d = a.imported;
  return (
    <>
      <ReportHeader title="Question-Level Grading Report" subject={fullName(data.student)} meta={assessmentMeta(a)} opts={opts} settings={settings} />
      <RSection title="Summary">
        <Totals d={d} />
        <Note>{reviewLine(d)} “Automatic” means the answer was read and matched the answer key without needing review; every other item was decided or confirmed by the teacher.</Note>
      </RSection>
      {d.sections.map((s) => {
        const items = d.items.filter((i) => i.sectionId === s.sectionId);
        if (!items.length) return null;
        return (
          <RSection key={s.sectionId} title={`${s.name} — ${sc(s.score, s.max)} (${pct(s.percent)})`}>
            <SmallTable
              head={['#', 'Student answer', 'Answer key', 'Result', 'Points', 'Grading']}
              align={['left', 'left', 'left', 'left', 'right', 'left']}
              rows={items.map((i) => [
                i.label,
                <span key="r">
                  {i.response ?? (i.blank ? 'Blank' : '—')}
                  {i.corrected && i.recognized !== null && i.recognized !== i.response && <span className="block text-[10.5px] text-[#7B858D]">read as “{i.recognized}”</span>}
                </span>,
                i.expected.length ? i.expected.join(' / ') : 'No key',
                OUTCOME[i.outcome],
                i.score === null ? '—' : `${i.score} / ${i.points}`,
                STATUS[i.status] + (i.corrected ? ', corrected' : ''),
              ])}
            />
          </RSection>
        );
      })}
      <ReportFooter settings={settings} />
    </>
  );
}

// ---------------------------------------------------------------- 3. Phonics assessment report (13 skill sets)

export function PhonicsAssessmentReport({ data, opts, settings }: { data: StudentData; opts: ReportOptions; settings: AppSettings }) {
  const { fmt } = useSettings();
  const list = importedOf(data, opts).filter((a) => a.category === 'phonics' || a.imported.sections.some((s) => s.skillSet));
  const bySet = PHONICS_SKILL_SETS.map((set) => {
    const results = list.flatMap((a) => a.imported.sections.filter((s) => s.skillSet === set.id && s.max > 0).map((s) => ({ a, s })));
    return { set, results };
  });
  const custom = list.flatMap((a) => a.imported.sections.filter((s) => !s.skillSet && s.max > 0).map((s) => ({ a, s })));
  return (
    <>
      <ReportHeader title="Phonics Assessment Report" subject={fullName(data.student)} meta={[...studentMeta(data.student).slice(0, 2), { label: 'Imported phonics assessments', value: String(list.length) }]} opts={opts} settings={settings} />
      {!list.length ? (
        <Empty>No imported phonics assessments in this period.</Empty>
      ) : (
        <>
          <RSection title="Skill sets">
            <SmallTable
              head={['Skill set', 'Results', 'First', 'Most recent', 'Change']}
              align={['left', 'right', 'right', 'right', 'right']}
              rows={bySet.map(({ set, results }) => {
                const first = results[0];
                const last = results[results.length - 1];
                const change = results.length > 1 && first.s.percent !== null && last.s.percent !== null ? Math.round((last.s.percent - first.s.percent) * 10) / 10 : null;
                return [
                  `${set.id}. ${set.name}`,
                  String(results.length),
                  first ? `${sc(first.s.score, first.s.max)} (${pct(first.s.percent)})` : 'Not assessed',
                  last && results.length > 1 ? `${sc(last.s.score, last.s.max)} (${pct(last.s.percent)}) · ${fmt(last.a.date)}` : '',
                  change === null ? '' : `${change > 0 ? '+' : ''}${change} pts`,
                ];
              })}
            />
            <Note>Results for a skill set can come from different assessments or forms. Forms are not assumed to be equal in difficulty, so treat changes between different forms with care.</Note>
          </RSection>
          {custom.length > 0 && (
            <RSection title="Other sections">
              <SmallTable
                head={['Date', 'Assessment', 'Section', 'Score', 'Percent']}
                align={['left', 'left', 'left', 'right', 'right']}
                rows={custom.map(({ a, s }) => [fmt(a.date), a.imported.templateName + (a.imported.form ? ` (${formLabel(a.imported.form)})` : ''), s.category ? `${s.name} · ${s.category}` : s.name, sc(s.score, s.max), pct(s.percent)])}
              />
            </RSection>
          )}
          <RSection title="Assessments included">
            <AttemptTable list={list} />
          </RSection>
        </>
      )}
      <ReportFooter settings={settings} />
    </>
  );
}

function AttemptTable({ list }: { list: Imported[] }) {
  const { fmt } = useSettings();
  return (
    <SmallTable
      head={['Date', 'Assessment', 'Form', 'Score', 'Percent']}
      align={['left', 'left', 'left', 'right', 'right']}
      rows={list.map((a) => [fmt(a.date), a.imported.templateName, a.imported.form || '—', sc(a.imported.totals.score, a.imported.totals.max), pct(a.imported.totals.percent)])}
    />
  );
}

// ---------------------------------------------------------------- 4. Spelling assessment report

export function SpellingAssessmentReport({ data, opts, settings }: { data: StudentData; opts: ReportOptions; settings: AppSettings }) {
  const { fmt } = useSettings();
  const list = importedOf(data, opts).filter((a) => a.category === 'spelling' || a.imported.templateType === 'spelling');
  const missed = new Map<string, { word: string; attempts: string[]; count: number }>();
  for (const a of list)
    for (const i of a.imported.items) {
      if (i.kind !== 'spelling' || i.outcome === 'correct' || i.status === 'excluded' || !i.expected.length) continue;
      const w = i.expected[0];
      const e = missed.get(w.toLowerCase()) ?? { word: w, attempts: [], count: 0 };
      e.count++;
      if (i.response) e.attempts.push(i.response);
      missed.set(w.toLowerCase(), e);
    }
  const chart = list.map((a) => ({ date: a.date, percent: a.imported.totals.percent }));
  return (
    <>
      <ReportHeader title="Spelling Assessment Report" subject={fullName(data.student)} meta={[...studentMeta(data.student).slice(0, 2), { label: 'Spelling assessments', value: String(list.length) }]} opts={opts} settings={settings} />
      {!list.length ? (
        <Empty>No imported spelling assessments in this period.</Empty>
      ) : (
        <>
          <RSection title="Results">
            <AttemptTable list={list} />
            {opts.includeCharts && chart.length >= 2 && (
              <div className="mt-4">
                <TrendChart data={chart} series={[{ key: 'percent', label: 'Percent correct', color: CHART_COLORS[0] }]} yDomain={[0, 100]} unit="%" height={190} width={680} animate={false} />
              </div>
            )}
          </RSection>
          <RSection title="Words to practise">
            {missed.size ? (
              <SmallTable
                head={['Word', 'Times missed', 'Student spellings']}
                align={['left', 'right', 'left']}
                rows={[...missed.values()].sort((x, y) => y.count - x.count || x.word.localeCompare(y.word)).map((m) => [m.word, String(m.count), m.attempts.join(', ') || 'Blank'])}
              />
            ) : (
              <Empty>Every spelling word was correct.</Empty>
            )}
            <Note>Spelling is marked exactly (no “close enough” matching). Words listed here were spelled differently from every accepted spelling on the answer key.</Note>
          </RSection>
          <RSection title="Sections">
            {list.map((a) => (
              <div key={a.id} className="mb-3">
                <p className="mb-1 text-[12px] font-semibold text-[#24364B]">
                  {fmt(a.date)} · {a.imported.templateName}
                  {a.imported.form ? ` (${formLabel(a.imported.form)})` : ''}
                </p>
                <SectionTable d={a.imported} />
              </div>
            ))}
          </RSection>
        </>
      )}
      <ReportFooter settings={settings} />
    </>
  );
}

// ---------------------------------------------------------------- 5. Assessment comparison report

export function AssessmentComparisonReport({ data, templateId, opts, settings }: { data: StudentData; templateId: string; opts: ReportOptions; settings: AppSettings }) {
  const { fmt } = useSettings();
  const list = importedOf(data, opts).filter((a) => a.imported.importTemplateId === templateId);
  const name = list[0]?.imported.templateName ?? 'Assessment';
  const sectionIds = [...new Set(list.flatMap((a) => a.imported.sections.map((s) => s.sectionId)))];
  const sectionName = (id: string) => list.map((a) => a.imported.sections.find((s) => s.sectionId === id)?.name).filter(Boolean).pop() ?? id;
  const forms = new Set(list.map((a) => a.imported.form));
  const chart = list.map((a) => {
    const row: Record<string, unknown> = { date: a.date, total: a.imported.totals.percent };
    return row;
  });
  return (
    <>
      <ReportHeader title="Assessment Comparison Report" subject={fullName(data.student)} meta={[{ label: 'Assessment', value: name }, { label: 'Attempts', value: String(list.length) }, { label: 'Forms', value: [...forms].map((f) => f || '—').join(', ') }]} opts={opts} settings={settings} />
      {list.length < 2 ? (
        <Empty>At least two results from this assessment are needed for a comparison.</Empty>
      ) : (
        <>
          <RSection title="Overall">
            <SmallTable
              head={['Date', 'Form', 'Score', 'Percent', 'Change from previous']}
              align={['left', 'left', 'right', 'right', 'right']}
              rows={list.map((a, k) => {
                const prev = k ? list[k - 1].imported.totals.percent : null;
                const now = a.imported.totals.percent;
                const diff = prev !== null && now !== null ? Math.round((now - prev) * 10) / 10 : null;
                return [fmt(a.date), a.imported.form || '—', sc(a.imported.totals.score, a.imported.totals.max), pct(now), diff === null ? '' : `${diff > 0 ? '+' : ''}${diff} pts`];
              })}
            />
            {opts.includeCharts && (
              <div className="mt-4">
                <TrendChart data={chart} series={[{ key: 'total', label: 'Percent correct', color: CHART_COLORS[0] }]} yDomain={[0, 100]} unit="%" height={190} width={680} animate={false} />
              </div>
            )}
          </RSection>
          <RSection title="By section">
            <SmallTable
              head={['Section', ...list.map((a) => `${fmt(a.date)}${a.imported.form ? ` · ${a.imported.form}` : ''}`)]}
              align={['left', ...list.map(() => 'right' as const)]}
              rows={sectionIds.map((id) => [
                sectionName(id),
                ...list.map((a) => {
                  const s = a.imported.sections.find((x) => x.sectionId === id);
                  return s && s.max > 0 ? `${sc(s.score, s.max)} (${pct(s.percent)})` : '—';
                }),
              ])}
            />
          </RSection>
          {forms.size > 1 && (
            <Note>
              These results come from different forms ({[...forms].map((f) => f || 'unlabelled').join(', ')}). Forms are not assumed to be equal in difficulty, so a change between forms may reflect the form as well as the student’s progress.
            </Note>
          )}
        </>
      )}
      <ReportFooter settings={settings} />
    </>
  );
}

// ---------------------------------------------------------------- 6. Student progress report (imported assessments)

export function ImportedProgressReport({ data, opts, settings }: { data: StudentData; opts: ReportOptions; settings: AppSettings }) {
  const { fmt } = useSettings();
  const list = importedOf(data, opts);
  const groups = new Map<string, Imported[]>();
  for (const a of list) groups.set(a.imported.importTemplateId, [...(groups.get(a.imported.importTemplateId) ?? []), a]);
  const series = [...groups.values()].filter((g) => g.length >= 2).slice(0, 6);
  const dates = [...new Set(series.flat().map((a) => a.date))].sort();
  const chart = dates.map((date) => {
    const row: Record<string, unknown> = { date };
    series.forEach((g, i) => {
      const hit = g.filter((a) => a.date === date).pop();
      if (hit) row[`s${i}`] = hit.imported.totals.percent;
    });
    return row;
  });
  return (
    <>
      <ReportHeader title="Student Progress Report (Imported Assessments)" subject={fullName(data.student)} meta={[...studentMeta(data.student).slice(0, 2), { label: 'Imported assessments', value: String(list.length) }]} opts={opts} settings={settings} />
      {!list.length ? (
        <Empty>No imported assessments in this period.</Empty>
      ) : (
        <>
          <RSection title="Progress by assessment">
            <SmallTable
              head={['Assessment', 'Results', 'First', 'Most recent', 'Change']}
              align={['left', 'right', 'right', 'right', 'right']}
              rows={[...groups.values()].map((g) => {
                const f = g[0];
                const l = g[g.length - 1];
                const change = g.length > 1 && f.imported.totals.percent !== null && l.imported.totals.percent !== null ? Math.round((l.imported.totals.percent - f.imported.totals.percent) * 10) / 10 : null;
                const formNote = new Set(g.map((a) => a.imported.form)).size > 1 ? ' *' : '';
                return [
                  f.imported.templateName + formNote,
                  String(g.length),
                  `${pct(f.imported.totals.percent)} · ${fmt(f.date)}${f.imported.form ? ` · ${f.imported.form}` : ''}`,
                  g.length > 1 ? `${pct(l.imported.totals.percent)} · ${fmt(l.date)}${l.imported.form ? ` · ${l.imported.form}` : ''}` : '',
                  change === null ? '' : `${change > 0 ? '+' : ''}${change} pts`,
                ];
              })}
            />
            {[...groups.values()].some((g) => new Set(g.map((a) => a.imported.form)).size > 1) && (
              <Note>* Includes results from different forms. Forms are not assumed to be equal in difficulty.</Note>
            )}
            {opts.includeCharts && series.length > 0 && (
              <div className="mt-4">
                <TrendChart data={chart} series={series.map((g, i) => ({ key: `s${i}`, label: g[0].imported.templateName, color: CHART_COLORS[i % CHART_COLORS.length] }))} yDomain={[0, 100]} unit="%" height={210} width={680} animate={false} />
              </div>
            )}
          </RSection>
          <RSection title="All imported results">
            <AttemptTable list={[...list].reverse()} />
          </RSection>
        </>
      )}
      <ReportFooter settings={settings} />
    </>
  );
}
