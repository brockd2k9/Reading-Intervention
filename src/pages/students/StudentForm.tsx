import { useEffect, useState, type FormEvent } from 'react';
import { Info } from 'lucide-react';
import { Button, Field, Input, Modal, Select, Textarea, useFieldId } from '../../components/ui';
import { TagInput, gradeLabel } from '../../components/domain';
import { useSettings, useUi } from '../../app/context';
import { saveStudent } from '../../lib/repo';
import { INTERVENTION_STATUS_LABELS, SKILL_CATALOG } from '../../lib/defaults';
import type { InterventionStatus, Student } from '../../lib/types';
import { isValidISODate, todayISO } from '../../lib/dates';

type Draft = Omit<Student, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

function emptyDraft(defaultGrade: string): Draft {
  return {
    firstName: '',
    lastName: '',
    studentCode: '',
    grade: defaultGrade,
    dateOfBirth: '',
    status: 'active',
    dateAdded: todayISO(),
    readingLevel: '',
    concerns: [],
    interventionStatus: 'not-started',
    targetSkills: [],
    nextAssessmentDate: '',
    notes: '',
  };
}

export function StudentFormModal({
  open,
  onClose,
  student,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  student?: Student | null;
  onSaved?: (s: Student) => void;
}) {
  const { settings } = useSettings();
  const { toast } = useUi();
  const [draft, setDraft] = useState<Draft>(() => emptyDraft(settings.defaultGrade));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const ids = {
    first: useFieldId('first'),
    last: useFieldId('last'),
    code: useFieldId('code'),
    grade: useFieldId('grade'),
    dob: useFieldId('dob'),
    level: useFieldId('level'),
    status: useFieldId('istatus'),
    next: useFieldId('next'),
    concerns: useFieldId('concerns'),
    targets: useFieldId('targets'),
    notes: useFieldId('notes'),
    added: useFieldId('added'),
  };

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setDraft(student ? { ...emptyDraft(settings.defaultGrade), ...student } : emptyDraft(settings.defaultGrade));
  }, [open, student, settings.defaultGrade]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!draft.firstName.trim()) e.firstName = 'Enter a first name.';
    if (!draft.grade) e.grade = 'Choose a grade level.';
    if (draft.dateOfBirth && !isValidISODate(draft.dateOfBirth)) e.dateOfBirth = 'Enter a valid date.';
    if (draft.dateOfBirth && draft.dateOfBirth > todayISO()) e.dateOfBirth = 'Date of birth cannot be in the future.';
    if (draft.nextAssessmentDate && !isValidISODate(draft.nextAssessmentDate)) e.nextAssessmentDate = 'Enter a valid date.';
    if (!isValidISODate(draft.dateAdded)) e.dateAdded = 'Enter a valid date.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (!validate()) return;
    setSaving(true);
    try {
      const saved = await saveStudent({
        ...draft,
        studentCode: draft.studentCode?.trim() || undefined,
        dateOfBirth: draft.dateOfBirth || undefined,
        nextAssessmentDate: draft.nextAssessmentDate || undefined,
        readingLevel: draft.readingLevel?.trim() || undefined,
        notes: draft.notes?.trim() || undefined,
      });
      toast(student ? 'Student updated' : `${saved.firstName} was added`);
      onSaved?.(saved);
      onClose();
    } catch (err) {
      toast(`Could not save the student: ${err instanceof Error ? err.message : String(err)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const skillSuggestions = SKILL_CATALOG.map((c) => c.name);

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={student ? 'Edit student' : 'Add student'}
      description="Only a first name and grade are required. Avoid entering information your school does not need you to keep."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="student-form" disabled={saving}>
            {student ? 'Save changes' : 'Add student'}
          </Button>
        </>
      }
    >
      <form id="student-form" onSubmit={submit} noValidate className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" required htmlFor={ids.first} error={errors.firstName}>
            <Input id={ids.first} value={draft.firstName} onChange={(e) => set('firstName', e.target.value)} aria-invalid={!!errors.firstName || undefined} autoComplete="off" />
          </Field>
          <Field label="Last name" htmlFor={ids.last} hint="Optional. An initial is fine.">
            <Input id={ids.last} value={draft.lastName} onChange={(e) => set('lastName', e.target.value)} autoComplete="off" />
          </Field>
          <Field label="Grade level" required htmlFor={ids.grade} error={errors.grade}>
            <Select id={ids.grade} value={draft.grade} onChange={(e) => set('grade', e.target.value)}>
              {!settings.grades.includes(draft.grade) && draft.grade && <option value={draft.grade}>{gradeLabel(draft.grade)}</option>}
              {settings.grades.map((g) => (
                <option key={g} value={g}>
                  {gradeLabel(g)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Student ID" htmlFor={ids.code} hint="Optional">
            <Input id={ids.code} value={draft.studentCode ?? ''} onChange={(e) => set('studentCode', e.target.value)} autoComplete="off" />
          </Field>
          <Field label="Date of birth" htmlFor={ids.dob} hint="Optional" error={errors.dateOfBirth}>
            <Input id={ids.dob} type="date" value={draft.dateOfBirth ?? ''} max={todayISO()} onChange={(e) => set('dateOfBirth', e.target.value)} />
          </Field>
          <Field label="Date added" htmlFor={ids.added} error={errors.dateAdded}>
            <Input id={ids.added} type="date" value={draft.dateAdded} onChange={(e) => set('dateAdded', e.target.value)} />
          </Field>
        </div>

        <div className="border-t border-line pt-5">
          <p className="mb-3 text-[13px] font-semibold text-heading">Reading information</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Intervention status" htmlFor={ids.status}>
              <Select id={ids.status} value={draft.interventionStatus} onChange={(e) => set('interventionStatus', e.target.value as InterventionStatus)}>
                {Object.entries(INTERVENTION_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Current reading level" htmlFor={ids.level} hint="Optional. Use your school's leveling system.">
              <Input id={ids.level} value={draft.readingLevel ?? ''} onChange={(e) => set('readingLevel', e.target.value)} />
            </Field>
            <Field label="Primary reading concerns" htmlFor={ids.concerns} className="sm:col-span-2">
              <TagInput id={ids.concerns} value={draft.concerns} onChange={(v) => set('concerns', v)} suggestions={settings.concernOptions} />
            </Field>
            <Field label="Target skills" htmlFor={ids.targets} className="sm:col-span-2">
              <TagInput id={ids.targets} value={draft.targetSkills} onChange={(v) => set('targetSkills', v)} suggestions={skillSuggestions} placeholder="e.g. Short vowels" />
            </Field>
            <Field label="Next assessment due" htmlFor={ids.next} hint="Optional. Appears in upcoming assessments." error={errors.nextAssessmentDate}>
              <Input id={ids.next} type="date" value={draft.nextAssessmentDate ?? ''} onChange={(e) => set('nextAssessmentDate', e.target.value)} />
            </Field>
          </div>
        </div>

        <Field label="Teacher notes" htmlFor={ids.notes}>
          <Textarea id={ids.notes} value={draft.notes ?? ''} onChange={(e) => set('notes', e.target.value)} rows={3} />
        </Field>
        <p className="flex items-start gap-2 text-[12.5px] text-muted">
          <Info size={14} className="mt-0.5 shrink-0" aria-hidden />
          Records are stored only in this browser on this computer. Do not enter sensitive information such as medical, disability or family details unless your school requires it.
        </p>
      </form>
    </Modal>
  );
}
