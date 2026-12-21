import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircle2, FileScan, ShieldCheck, Trash2, XCircle } from 'lucide-react';
import { useSettings, useUi } from '../../app/context';
import { db } from '../../lib/db';
import type { ImporterSettings as Opts } from '../../lib/types';
import { deleteAllDocuments } from '../../lib/importer/store';
import type { SelfTestResult } from '../../lib/importer/selftest';
import { Button, Card, Checkbox, Field, Input, Notice, Segmented, useFieldId } from '../../components/ui';
import { formatBytes } from '../importer/parts';

export function ImporterSettingsPanel() {
  const { settings, update } = useSettings();
  const { confirm, toast } = useUi();
  const o = settings.importer;
  const set = (patch: Partial<Opts>) => update({ importer: { ...o, ...patch } });
  const thId = useFieldId('th');
  const pgId = useFieldId('pg');
  const [th, setTh] = useState(String(o.autoAcceptConfidence));
  const [pg, setPg] = useState(String(o.maxPages));
  const docs = useLiveQuery(async () => {
    const all = await db.importDocuments.toArray();
    return { count: all.length, bytes: all.reduce((a, d) => a + (d.size || 0), 0) };
  }, []);
  const [test, setTest] = useState<{ running: boolean; step?: string; result?: SelfTestResult; error?: string }>({ running: false });

  const commitNumber = (raw: string, min: number, max: number, key: 'autoAcceptConfidence' | 'maxPages', reset: (s: string) => void) => {
    const n = Math.round(Number(raw));
    if (!Number.isFinite(n) || raw.trim() === '') return reset(String(o[key]));
    const v = Math.max(min, Math.min(max, n));
    reset(String(v));
    if (v !== o[key]) set({ [key]: v } as Partial<Opts>);
  };

  const removeDocs = async () => {
    const ok = await confirm({
      title: 'Delete stored documents?',
      tone: 'danger',
      confirmLabel: 'Delete documents',
      message: <p>All {docs?.count ?? 0} stored PDF copies will be deleted from this browser. Templates and saved results are not affected.</p>,
    });
    if (!ok) return;
    const n = await deleteAllDocuments();
    toast(`${n} document${n === 1 ? '' : 's'} deleted`);
  };

  const runTest = async () => {
    setTest({ running: true });
    try {
      const { runEngineSelfTest } = await import('../../lib/importer/selftest');
      const result = await runEngineSelfTest((s) => setTest((t) => ({ ...t, step: s })));
      setTest({ running: false, result });
    } catch (e) {
      setTest({ running: false, error: e instanceof Error ? e.message : String(e) });
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Automatic grading" description="How much the importer may decide on its own. Everything else is sent to you for review.">
        <div className="space-y-4">
          <Field
            label="Confidence needed to grade a scanned answer automatically"
            htmlFor={thId}
            hint="From 50 to 99. Answers read from scans or handwriting below this estimate are always shown for review. A higher number means more review. Templates can ask for a stricter value; the stricter one is used."
          >
            <Input id={thId} type="number" min={50} max={99} className="w-28" value={th} onChange={(e) => setTh(e.target.value)} onBlur={() => commitNumber(th, 50, 99, 'autoAcceptConfidence', setTh)} />
          </Field>
          <Checkbox
            checked={o.reviewAllOcr}
            onChange={(v) => set({ reviewAllOcr: v })}
            label="Review every answer read from a scan"
            description="Answers typed into a PDF or form can still be graded automatically. Recommended while you get used to the importer."
          />
          <Field label="Skill Tracker updates after an import">
            <Segmented
              label="Skill Tracker updates"
              value={o.skillTrackerUpdates}
              onChange={(v) => set({ skillTrackerUpdates: v })}
              options={[
                { value: 'offer', label: 'Offer to update (I choose)' },
                { value: 'off', label: 'Never ask' },
              ]}
            />
          </Field>
          <p className="text-[12.5px] text-muted">Skill status is never changed automatically from a score. When offered, nothing changes unless you pick a status.</p>
        </div>
      </Card>

      <Card title="Documents" description="Uploaded PDFs are read inside this browser. They are never sent anywhere.">
        <div className="space-y-4">
          <Checkbox
            checked={o.keepSourceDocuments}
            onChange={(v) => set({ keepSourceDocuments: v })}
            label="Keep a copy of imported PDFs by default"
            description="When off, a PDF is discarded after processing unless you tick “keep” for that document. Stored copies stay in this browser and are not included in backup files."
          />
          <Field label="Maximum pages per document" htmlFor={pgId} hint="Large documents are processed page by page. Pages after this limit are skipped with a warning (1 to 60).">
            <Input id={pgId} type="number" min={1} max={60} className="w-28" value={pg} onChange={(e) => setPg(e.target.value)} onBlur={() => commitNumber(pg, 1, 60, 'maxPages', setPg)} />
          </Field>
          <Checkbox checked={o.dateDayFirst} onChange={(v) => set({ dateDayFirst: v })} label="Read written dates as day/month/year" description="Off: 3/4/2026 is read as March 4. On: it is read as 3 April." />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line p-3">
            <div className="text-[13px]">
              <div className="font-medium text-heading">Stored documents</div>
              <div className="text-muted">{docs ? `${docs.count} file${docs.count === 1 ? '' : 's'} · ${formatBytes(docs.bytes)}` : 'Checking…'}</div>
            </div>
            <Button icon={Trash2} variant="ghost" className="hover:text-danger" disabled={!docs?.count} onClick={removeDocs}>
              Delete stored documents
            </Button>
          </div>
        </div>
      </Card>

      <Card title="Check the document engines" description="Runs a short offline test of the PDF reader and the text recognition built into this file." className="lg:col-span-2">
        <div className="space-y-3">
          <Button icon={FileScan} onClick={runTest} disabled={test.running}>
            {test.running ? `Testing… ${test.step ?? ''}` : 'Test document engines'}
          </Button>
          {test.error && <Notice tone="red">{test.error}</Notice>}
          {test.result && (
            <>
              <Notice tone={test.result.ok ? 'sage' : 'red'} icon={test.result.ok ? CheckCircle2 : XCircle}>
                {test.result.ok ? 'All checks passed. The importer can read PDFs and scans in this browser.' : 'A check failed. The importer may not work in this browser; try the latest Chrome or Edge.'}
              </Notice>
              <ul className="space-y-1 text-[13px]">
                {test.result.steps.map((s) => (
                  <li key={s.name} className="flex items-start gap-2">
                    {s.ok ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-sage-ink" aria-hidden /> : <XCircle size={15} className="mt-0.5 shrink-0 text-danger" aria-hidden />}
                    <span>
                      <span className="font-medium text-heading">{s.name}</span> <span className="text-muted">({s.ms} ms)</span> — {s.detail}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </Card>

      <div className="lg:col-span-2">
        <Notice tone="blue" icon={ShieldCheck}>
          Handwriting recognition is an estimate and is not always right. The importer flags answers it is unsure of and never saves a result until you have reviewed it.
        </Notice>
      </div>
    </div>
  );
}
