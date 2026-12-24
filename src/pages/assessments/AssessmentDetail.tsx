import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, FileText, Info, Pencil, Plus, Trash2 } from 'lucide-react';
import { db } from '../../lib/db';
import { useSettings, useUi } from '../../app/context';
import { useTemplates } from '../../app/data';
import { navigate, withQuery } from '../../app/router';
import { deleteAssessment } from '../../lib/repo';
import { fluencySeries, fullName, newestFirst } from '../../lib/insights';
import { Badge, Button, Card, KeyValue, Notice, PageHeader, SampleBadge, Spinner } from '../../components/ui';
import { NatureTag, gradeLabel } from '../../components/domain';
import { TrendChart, ChartEmpty } from '../../components/charts';
import { ImportedResultView } from '../importer/ImportedView';
import { ResultPage } from '../fluency/ResultPage';
import { ResultPage as PhonicsResultPage } from '../phonics/Results';
import { TYPE_LABELS } from '../../lib/importer/store';
import { assessmentHeadline, assessmentSummaryItems, type SummaryItem } from './summary';

const REPORT_TYPE: Record<string, string> = { phonics: 'phonics', fluency: 'fluency', comprehension: 'comprehension' };

export function AssessmentDetail({ id }: { id: string }) {
  const { fmt, scale } = useSettings();
  const { confirm, toast } = useUi();
  const templates = useTemplates();
  const a = useLiveQuery(async () => (await db.assessments.get(id)) ?? null, [id]);
  const student = useLiveQuery(async () => (a ? ((await db.students.get(a.studentId)) ?? null) : null), [a?.studentId]);
  const history = useLiveQuery(async () => (a ? db.assessments.where('studentId').equals(a.studentId).toArray() : []), [a?.studentId]);
  const benchmarks = useLiveQuery(async () => (a ? db.benchmarks.where('templateId').equals(a.templateId).toArray() : []), [a?.templateId]);

  if (a === undefined) return <Spinner />;
  if (a === null) {
    return (
      <>
        <PageHeader title="Assessment not found" crumbs={[{ label: 'Assessments', href: '#/assessments' }, { label: 'Not found' }]} />
        <Notice tone="amber" icon={AlertTriangle}>
          This assessment no longer exists. <a href="#/assessments" className="underline">Back to assessments</a>
        </Notice>
      </>
    );
  }

  // Readings scored word by word on the Fluency Assessment screen have their own result page.
  if (a.fluency?.details) return <ResultPage id={a.id} />;
  // Quick Phonics results are shown with every skill set, task and item.
  if (a.quickPhonics) return <PhonicsResultPage id={a.id} />;

  const t = templates.find((x) => x.id === a.templateId);
  const items = assessmentSummaryItems(a, t, scale);
  const groups: { nature: SummaryItem['nature']; title: string; items: SummaryItem[] }[] = [
    { nature: 'measured', title: 'Measured results', items: items.filter((i) => i.nature === 'measured') },
    { nature: 'rated', title: 'Teacher ratings', items: items.filter((i) => i.nature === 'rated') },
    { nature: 'observation', title: 'Observations', items: items.filter((i) => i.nature === 'observation') },
  ];
  const sameTemplate = newestFirst((history ?? []).filter((h) => h.templateId === a.templateId));
  const relevantBenchmarks = (benchmarks ?? []).filter((b) => !b.grade || !student || b.grade === student.grade);
  const benchFor = (fieldId: string) => relevantBenchmarks.filter((b) => b.fieldId === fieldId);
  const series = a.category === 'fluency' ? fluencySeries(history ?? [], a.studentId) : [];

  const onDelete = async () => {
    const ok = await confirm({
      title: 'Delete this assessment?',
      tone: 'danger',
      confirmLabel: 'Delete assessment',
      message: (
        <p>
          The {t?.name ?? ''} assessment from {fmt(a.date)} for {fullName(student)} will be permanently deleted. Other assessments are not affected.
        </p>
      ),
    });
    if (!ok) return;
    await deleteAssessment(a.id);
    toast('Assessment deleted');
    navigate(student ? `/students/${a.studentId}?tab=assessments` : '/assessments');
  };

  return (
    <>
      <PageHeader
        crumbs={[
          { label: 'Assessments', href: '#/assessments' },
          ...(student ? [{ label: fullName(student), href: `#/students/${student.id}?tab=assessments` }] : []),
          { label: `${t?.name ?? 'Assessment'} · ${fmt(a.date)}` },
        ]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {t?.name ?? 'Assessment'}
            {a.isSample && <SampleBadge />}
          </span>
        }
        description={`${fullName(student)} · ${fmt(a.date)}${a.assessmentType ? ` · ${a.assessmentType}` : ''}`}
        actions={
          <>
            {(a.imported || REPORT_TYPE[a.category]) && (
              <Button icon={FileText} onClick={() => navigate(withQuery('/reports', a.imported ? { type: 'imported', student: a.studentId, assessment: a.id } : { type: REPORT_TYPE[a.category], student: a.studentId }))}>
                Report
              </Button>
            )}
            {a.imported ? (
              <Button icon={Plus} onClick={() => navigate(withQuery('/importer', { template: a.imported!.importTemplateId }))}>
                Import another
              </Button>
            ) : (
              <>
                <Button icon={Plus} onClick={() => navigate(withQuery('/assessments/new', { student: a.studentId, template: a.templateId }))}>
                  Record another
                </Button>
                <Button icon={Pencil} onClick={() => navigate(`/assessments/${a.id}/edit`)}>
                  Edit
                </Button>
              </>
            )}
            <Button icon={Trash2} variant="ghost" onClick={onDelete} className="hover:text-danger">
              Delete
            </Button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          {a.imported && <ImportedResultView a={a} />}
          {!a.imported && items.length === 0 && (
            <Card>
              <p className="text-sm text-muted">No results were entered for this assessment.</p>
            </Card>
          )}
          {!a.imported && groups
            .filter((g) => g.items.length)
            .map((g) => (
              <Card
                key={g.nature}
                title={
                  <span className="flex items-center gap-2">
                    {g.title} <NatureTag nature={g.nature} />
                  </span>
                }
                bodyClassName="p-0"
              >
                <table className="table-base [&_tbody_tr:last-child_th]:!border-b-0">
                  <tbody>
                    {g.items.map((i) => {
                      const bs = benchFor(i.id);
                      return (
                        <tr key={i.id}>
                          <th scope="row" className="w-1/2 !border-b !border-line !bg-transparent !px-5 !py-3 !text-sm !font-medium !tracking-normal !text-ink !normal-case">
                            {i.label}
                          </th>
                          <td className="!px-5">
                            <span className={i.nature === 'observation' ? 'whitespace-pre-wrap text-ink' : 'font-medium text-heading tabular-nums'}>{i.value}</span>
                            {bs.map((b) => (
                              <span key={b.id} className="mt-1 block text-[12px] text-muted">
                                Your benchmark: {b.value}
                                {i.value.includes('%') ? '%' : ''} ({b.label}
                                {b.grade ? `, ${gradeLabel(b.grade)}` : ''})
                              </span>
                            ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Card>
            ))}

          {a.category === 'fluency' && (
            <Card title="Fluency over time" description="Words correct per minute across this student's fluency assessments.">
              {series.length >= 2 ? (
                <TrendChart
                  data={series.map((p) => ({ date: p.date, wcpm: p.wcpm }))}
                  series={[{ key: 'wcpm', label: 'WCPM' }]}
                  refLines={benchFor('wcpm').map((b) => ({ y: b.value, label: b.label }))}
                  yLabel="WCPM"
                />
              ) : (
                <ChartEmpty>At least two fluency assessments are needed to show a trend.</ChartEmpty>
              )}
              <p className="mt-3 flex items-start gap-2 text-[12.5px] text-muted">
                <Info size={14} className="mt-0.5 shrink-0" aria-hidden />
                Reading rate is one indicator and should be considered alongside accuracy, prosody and comprehension.
              </p>
            </Card>
          )}

          {a.notes && (
            <Card title="Notes">
              <p className="text-sm whitespace-pre-wrap text-ink">{a.notes}</p>
            </Card>
          )}
        </div>

        <aside className="space-y-5">
          <Card title="Details">
            <KeyValue
              cols={1}
              items={[
                { label: 'Student', value: student ? <a href={`#/students/${student.id}`} className="text-blue-ink hover:underline">{fullName(student)}</a> : 'Deleted student' },
                { label: 'Grade', value: student ? gradeLabel(student.grade) : '' },
                { label: 'Date', value: fmt(a.date) },
                { label: 'Assessment type', value: a.assessmentType },
                { label: 'Category', value: <Badge>{a.imported ? `${TYPE_LABELS[a.imported.templateType]} (imported)` : t?.builtIn === false ? 'Custom' : (t?.name ?? a.category)}</Badge> },
                { label: 'Recorded', value: fmt(a.createdAt) + (a.updatedAt !== a.createdAt ? ` · edited ${fmt(a.updatedAt)}` : '') },
              ]}
            />
          </Card>
          <Card title="History" description={`${sameTemplate.length} ${t?.name ?? ''} assessment${sameTemplate.length === 1 ? '' : 's'} for this student`} bodyClassName="p-0">
            <ul className="divide-y divide-line">
              {sameTemplate.map((h) => (
                <li key={h.id}>
                  <a
                    href={`#/assessments/${h.id}`}
                    aria-current={h.id === a.id ? 'page' : undefined}
                    className={`block px-5 py-3 text-[13px] hover:bg-surface-2 ${h.id === a.id ? 'bg-surface-2' : ''}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium text-heading">{fmt(h.date)}</span>
                      {h.id === a.id && <Badge tone="blue">Viewing</Badge>}
                    </span>
                    <span className="mt-0.5 block text-muted">{assessmentHeadline(h, t, scale)}</span>
                  </a>
                </li>
              ))}
            </ul>
            {sameTemplate.length > 1 && (
              <div className="border-t border-line px-5 py-3">
                <a href={withQuery('#/assessments', { student: a.studentId, compare: a.templateId })} className="text-[13px] font-medium text-blue-ink hover:underline">
                  Compare these assessments
                </a>
              </div>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}
