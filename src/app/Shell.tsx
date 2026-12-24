import { useEffect, useState, type ReactNode } from 'react';
import {
  BookOpenCheck,
  BookOpenText,
  CalendarCheck2,
  CircleHelp,
  ClipboardList,
  FileText,
  FolderOpen,
  LayoutDashboard,
  ListChecks,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShieldCheck,
  Target,
  Users,
  UsersRound,
  X,
  CloudOff,
  Check,
  HardDriveDownload,
  FlaskConical,
  FileScan,
  SpellCheck2,
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSettings, useNow } from './context';
import { getLastSavedAt, onSaved, db } from '../lib/db';
import { relativeTime, daysBetween, todayISO } from '../lib/dates';
import { cx } from '../components/ui';

export const NAV = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, href: '#/dashboard' },
  { key: 'students', label: 'Students', icon: Users, href: '#/students' },
  { key: 'assessments', label: 'Assessments', icon: ClipboardList, href: '#/assessments' },
  { key: 'phonics', label: 'Quick Phonics', icon: SpellCheck2, href: '#/phonics' },
  { key: 'importer', label: 'Assessment Importer', icon: FileScan, href: '#/importer' },
  { key: 'fluency', label: 'Fluency', icon: BookOpenText, href: '#/fluency' },
  { key: 'skills', label: 'Skill Tracker', icon: ListChecks, href: '#/skills' },
  { key: 'plans', label: 'Intervention Plans', icon: Target, href: '#/plans' },
  { key: 'sessions', label: 'Session Logs', icon: CalendarCheck2, href: '#/sessions' },
  { key: 'groups', label: 'Reading Groups', icon: UsersRound, href: '#/groups' },
  { key: 'reports', label: 'Reports', icon: FileText, href: '#/reports' },
  { key: 'resources', label: 'Resources', icon: FolderOpen, href: '#/resources' },
  { key: 'settings', label: 'Settings', icon: Settings, href: '#/settings' },
] as const;

