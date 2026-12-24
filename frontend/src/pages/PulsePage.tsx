import { AlertCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import type { PulseScopeParams } from '../api/queryKeys';
import { ConsistencyGrid } from '../components/pulse/ConsistencyGrid';
import { DomainHealthGrid } from '../components/pulse/DomainHealthGrid';
import { HorizonMilestoneBars } from '../components/pulse/HorizonMilestoneBars';
import { MomentumStrip } from '../components/pulse/MomentumStrip';
import { TimeSplitBar } from '../components/pulse/TimeSplitBar';
import { WidgetError } from '../components/pulse/WidgetError';
import { useAllDomainTrackers, useDomains, usePulse } from '../hooks/usePulseData';
import { useSlowServerNotice } from '../hooks/useSlowServerNotice';
import type { ShellOutletContext } from '../lib/shellContext';

function parseConsistencyScope(value: string): PulseScopeParams {
  if (value.startsWith('domain:')) {
    return { consistency_domain_id: value.slice('domain:'.length) };
  }
  if (value.startsWith('tracker:')) {
    return { consistency_tracker_id: value.slice('tracker:'.length) };
  }
  return {};
}

export default function PulsePage() {
  const { notifyStub } = useOutletContext<ShellOutletContext>();
  const [attentionFirst, setAttentionFirst] = useState(false);
  const [blindSpotFilterActive, setBlindSpotFilterActive] = useState(false);
  const [scopeValue, setScopeValue] = useState('all');

  const scope = useMemo(() => parseConsistencyScope(scopeValue), [scopeValue]);
  const pulseQuery = usePulse(scope);
  const { refetch: reloadPulse } = pulseQuery;
  const domainsQuery = useDomains(false);
  const activeDomains = domainsQuery.data ?? [];
  const trackersQuery = useAllDomainTrackers(activeDomains);
  const isSlowServer = useSlowServerNotice();

  const pulse = pulseQuery.data;
  const blindSpots = pulse?.momentum.blind_spot_count ?? 0;

  const isFreshInstall =
    pulse !== undefined &&
    pulse.momentum.focus_mins_this_week === 0 &&
    pulse.momentum.focus_mins_prev_week === 0 &&
    pulse.momentum.tasks_done_this_week === 0 &&
    pulse.momentum.tasks_planned_this_week === 0 &&
    pulse.horizons.length === 0 &&
    pulse.time_split_week.length === 0 &&
    pulse.consistency_30d.every((day) => !day.is_active);

  const handleToggleBlindSpots = (): void => {
    setBlindSpotFilterActive((prev) => !prev);
  };

  const handleClearBlindSpots = (): void => {
    setBlindSpotFilterActive(false);
  };

  const handleNewDomainStub = (): void => {
    notifyStub('Domain creation arrives in the next phase.');
  };

  const handleAddGoalStub = (): void => {
    notifyStub('Goal creation arrives in the next phase.');
  };

  return (
    <section className="flex flex-col gap-6">
      <h1 className="hidden text-[20px] leading-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] md:block">
        Pulse
      </h1>

      {isSlowServer ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 py-2 text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]"
        >
          Waking up server…
        </div>
      ) : null}

      {pulseQuery.isError && pulse === undefined ? (
        <WidgetError
          message={pulseQuery.error.message}
          onRetry={() => {
            void reloadPulse();
          }}
        />
      ) : (
        <>
          <MomentumStrip
            momentum={pulse?.momentum}
            isLoading={pulseQuery.isLoading}
            blindSpotFilterActive={blindSpotFilterActive}
            onToggleBlindSpotFilter={handleToggleBlindSpots}
          />

          {isFreshInstall ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[var(--border-hairline)] py-3">
              <p className="text-[13px] leading-[18px] text-[var(--text-secondary)]">
                Your Pulse fills in as you log time, tasks, and check-ins.
              </p>
              <Link
                to="/today"
                className="hover-surface-border-focus inline-flex min-h-[44px] shrink-0 items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)]"
              >
                Open Today
              </Link>
            </div>
          ) : null}

          {blindSpots > 0 && !blindSpotFilterActive ? (
            <button
              type="button"
              onClick={handleToggleBlindSpots}
              className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 rounded-[8px] border px-4 py-3 text-left md:hidden"
              style={{
                borderColor: 'var(--status-ignored)',
                backgroundColor: 'var(--status-ignored-soft)',
                color: 'var(--status-ignored-text)',
              }}
            >
              <span className="flex min-w-0 items-center gap-2 text-[13px] leading-[18px] font-medium">
                <AlertCircle size={15} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {String(blindSpots)} {blindSpots === 1 ? 'domain' : 'domains'} quiet 4+ days
                </span>
              </span>
              <span className="shrink-0 whitespace-nowrap text-[12px] leading-[16px] font-medium underline underline-offset-2">
                View
              </span>
            </button>
          ) : null}

          {pulse !== undefined ? (
            <>
              <DomainHealthGrid
                domains={pulse.domain_health}
                attentionFirst={attentionFirst}
                blindSpotFilterActive={blindSpotFilterActive}
                onToggleAttentionFirst={() => {
                  setAttentionFirst((prev) => !prev);
                }}
                onClearBlindSpotFilter={handleClearBlindSpots}
                onNewDomainStub={handleNewDomainStub}
              />

              <TimeSplitBar
                todaySegments={pulse.time_split_today}
                weekSegments={pulse.time_split_week}
              />

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <ConsistencyGrid
                  days={pulse.consistency_30d}
                  domains={activeDomains}
                  trackerOptions={trackersQuery.options}
                  scopeValue={scopeValue}
                  isUpdating={pulseQuery.isFetching && pulseQuery.isPlaceholderData}
                  onScopeChange={setScopeValue}
                />

                <HorizonMilestoneBars
                  horizons={pulse.horizons}
                  onAddGoalStub={handleAddGoalStub}
                />
              </div>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
