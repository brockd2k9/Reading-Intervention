import { Select, Textarea, Input, Badge } from '../../components/ui';
import { gradeComprehension } from '../../lib/fluency/scoring';
import type { ComprehensionResponse, PassageQuestion } from '../../lib/fluency/types';
import { QUESTION_KIND_LABEL } from './PassageDetail';

/**
 * Record a student's answers. Multiple choice and true/false are scored automatically from the key
 * (the teacher can override); short and open answers are always scored by the teacher.
 */
export function ComprehensionEditor({ questions, value, onChange }: { questions: PassageQuestion[]; value: ComprehensionResponse[]; onChange: (v: ComprehensionResponse[]) => void }) {
  const graded = gradeComprehension(questions, value);
  const set = (qid: string, patch: Partial<ComprehensionResponse>) => {
    const cur = graded.responses.find((r) => r.questionId === qid)!;
    const next = graded.responses.map((r) => (r.questionId === qid ? { ...cur, ...patch } : r));
    onChange(gradeComprehension(questions, next).responses);
  };
  return (
    <div className="space-y-4" data-testid="comprehension">
      <p className="text-[13px] text-muted">
        Optional. Comprehension is recorded separately and never changes WCPM or accuracy. {graded.scored} of {questions.length} scored · {graded.correct} correct
        {graded.unscored ? ` · ${graded.unscored} written answer${graded.unscored === 1 ? '' : 's'} still to score` : ''}
      </p>
      <ol className="space-y-4">
        {questions.map((q, i) => {
          const r = graded.responses.find((x) => x.questionId === q.id)!;
          const id = `cq-${q.id}`;
          return (
            <li key={q.id} className="rounded-md border border-line p-3">
              <label htmlFor={id} className="block text-[14px] text-ink">
                {i + 1}. {q.prompt} <span className="text-[12px] text-muted">({QUESTION_KIND_LABEL[q.kind]})</span>
              </label>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {q.kind === 'mc' && (
                  <Select id={id} value={r.response} onChange={(e) => set(q.id, { response: e.target.value, score: null, auto: false })} className="max-w-md">
                    <option value="">Not answered</option>
                    {q.options?.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </Select>
                )}
                {q.kind === 'tf' && (
                  <Select id={id} value={r.response} onChange={(e) => set(q.id, { response: e.target.value, score: null, auto: false })} className="w-40">
                    <option value="">Not answered</option>
                    <option value="true">True</option>
                    <option value="false">False</option>
                  </Select>
                )}
                {q.kind === 'short' && <Input id={id} value={r.response} onChange={(e) => set(q.id, { response: e.target.value })} placeholder="Student's answer" className="max-w-lg" />}
                {q.kind === 'open' && <Textarea id={id} rows={2} value={r.response} onChange={(e) => set(q.id, { response: e.target.value })} placeholder="Student's answer" />}
                <Select
                  aria-label={`Score for question ${i + 1}`}
                  value={r.score === null ? '' : String(r.score)}
                  onChange={(e) => set(q.id, { score: e.target.value === '' ? null : Number(e.target.value), auto: false })}
                  className="w-40"
                >
                  <option value="">Not scored</option>
                  <option value="1">Correct</option>
                  {(q.kind === 'short' || q.kind === 'open') && <option value="0.5">Partly correct</option>}
                  <option value="0">Incorrect</option>
                </Select>
                {r.auto && <Badge tone="blue">Scored from the key</Badge>}
                {!r.auto && r.score !== null && (q.kind === 'mc' || q.kind === 'tf') && <Badge tone="amber">Teacher score</Badge>}
              </div>
              {(q.kind === 'short' || q.kind === 'open') && q.answer && <p className="mt-1 text-[12px] text-muted">Possible answer: {q.answer}</p>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
