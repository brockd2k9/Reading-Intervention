import type { ReactNode } from 'react';
import { ClipboardList } from 'lucide-react';
import type { Assessment } from '../../lib/types';
import { useSettings } from '../../app/context';
import { useStudentMap, useTemplates } from '../../app/data';
import { fullName, newestFirst } from '../../lib/insights';
import { Badge, EmptyState, SampleBadge } from '../../components/ui';
import { assessmentHeadline } from './summary';

export function AssessmentList({
  assessments,
  showStudent = true,
  emptyText,
}: {
  assessments: Assessment[];
  showStudent?: boolean;
  emptyText?: ReactNode;
}) {
  const { fmt, scale } = useSettings();
  const templates = useTemplates();
  const students = useStudentMap();
  if (!assessments.length) {
    return <EmptyState icon={ClipboardList} title="No assessments" compact>{emptyText ?? 'Assessments you record will appear here.'}</EmptyState>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="table-base">
        <thead>
          <tr>
            <th scope="col">Date</th>
            {showStudent && <th scope="col">Student</th>}
            <th scope="col">Assessment</th>
            <th scope="col" className="hidden md:table-cell">
              Type
            </th>
            <th scope="col">Results</th>
          </tr>
        </thead>
        <tbody>
          {newestFirst(assessments).map((a) => {
            const t = templates.find((x) => x.id === a.templateId);
            const s = students.get(a.studentId);
            return (
              <tr key={a.id} className="row-link">
                <td className="whitespace-nowrap">
                  <a href={`#/assessments/${a.id}`} className="font-medium text-heading hover:underline">
                    {fmt(a.date)}
                  </a>
                </td>
                {showStudent && (
                  <td className="whitespace-nowrap">
                    <a href={`#/students/${a.studentId}`} className="hover:underline">
                      {fullName(s)}
                    </a>{' '}
                    {a.isSample && <SampleBadge />}
                  </td>
                )}
                <td className="whitespace-nowrap">
                  <a href={`#/assessments/${a.id}`} className="hover:underline">
                    {t?.name ?? 'Removed assessment type'}
                  </a>
                </td>
                <td className="hidden text-soft md:table-cell">{a.assessmentType ? <Badge>{a.assessmentType}</Badge> : <span className="text-muted">—</span>}</td>
                <td className="text-soft">{assessmentHeadline(a, t, scale)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
