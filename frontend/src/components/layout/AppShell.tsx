import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useDomains, usePulse } from '../../hooks/usePulseData';
import { useTheme } from '../../hooks/useTheme';
import { getPageTitle } from '../../lib/navigation';
import type { ShellOutletContext } from '../../lib/shellContext';
import { FloatingMicButton } from './FloatingMicButton';
import { MobileBottomNav } from './MobileBottomNav';
import { MobileHeader } from './MobileHeader';
import { Sidebar } from './Sidebar';
import { TabletRail } from './TabletRail';
import { TopBar } from './TopBar';

export function AppShell() {
  const { pathname } = useLocation();
  const theme = useTheme();
  const domainsQuery = useDomains(false);
  const { refetch: reloadDomains } = domainsQuery;
  const pulseQuery = usePulse({});
  const [notice, setNotice] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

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

  const notifyStub = useCallback((message: string): void => {
    setNotice(message);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setNotice(null);
      timerRef.current = null;
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleAddStub = useCallback((): void => {
    notifyStub('Quick-Add is a shell stub in this scaffold.');
  }, [notifyStub]);

  const handleMicStub = useCallback((): void => {
    notifyStub('Voice capture is a shell stub in this scaffold.');
  }, [notifyStub]);

  const handleNewDomainStub = useCallback((): void => {
    notifyStub('Domain creation arrives in the next phase.');
  }, [notifyStub]);

  const outletContext: ShellOutletContext = {
    themePreference: theme.themePreference,
    resolvedTheme: theme.resolvedTheme,
    accent: theme.accent,
    setThemePreference: theme.setThemePreference,
    toggleTheme: theme.toggleTheme,
    setAccent: theme.setAccent,
    notifyStub,
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar
        domains={domainsQuery.data ?? []}
        overdueByDomain={overdueByDomain}
        isDomainsLoading={domainsQuery.isLoading}
        isDomainsError={domainsQuery.isError}
        onRetryDomains={() => {
          void reloadDomains();
        }}
        onNewDomainStub={handleNewDomainStub}
      />
      <TabletRail />

      <div className="flex min-h-[100dvh] flex-col md:ml-[64px] lg:ml-[240px]">
        <TopBar
          resolvedTheme={theme.resolvedTheme}
          todayFocusMins={todayFocusMins}
          onToggleTheme={theme.toggleTheme}
          onAddStub={handleAddStub}
          onMicStub={handleMicStub}
        />
        <MobileHeader title={getPageTitle(pathname)} onAddStub={handleAddStub} />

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

      <FloatingMicButton onMicStub={handleMicStub} />
      <MobileBottomNav />

      {notice !== null ? (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-4 right-4 z-40 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-3 text-[13px] leading-[18px] text-[var(--text-primary)] md:left-auto md:right-6 md:bottom-6 md:max-w-[360px]"
          style={{
            bottom: 'calc(132px + env(safe-area-inset-bottom, 0px))',
            boxShadow: 'var(--shadow-toast)',
          }}
        >
          {notice}
        </div>
      ) : null}
    </div>
  );
}
