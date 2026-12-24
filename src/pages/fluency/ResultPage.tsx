import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ClipboardList, LineChart, Pencil, Printer, Trash2 } from 'lucide-react';
import { Badge, Button, Card, EmptyState, KeyValue, Notice, PageHeader, Spinner } from '../../components/ui';
import { useSettings, useUi } from '../../app/context';
import { navigate } from '../../app/router';
import { db } from '../../lib/db';
import { deleteAssessment } from '../../lib/repo';
import { fullName } from '../../lib/insights';
import { DIFFICULTY_LABEL, GRADE_LABEL, PURPOSE_LABEL } from '../../lib/fluency/labels';
import { fmtSeconds } from '../../lib/fluency/scoring';
import { tokenize } from '../../lib/fluency/wordcount';
import type { Passage } from '../../lib/fluency/types';
import { lengthClass } from '../../lib/fluency/lengths';
import { ErrorBreakdown, FluencySubnav, MarkLegend, PassageWords, ScoreStats } from './parts';
import { QUESTION_KIND_LABEL } from './PassageDetail';
import { ReadingSession, draftFromSaved } from './ReadingSession';
import { usePassage } from './data';

export function ResultPage({ id }: { id: string }) {
  const a = useLiveQuery(async () => (await db.assessments.get(id)) ?? null, [id]);
  const student = useLiveQuery(async () => (a ? ((await db.students.get(a.studentId)) ?? null) : null), [a?.studentId]);
  const { fmt } = useSettings();
  const { confirm, toast } = useUi();
  const [editing, setEditing] = useState(false);
  const d = a?.fluency?.details;
  const live = usePassage(d?.passageId);
  const tokens = useMemo(() => tokenize(d?.passageText ?? ''), [d?.passageText]);

  if (a === undefined) return <Spinner />;
  if (a === null || !d)
    return (
      <div className="card">
        <EmptyState icon={ClipboardList} title="Result not found" action={<Button onClick={() => navigate('/fluency/progress')}>Student Fluency Progress</Button>}>
          It may have been deleted.
        </EmptyState>
      </div>
    );

  const snapshot: Passage = live ?? {
    id: d.passageId,
    title: d.passageTitle,
    text: d.passageText,
    grade: d.passageGrade,
    difficulty: d.passageDifficulty,
    genre: 'fiction',
    topic: 'everyday',
    phonicsFocus: [],
    vocabulary: [],
    questions: [],
    wordCount: d.passageWordCount,
    builtIn: d.passageBuiltIn,
    created: a.date,
    contentVersion: d.contentVersion,
    length: lengthClass(d.passageGrade, d.passageWordCount),
  };

  if (editing)
    return (
      <ReadingSession
        mode="assessment"
        initial={draftFromSaved(
          'assessment',
          {
            id: a.id,
            studentId: a.studentId,
            date: a.date,
            passageId: d.passageId,
            passageText: d.passageText,
            plannedSeconds: d.plannedSeconds,
            elapsed: d.elapsedSeconds,
            lastWordIndex: d.lastWordIndex,
            marks: d.marks,
            rules: d.rules,
            notes: a.notes,
            purpose: d.purpose,
            responses: d.comprehension?.responses,
            incomplete: d.incomplete,
          },
          snapshot,
        )}
      />
    );

  const sname = student ? fullName(student) : 'Deleted student';
  const remove = async () => {
    if (await confirm({ title: 'Delete this assessment?', message: 'The result is removed from the student’s fluency history. This cannot be undone (unless you restore a backup).', confirmLabel: 'Delete', tone: 'danger' })) {
      await deleteAssessment(a.id);
      toast('Assessment deleted', 'success');
      navigate(`/fluency/progress?student=${encodeURIComponent(a.studentId)}`);
    }
  };
  const comp = d.comprehension;
  const passageChanged = live && live.text !== d.passageText;

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Fluency', href: '#/fluency' }, { label: 'Student Fluency Progress', href: `#/fluency/progress?student=${encodeURIComponent(a.studentId)}` }, { label: fmt(a.date) }]}
        title={`${sname}: ${d.passageTitle}`}
        description={`${PURPOSE_LABEL[d.purpose]} · ${fmt(a.date)} · planned ${fmtSeconds(d.plannedSeconds)}`}
        actions={
          <>
            <Button icon={LineChart} onClick={() => navigate(`/fluency/progress?student=${encodeURIComponent(a.studentId)}`)}>
              Progress
            </Button>
            <Button icon={Printer} onClick={() => navigate(`/fluency/reports?type=fluency-session&student=${encodeURIComponent(a.studentId)}&assessment=${encodeURIComponent(a.id)}`)}>
              Print
            </Button>
            <Button icon={Pencil} onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button variant="ghost" icon={Trash2} onClick={remove} aria-label="Delete assessment" />
          </>
        }
      />
      <FluencySubnav active="progress" />
      <div className="space-y-5">
        {d.incomplete && <Notice tone="amber">Marked as incomplete.</Notice>}
        <Card title="Results" actions={<Badge tone="navy">Formal assessment</Badge>}>
          <ScoreStats score={d.score} />
          {d.score.warnings.length > 0 && (
            <ul className="mt-3 list-disc pl-5 text-[12.5px] text-[#7A5A1B]">
              {d.score.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-[14px] font-semibold text-heading">Reading errors</h3>
              <ErrorBreakdown score={d.score} rules={d.rules} />
            </div>
            <div>
              <KeyValue
                cols={1}
                items={[
                  { label: 'Student', value: sname },
                  { label: 'Passage', value: `${d.passageTitle} (${GRADE_LABEL[d.passageGrade]}, ${DIFFICULTY_LABEL[d.passageDifficulty].toLowerCase()}, ${d.passageWordCount} words)` },
                  { label: 'Scoring rules', value: d.rules.name },
                  { label: 'Teacher comments', value: a.notes ? <span className="whitespace-pre-line">{a.notes}</span> : 'None' },
                ]}
              />
            </div>
          </div>
        </Card>
        <Card title="Marked passage" description={passageChanged ? 'The passage has been edited since this reading; this is the text as it was read.' : undefined}>
          <PassageWords tokens={tokens} fontSize={17} marks={d.marks} rules={d.rules} lastWordIndex={d.lastWordIndex} />
          <div className="mt-3">
            <MarkLegend />
          </div>
        </Card>
        {comp && (
          <Card title="Comprehension" description="Recorded separately from WCPM and accuracy.">
            <p className="mb-3 text-sm text-ink">
              {comp.correct} correct of {comp.scored} scored ({comp.responses.length} questions){comp.unscored ? ` · ${comp.unscored} still to score` : ''}
            </p>
            <ol className="list-decimal space-y-1.5 pl-5 text-[13.5px]">
              {comp.responses.map((r, i) => {
                const q = live?.questions.find((x) => x.id === r.questionId);
                return (
                  <li key={r.questionId}>
                    {q ? q.prompt : `Question ${i + 1}`} {q && <span className="text-[12px] text-muted">({QUESTION_KIND_LABEL[q.kind]})</span>} — <span className="text-soft">{r.response || 'no answer'}</span>{' '}
                    <Badge tone={r.score === null ? 'neutral' : r.score >= 1 ? 'sage' : r.score > 0 ? 'amber' : 'red'}>{r.score === null ? 'not scored' : r.score >= 1 ? 'correct' : r.score > 0 ? 'partly correct' : 'incorrect'}</Badge>
                  </li>
                );
              })}
            </ol>
          </Card>
        )}
      </div>
    </>
  );
}
