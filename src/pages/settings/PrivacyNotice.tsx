import { SpellCheck2, BookOpenText, CloudOff, Database, FileScan, HardDriveDownload, ShieldCheck, UserCheck, WifiOff } from 'lucide-react';
import { Card } from '../../components/ui';

export function PrivacyNotice() {
  const items = [
    {
      icon: Database,
      title: 'Stored only on this computer',
      text: 'All records are saved in your web browser\'s local storage on this computer. There is no account, cloud service or remote database.',
    },
    {
      icon: WifiOff,
      title: 'No internet connection used',
      text: 'The application makes no network requests. It contains no analytics, advertising, tracking scripts or third-party services, and it works fully offline. External links you add to Resources open only when you click them.',
    },
    {
      icon: CloudOff,
      title: 'Nothing is transmitted',
      text: 'Student information is never sent over the internet by this application. Backups and CSV files are saved only where you choose to save them.',
    },
    {
      icon: FileScan,
      title: 'Imported documents are read on this computer',
      text: 'The Assessment Importer reads PDFs and scans inside this browser using built-in components. Nothing is uploaded or sent to a recognition service. An uploaded PDF is discarded after processing unless you choose to keep a copy; kept copies stay in this browser, are not included in backups, and can be deleted in Settings > Assessment Importer.',
    },
    {
      icon: BookOpenText,
      title: 'Fluency passages and readings stay local',
      text: 'The passage library is built into the application; nothing is downloaded. Fluency assessments, practice readings, custom passages, favorites and assignments are stored in this browser and included in backups. Readings are timed on this computer; no audio is recorded. Passage files you import (TXT or PDF) are read here and are not kept.',
    },
    {
      icon: SpellCheck2,
      title: 'Quick Phonics assessments stay local',
      text: 'The Quick Phonics items are built into the application. Assessments, unfinished drafts, item responses, notes, your own item sets and saved assessment choices are stored in this browser and included in backups. The student display window is opened from this file and reads from the same browser storage; nothing is sent anywhere, and no audio is recorded.',
    },
    {
      icon: HardDriveDownload,
      title: 'You are responsible for backups',
      text: 'Clearing browser data, resetting the browser profile or replacing the computer can erase stored records. Download backups regularly and store them securely.',
    },
    {
      icon: UserCheck,
      title: 'Collect only what you need',
      text: 'Only a first name and grade are required. Avoid entering sensitive details (such as medical, disability, family or disciplinary information) unless your school requires it.',
    },
    {
      icon: ShieldCheck,
      title: 'Follow your school\'s policies',
      text: 'This application does not claim FERPA certification or automatic compliance with any privacy law. Before using it with student information, follow your school or district\'s data-handling and software-approval policies. Protect your computer with a password, and store backup files only in approved locations.',
    },
  ];
  return (
    <Card title="Privacy notice" description="How Reading Intervention Manager handles information.">
      <div className="grid gap-5 md:grid-cols-2">
        {items.map((it) => (
          <div key={it.title} className="flex gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-sage-soft text-sage-ink">
              <it.icon size={16} aria-hidden />
            </span>
            <div>
              <p className="font-medium text-heading">{it.title}</p>
              <p className="mt-0.5 text-[13.5px] text-soft">{it.text}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-6 border-t border-line pt-4 text-[12.5px] text-muted">
        Shared computers: anyone who can use this browser profile on this computer can open the application and see its records. Use a personal, password-protected account.
      </p>
    </Card>
  );
}
