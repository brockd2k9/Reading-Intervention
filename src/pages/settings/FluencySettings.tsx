import { useState } from 'react';
import { useSettings } from '../../app/context';
import { Card, Checkbox, Field, Input, Notice, Select, useFieldId } from '../../components/ui';
import { DEFAULT_RULES, ERROR_HELP, ERROR_LABELS, RULE_PRESETS, normalizeRules } from '../../lib/fluency/scoring';
import { DURATION_PRESETS, MAX_DURATION, MIN_DURATION, validDuration } from '../../lib/fluency/timer';
import { ERROR_TYPES, type ScoringRules } from '../../lib/fluency/types';

export function FluencySettingsPanel() {
  const { settings, update } = useSettings();
  const f = settings.fluency;
  const setRules = (r: ScoringRules) => update({ fluency: { ...f, rules: normalizeRules(r) } });
  const ids = { p: useFieldId('fp'), d: useFieldId('fd'), s: useFieldId('fs') };
  const [dur, setDur] = useState(String(f.defaultSeconds));
  const presetName = RULE_PRESETS.find((p) => JSON.stringify(p.counted) === JSON.stringify(f.rules.counted) && p.countSelfCorrections === f.rules.countSelfCorrections)?.name ?? '';
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Scoring rules" description="Which marks count as errors when WCPM and accuracy are calculated. Every mark is still recorded. Each saved result keeps the rules it was scored with; changing the rules does not change earlier results.">
        <div className="space-y-4">
          <Field label="Start from a preset" htmlFor={ids.p}>
            <Select
              id={ids.p}
              value={presetName}
              onChange={(e) => {
                const p = RULE_PRESETS.find((x) => x.name === e.target.value);
                if (p) setRules(p);
              }}
            >
              <option value="">Custom rules</option>
              {RULE_PRESETS.map((p) => (
                <option key={p.name}>{p.name}</option>
              ))}
            </Select>
          </Field>
          <fieldset className="space-y-2" data-testid="rule-checkboxes">
            <legend className="label">Count as errors</legend>
            {ERROR_TYPES.map((t) => (
              <Checkbox
                key={t}
                checked={f.rules.counted[t]}
                onChange={(on) => setRules({ ...f.rules, name: 'Custom rules', counted: { ...f.rules.counted, [t]: on } })}
                label={ERROR_LABELS[t]}
                description={ERROR_HELP[t]}
              />
            ))}
            <Checkbox checked={f.rules.countSelfCorrections} onChange={(on) => setRules({ ...f.rules, name: 'Custom rules', countSelfCorrections: on })} label="Self-corrections" description="Most fluency scoring does not count a word the student corrected on their own." />
          </fieldset>
          {JSON.stringify(f.rules) !== JSON.stringify(DEFAULT_RULES) && (
            <Notice tone="blue">
              Current rules: {f.rules.name}. Use the same rules for a student over time so results stay comparable.
            </Notice>
          )}
        </div>
      </Card>
      <Card title="Reading screen">
        <div className="space-y-4">
          <Field label="Default timed reading length (seconds)" htmlFor={ids.d} hint={`Presets: ${DURATION_PRESETS.join(', ')}. Any length from ${MIN_DURATION} to ${MAX_DURATION} seconds.`}>
            <Input
              id={ids.d}
              type="number"
              className="w-32"
              min={MIN_DURATION}
              max={MAX_DURATION}
              value={dur}
              onChange={(e) => setDur(e.target.value)}
              onBlur={() => {
                const n = Math.round(Number(dur));
                if (validDuration(n)) update({ fluency: { ...f, defaultSeconds: n } });
                else setDur(String(f.defaultSeconds));
              }}
            />
          </Field>
          <Field label="Passage text size" htmlFor={ids.s} hint="The size passages open at; you can change it on any reading screen.">
            <Select id={ids.s} value={String(f.fontSize)} onChange={(e) => update({ fluency: { ...f, fontSize: Number(e.target.value) } })}>
              {[18, 20, 22, 24, 28, 32, 36].map((n) => (
                <option key={n} value={n}>
                  {n} px
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Card>
    </div>
  );
}
