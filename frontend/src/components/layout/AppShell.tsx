import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AiCommandProvider } from '../ai/AiCommandProvider';
import { QuickAddModal } from '../modals/QuickAddModal';
import { useAiCommand } from '../../hooks/aiCommandContext';
import { FocusTimerProvider } from '../../hooks/FocusTimerProvider';
import { useToast } from '../../hooks/toastContext';
import { useAndroidBackButton } from '../../hooks/useAndroidBackButton';
import { useNotificationSync } from '../../hooks/useNotificationSync';
import { useDomains, usePulse } from '../../hooks/usePulseData';
import { useTheme } from '../../hooks/useTheme';
import { useSettings } from '../../hooks/useTodayData';
import type { QuickAddEntity } from '../../lib/constants';
import { getSemesterProgress, getTodayStr } from '../../lib/date';
import { getPageTitle } from '../../lib/navigation';
import type { ShellOutletContext } from '../../lib/shellContext';
import { ToastProvider } from '../ui/ToastProvider';
import { FloatingMicButton } from './FloatingMicButton';
import { MobileBottomNav } from './MobileBottomNav';
import { MobileHeader } from './MobileHeader';
import { OfflineBanner } from './OfflineBanner';
import { Sidebar } from './Sidebar';
import { TabletRail } from './TabletRail';
import { TopBar } from './TopBar';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    target.isContentEditable ||
    target.closest('[contenteditable="true"]') !== null
  );
}

function AppShellInner() {
  const { pathname } = useLocation();
  const theme = useTheme();
  const { showToast } = useToast();
  const { openCommand, cooldownRemainingSecs } = useAiCommand();
  const domainsQuery = useDomains(false);
  const { refetch: reloadDomains } = domainsQuery;
  const pulseQuery = usePulse({});
  const settingsQuery = useSettings();
  const timeZone = settingsQuery.data?.timezone ?? 'Asia/Kolkata';
  useNotificationSync(timeZone);
  useAndroidBackButton();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddEntity, setQuickAddEntity] = useState<QuickAddEntity>('task');

  const domains = useMemo(() => domainsQuery.data ?? [], [domainsQuery.data]);

  const overdueByDomain = useMemo(() => {
    const map = new Map<string, number>();
    const healthRows = pulseQuery.data?.domain_health ?? [];
    for (const row of healthRows) {
      if (row.overdue_tasks > 0) {
        map.set(row.domain_id, row.overdue_tasks);
      }
    }
    return map;
  }, [pulseQuery.data?.domain_health]);

  const todayFocusMins = useMemo(() => {
    const segments = pulseQuery.data?.time_split_today ?? [];
    return segments.reduce((sum, segment) => sum + segment.focus_mins, 0);
  }, [pulseQuery.data?.time_split_today]);

  const semesterPillText = useMemo(() => {
    const settings = settingsQuery.data;
    if (settings === undefined) return null;
    const todayStr = getTodayStr(settings.timezone);
    const progress = getSemesterProgress(
      settings.semester_start_date,
      settings.semester_exam_date,
      todayStr,
    );
    if (progress === null) return null;
    return `Week ${String(progress.currentWeek)} of ${String(progress.totalWeeks)}`;
  }, [settingsQuery.data]);

  const openQuickAdd = useCallback((initialEntity: QuickAddEntity = 'task'): void => {
    setQuickAddEntity(initialEntity);
    setQuickAddOpen(true);
  }, []);

  const notifyStub = useCallback(
    (message: string): void => {
      showToast({ message, durationMs: 2_400 });
    },
    [showToast],
  );

  const handleOpenVoice = useCallback((): void => {
    openCommand({ mode: 'voice' });
  }, [openCommand]);

  const handleOpenTextCommand = useCallback((): void => {
    openCommand({ mode: 'text' });
  }, [openCommand]);

  // Global shortcut: N opens Quick-Add when not typing in a field or dialog
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key.toLowerCase() !== 'n') return;
      if (isTypingTarget(event.target)) return;
      if (document.querySelector('[role="dialog"]') !== null) return;
      event.preventDefault();
      openQuickAdd('task');
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openQuickAdd]);

  const outletContext: ShellOutletContext = {
    themePreference: theme.themePreference,
    resolvedTheme: theme.resolvedTheme,
    accent: theme.accent,
    setThemePreference: theme.setThemePreference,
    toggleTheme: theme.toggleTheme,
    setAccent: theme.setAccent,
    openQuickAdd,
    openAiCommand: openCommand,
    notifyStub,
  };

  return (
    <FocusTimerProvider domains={domains}>
      <div className="min-h-[100dvh] w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <Sidebar
          domains={domains}
          overdueByDomain={overdueByDomain}
          isDomainsLoading={domainsQuery.isLoading}
          isDomainsError={domainsQuery.isError}
          onRetryDomains={() => {
            void reloadDomains();
          }}
          onNewDomain={() => {
            openQuickAdd('domain');
          }}
        />
        <TabletRail />

        <div className="flex min-h-[100dvh] flex-col md:ml-[64px] lg:ml-[240px]">
          <TopBar
            resolvedTheme={theme.resolvedTheme}
            todayFocusMins={todayFocusMins}
            semesterPillText={semesterPillText}
            onToggleTheme={theme.toggleTheme}
            onOpenQuickAdd={() => {
              openQuickAdd('task');
            }}
            onOpenVoice={handleOpenVoice}
            aiCooldownSecs={cooldownRemainingSecs}
          />
          <MobileHeader
            title={getPageTitle(pathname)}
            onOpenQuickAdd={() => {
              openQuickAdd('task');
            }}
          />
          <OfflineBanner />

          <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 pt-4 pb-[calc(136px+env(safe-area-inset-bottom,0px))] md:px-6 md:py-6 lg:p-8">
            <Suspense
              fallback={
                <div aria-live="polite" className="min-h-[48px] text-[13px] text-[var(--text-muted)]">
                  Loading view…
                </div>
              }
            >
              <Outlet context={outletContext} />
            </Suspense>
          </main>
        </div>

        <FloatingMicButton
          cooldownRemainingSecs={cooldownRemainingSecs}
          onTapVoice={handleOpenVoice}
          onLongPressText={handleOpenTextCommand}
        />
        <MobileBottomNav />

        <QuickAddModal
          open={quickAddOpen}
          initialEntity={quickAddEntity}
          domains={domains}
          onClose={() => {
            setQuickAddOpen(false);
          }}
        />
      </div>
    </FocusTimerProvider>
  );
}

export function AppShell() {
  return (
    <ToastProvider>
      <AiCommandProvider>
        <AppShellInner />
      </AiCommandProvider>
    </ToastProvider>
  );
}