function useIsNarrow(query = '(max-width: 1023px)') {
  const [narrow, setNarrow] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setNarrow(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return narrow;
}

export function Shell({ active, children }: { active: string; children: ReactNode }) {
  const { settings, update } = useSettings();
  const narrow = useIsNarrow();
  const [mobileOpen, setMobileOpen] = useState(false);
  const collapsed = !narrow && settings.sidebarCollapsed;

  useEffect(() => setMobileOpen(false), [active]);

  const item = (isActive: boolean) =>
    cx(
      'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-medium transition-colors',
      collapsed && 'justify-center px-0',
      isActive ? 'bg-sidebar-active text-sidebar-active-fg' : 'text-sidebar-fg hover:bg-sidebar-hover hover:text-sidebar-heading',
    );
  const small = cx(
    'flex items-center gap-3 rounded-xl px-3.5 py-2 text-[13px] text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-heading',
    collapsed && 'justify-center px-0',
  );

  const sidebar = (
    <aside
      className={cx(
        'flex h-full flex-col border-r border-sidebar-border bg-sidebar text-sidebar-fg no-print',
        collapsed ? 'w-[76px]' : 'w-[264px]',
        'transition-[width] duration-150',
      )}
      aria-label="Main navigation"
    >
      <div className={cx('px-3 pt-4 pb-4', collapsed && 'px-2')}>
        <div className={cx('flex items-center gap-3 rounded-2xl border border-sidebar-border bg-sidebar-card px-3 py-3 shadow-[0_1px_3px_rgba(20,20,50,0.05)]', collapsed && 'justify-center px-0')}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-sidebar-border bg-sidebar text-primary">
            <BookOpenCheck size={19} aria-hidden />
          </span>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <p className="text-[10px] font-semibold tracking-[0.11em] whitespace-nowrap text-sidebar-muted uppercase">Reading Intervention</p>
              <p className="text-[16px] font-semibold text-sidebar-heading">Manager</p>
            </div>
          )}
          {narrow && (
            <button type="button" aria-label="Close menu" className="ml-auto rounded p-1 text-sidebar-fg hover:bg-sidebar-hover" onClick={() => setMobileOpen(false)}>
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 scroll-thin">
        <ul className="space-y-1">
          {NAV.map((n) => {
            const isActive = active === n.key;
            return (
              <li key={n.key}>
                <a href={n.href} aria-current={isActive ? 'page' : undefined} title={collapsed ? n.label : undefined} className={item(isActive)}>
                  <n.icon size={18} aria-hidden />
                  {!collapsed && <span className="truncate">{n.label}</span>}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="space-y-2 px-3 pt-3 pb-3">
        {!collapsed && (
          <a
            href="#/settings?tab=general"
            className="block rounded-2xl border border-sidebar-border bg-sidebar-card px-4 py-3 shadow-[0_1px_3px_rgba(20,20,50,0.05)] transition-colors hover:border-primary/40"
            title="Change your name, school and academic year in Settings"
          >
            <p className="text-[10.5px] font-semibold tracking-[0.16em] text-sidebar-muted uppercase">Active workspace</p>
            <p className="truncate text-[14px] font-semibold text-sidebar-heading">{settings.teacherName || 'My workspace'}</p>
            <p className="truncate text-[12px] text-sidebar-muted">
              {[settings.organization, settings.academicYear].filter(Boolean).join(' · ') || 'Saved on this computer'}
            </p>
          </a>
        )}
        <div className="border-t border-sidebar-border pt-2">
          <a href="#/help" title={collapsed ? 'Help' : undefined} aria-current={active === 'help' ? 'page' : undefined} className={cx(small, active === 'help' && 'bg-sidebar-active text-sidebar-active-fg')}>
            <CircleHelp size={17} aria-hidden />
            {!collapsed && 'Help & guide'}
          </a>
          <a href="#/settings?tab=privacy" title={collapsed ? 'Privacy' : undefined} className={small}>
            <ShieldCheck size={17} aria-hidden />
            {!collapsed && 'Privacy & data'}
          </a>
          {!narrow && (
            <button
              type="button"
              onClick={() => update({ sidebarCollapsed: !settings.sidebarCollapsed })}
              className={cx(small, 'w-full')}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : undefined}
            >
              {collapsed ? <PanelLeftOpen size={17} aria-hidden /> : <PanelLeftClose size={17} aria-hidden />}
              {!collapsed && 'Collapse sidebar'}
            </button>
          )}
        </div>
      </div>
    </aside>
  );

  return (
    <div className="app-shell flex h-screen overflow-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      {!narrow && sidebar}
      {narrow && mobileOpen && (
        <div className="fixed inset-0 z-40 flex no-print">
          <div className="h-full">{sidebar}</div>
          <button type="button" aria-label="Close menu" className="flex-1 bg-black/40" onClick={() => setMobileOpen(false)} />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onMenu={narrow ? () => setMobileOpen(true) : undefined} />
        <main id="main" className="app-main flex-1 overflow-y-auto scroll-thin" tabIndex={-1}>
          <div className="mx-auto w-full max-w-[1280px] px-5 py-6 sm:px-9 sm:py-8">{children}</div>
        </main>
      </div>
    </div>
  );
}

function TopBar({ onMenu }: { onMenu?: () => void }) {
  const { settings } = useSettings();
  const now = useNow(20_000);
  const [savedAt, setSavedAt] = useState(getLastSavedAt());
  const [flash, setFlash] = useState(false);
  useEffect(
    () =>
      onSaved(() => {
        setSavedAt(getLastSavedAt());
        setFlash(true);
        window.setTimeout(() => setFlash(false), 1500);
      }),
    [],
  );
  const lastBackup = useLiveQuery(async () => (await db.meta.get('lastBackupAt'))?.value as string | undefined, []);
  const sampleCount = useLiveQuery(() => db.students.filter((s) => s.isSample === true).count(), []);
  const recordCount = useLiveQuery(() => db.students.count(), []);
  const backupDue =
    !!recordCount && (!lastBackup || daysBetween(lastBackup.slice(0, 10), todayISO()) >= settings.backupReminderDays);

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-4 sm:px-6 no-print">
      {onMenu && (
        <button type="button" aria-label="Open menu" onClick={onMenu} className="rounded-md p-1.5 text-soft hover:bg-surface-3">
          <Menu size={20} />
        </button>
      )}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {!!sampleCount && (
          <a
            href="#/settings?tab=data"
            className="hidden items-center gap-1.5 rounded-full bg-amber-soft px-3 py-1 text-[12.5px] font-medium text-amber-ink sm:inline-flex"
            title="Sample records are fictional. Remove them in Settings > Data."
          >
            <FlaskConical size={14} aria-hidden />
            Sample data is loaded ({sampleCount} fictional students)
          </a>
        )}
      </div>
      <div className="flex items-center gap-2 text-[12.5px]">
        {backupDue && (
          <a
            href="#/settings?tab=data"
            className="inline-flex items-center gap-1.5 rounded-full border border-amber/40 px-3 py-1 font-medium text-amber-ink hover:bg-amber-soft"
            title="Download a backup file to keep your records safe"
          >
            <HardDriveDownload size={14} aria-hidden />
            <span className="hidden sm:inline">{lastBackup ? `Last backup ${relativeTime(lastBackup, now)}` : 'No backup yet'}</span>
            <span className="sm:hidden">Backup</span>
          </a>
        )}
        <span className="hidden items-center gap-1.5 text-muted md:inline-flex" role="status" aria-live="polite">
          {flash ? <Check size={14} className="text-sage" aria-hidden /> : <CloudOff size={14} aria-hidden />}
          {savedAt ? `Saved on this computer ${relativeTime(savedAt, now)}` : 'Stored on this computer'}
        </span>
        <QuickAdd />
      </div>
    </header>
  );
}

function QuickAdd() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
      if (e instanceof MouseEvent && (e.target as HTMLElement).closest('[data-quickadd]')) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  const items = [
    { label: 'Add student', href: '#/students?new=1' },
    { label: 'Record assessment', href: '#/assessments/new' },
    { label: 'Start fluency assessment', href: '#/fluency/assess' },
    { label: 'Log session', href: '#/sessions?new=1' },
    { label: 'Create intervention plan', href: '#/plans/new' },
    { label: 'Generate report', href: '#/reports' },
  ];
  return (
    <div className="relative" data-quickadd>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-[13px] font-medium text-primary-fg hover:bg-primary-hover"
      >
        <Plus size={15} aria-hidden /> New
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-1.5 w-56 rounded-md border border-line bg-surface py-1 shadow-[0_8px_28px_rgba(15,23,32,0.14)]">
          {items.map((it) => (
            <a key={it.href} role="menuitem" href={it.href} onClick={() => setOpen(false)} className="block px-3.5 py-2 text-[13.5px] text-ink hover:bg-surface-2">
              {it.label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
