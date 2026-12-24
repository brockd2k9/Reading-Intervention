import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings, useUi } from '../../app/context';
import { Button, Card, Checkbox, Field, Input, Notice, Select, useFieldId } from '../../components/ui';
import { db } from '../../lib/db';
import { PHONICS_SKILL_SETS } from '../../lib/importer/skillSets';
import { BUILT_IN_FORMS } from '../../lib/phonics/forms';
import { validLevels } from '../../lib/phonics/scoring';
import type { PhonicsSettings } from '../../lib/types';

const toNum = (s: string): number | null => (s.trim() === '' ? null : Number(s));
const toStr = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));

export function PhonicsSettingsPanel() {
  const { settings, update } = useSettings();
  const { toast } = useUi();
  const p = settings.phonics;
  const custom = useLiveQuery(() => db.phonicsForms.toArray(), []) ?? [];
  const ids = { s: useFieldId('ps'), d: useFieldId('pd'), f: useFieldId('pf'), z: useFieldId('pz') };
  const [strong, setStrong] = useState(toStr(p.strong));
  const [developing, setDeveloping] = useState(toStr(p.developing));
  const [perSet, setPerSet] = useState<Record<string, { strong: string; developing: string }>>({});
  useEffect(() => {
    setStrong(toStr(p.strong));
    setDeveloping(toStr(p.developing));
    setPerSet(Object.fromEntries(Object.entries(p.perSet ?? {}).map(([k, v]) => [k, { strong: toStr(v.strong), developing: toStr(v.developing) }])));
  }, [p.strong, p.developing, p.perSet]);

  const general = { strong: toNum(strong), developing: toNum(developing) };
  const generalError = validLevels(general);
  const setErrors = Object.fromEntries(
    PHONICS_SKILL_SETS.map((s) => {
      const o = perSet[String(s.id)];
      if (!o) return [s.id, null];
      const l = { strong: toNum(o.strong) ?? general.strong, developing: toNum(o.developing) ?? general.developing };
      return [s.id, validLevels(l)];
    }),
  ) as Record<number, string | null>;
  const anyError = !!generalError || Object.values(setErrors).some(Boolean);

  const save = async () => {
    if (anyError) return;
    const ps: PhonicsSettings['perSet'] = {};
    for (const [k, v] of Object.entries(perSet)) {
      const st = toNum(v.strong);
      const dv = toNum(v.developing);
      if (st !== null || dv !== null) ps[k] = { strong: st, developing: dv };
    }
    await update({ phonics: { ...p, strong: general.strong, developing: general.developing, perSet: ps } });
    toast('Levels saved');
  };
  const clear = async () => {
    await update({ phonics: { ...p, strong: null, developing: null, perSet: {} } });
    toast('Levels cleared');
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card
        title="Your skill set levels"
        description="Optional. Choose the percent correct that you treat as strong and as developing. Below your developing level a skill set is shown as needing further instruction. These are your own levels, not standardized benchmarks or mastery criteria. Until you set them, results show scores and percentages only."
        actions={
          <>
            <Button size="sm" variant="ghost" onClick={() => void clear()}>
              Clear levels
            </Button>
            <Button size="sm" variant="primary" disabled={anyError} onClick={() => void save()} data-testid="qpa-save-levels">
              Save levels
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-4">
          <Field label="Strong at or above (%)" htmlFor={ids.s}>
            <Input id={ids.s} type="number" min={0} max={100} value={strong} onChange={(e) => setStrong(e.target.value)} placeholder="Not set" />
          </Field>
          <Field label="Developing at or above (%)" htmlFor={ids.d}>
            <Input id={ids.d} type="number" min={0} max={100} value={developing} onChange={(e) => setDeveloping(e.target.value)} placeholder="Not set" />
          </Field>
        </div>
        {generalError && (
          <p className="mt-2 text-[13px] text-danger" role="alert">
            {generalError}
          </p>
        )}
        <details className="mt-4">
          <summary className="cursor-pointer text-[13px] font-medium text-heading">Different levels for individual skill sets</summary>
          <p className="mt-1 mb-2 text-[12.5px] text-muted">Leave a box blank to use the levels above.</p>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[12px] text-muted">
                <th className="py-1 font-medium">Skill set</th>
                <th className="py-1 font-medium">Strong (%)</th>
                <th className="py-1 font-medium">Developing (%)</th>
              </tr>
            </thead>
            <tbody>
              {PHONICS_SKILL_SETS.map((s) => {
                const o = perSet[String(s.id)] ?? { strong: '', developing: '' };
                const set = (patch: Partial<typeof o>) => setPerSet({ ...perSet, [String(s.id)]: { ...o, ...patch } });
                return (
                  <tr key={s.id} className="border-t border-line align-top">
                    <td className="py-1 pr-2">
                      {s.id}. {s.name}
                      {setErrors[s.id] && <p className="text-[12px] text-danger">{setErrors[s.id]}</p>}
                    </td>
                    <td className="py-1 pr-2">
                      <Input aria-label={`Strong level for skill set ${s.id}`} className="h-8 w-20" type="number" min={0} max={100} value={o.strong} placeholder={strong || '—'} onChange={(e) => set({ strong: e.target.value })} />
                    </td>
                    <td className="py-1">
                      <Input aria-label={`Developing level for skill set ${s.id}`} className="h-8 w-20" type="number" min={0} max={100} value={o.developing} placeholder={developing || '—'} onChange={(e) => set({ developing: e.target.value })} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </details>
      </Card>
      <div className="space-y-5">
        <Card title="Assessments">
          <div className="space-y-4">
            <Field label="Default form" htmlFor={ids.f}>
              <Select id={ids.f} value={p.defaultFormId} onChange={(e) => update({ phonics: { ...p, defaultFormId: e.target.value } })}>
                {[...BUILT_IN_FORMS, ...custom].map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Item size on the student display (pixels)" htmlFor={ids.z} hint="From 32 to 160. You can also change it during an assessment.">
              <Input
                id={ids.z}
                type="number"
                className="w-32"
                min={32}
                max={160}
                defaultValue={p.fontSize}
                onBlur={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isInteger(n) && n >= 32 && n <= 160 && n !== p.fontSize) update({ phonics: { ...p, fontSize: n } });
                }}
              />
            </Field>
            <Checkbox
              checked={p.skillTrackerOffer}
              onChange={(on) => update({ phonics: { ...p, skillTrackerOffer: on } })}
              label="Offer to update the Skill Tracker after an assessment"
              description="You choose each status yourself. Statuses are never changed automatically."
            />
          </div>
        </Card>
        <Notice tone="blue">
          The Quick Phonics items are original to this application. They are an informal check of phonics skills; they are not standardized or validated against any published assessment.
        </Notice>
      </div>
    </div>
  );
}
