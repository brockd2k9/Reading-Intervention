import { useEffect, useState } from 'react';
import { db } from '../../lib/db';
import type { PhonicsDraft } from '../../lib/phonics/types';
import { StudentStage } from './Session';

/**
 * Student display in its own window (for a second screen). It shows only the current material and
 * follows the teacher's screen by reading the saved draft a few times a second; nothing here can
 * change the assessment.
 */
export function PresentWindow({ id }: { id: string }) {
  const [d, setD] = useState<PhonicsDraft | null | undefined>(undefined);
  useEffect(() => {
    document.title = 'Student display';
    let alive = true;
    const read = async () => {
      const x = await db.phonicsDrafts.get(id);
      if (alive) setD((prev) => (prev && x && prev.updatedAt === x.updatedAt && JSON.stringify(prev.display) === JSON.stringify(x.display) ? prev : (x ?? null)));
    };
    void read();
    const t = window.setInterval(() => void read(), 300);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [id]);
  const task = d?.form.tasks.find((t) => t.id === d.display.taskId);
  return (
    <div className="flex h-screen flex-col bg-[#FCFBF8] text-[#1F2A33]" data-testid="qpa-present">
      {d === null ? (
        <p className="m-auto text-[18px] text-[#6B757D]">This assessment has finished. You can close this window.</p>
      ) : d ? (
        <StudentStage d={d} task={task} size={d.display.fontSize || 72} />
      ) : null}
    </div>
  );
}
