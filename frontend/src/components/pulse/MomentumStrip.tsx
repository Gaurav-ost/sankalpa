import { useCountUp } from '../../hooks/useCountUp';
import { formatFocusDelta, formatHours } from '../../lib/format';
import type { PulseResponse } from '../../types/api';

interface MomentumStripProps {
  readonly momentum: PulseResponse['momentum'] | undefined;
  readonly isLoading: boolean;
  readonly blindSpotFilterActive: boolean;
  readonly onToggleBlindSpotFilter: () => void;
}

function CornerArcs({ color }: { readonly color: string }) {
  return (
    <svg
      viewBox="0 0 96 96"
      aria-hidden="true"
      className="pointer-events-none absolute -top-2 -right-2 h-[84px] w-[84px]"
    >
      <circle cx="96" cy="0" r="32" fill="none" stroke={color} strokeOpacity="0.09" strokeWidth="1" />
      <circle cx="96" cy="0" r="52" fill="none" stroke={color} strokeOpacity="0.075" strokeWidth="1" />
      <circle cx="96" cy="0" r="72" fill="none" stroke={color} strokeOpacity="0.06" strokeWidth="1" />
    </svg>
  );
}

export function MomentumStrip({
  momentum,
  isLoading,
  blindSpotFilterActive,
  onToggleBlindSpotFilter,
}: MomentumStripProps) {
  const focusThisWeek = momentum?.focus_mins_this_week ?? 0;
  const focusPrevWeek = momentum?.focus_mins_prev_week ?? 0;
  const tasksDone = momentum?.tasks_done_this_week ?? 0;
  const tasksPlanned = momentum?.tasks_planned_this_week ?? 0;
  const blindSpots = momentum?.blind_spot_count ?? 0;

  const animatedFocusMins = useCountUp(focusThisWeek);
  const animatedTasksDone = useCountUp(tasksDone);
  const animatedBlindSpots = useCountUp(blindSpots);

  if (isLoading && momentum === undefined) {
    return (
      <div className="grid grid-cols-3 gap-3 md:gap-4" aria-busy="true" aria-label="Loading momentum metrics">
        {['Focus This Week', 'Tasks Done', 'Blind Spots'].map((label) => (
          <div
            key={label}
            className="editorial-card flex min-w-0 flex-col gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3 md:p-4"
          >
            <span className="text-[12px] leading-[16px] text-[var(--text-secondary)]">{label}</span>
            <div className="momentum-shimmer h-[24px] w-16 rounded-[4px] md:h-[32px] md:w-20" />
            <div className="momentum-shimmer h-[12px] w-full max-w-[112px] rounded-[4px]" />
          </div>
        ))}
      </div>
    );
  }

  const isFocusEmpty = focusThisWeek === 0 && focusPrevWeek === 0;
  const focusDelta = formatFocusDelta(focusThisWeek, focusPrevWeek);
  const deltaColor =
    focusDelta.direction === 'up'
      ? 'var(--status-growing-text)'
      : focusDelta.direction === 'down'
        ? 'var(--status-ignored-text)'
        : 'var(--text-secondary)';

  const isTasksEmpty = tasksDone === 0 && tasksPlanned === 0;
  const taskPercent = tasksPlanned > 0 ? Math.min(100, (tasksDone / tasksPlanned) * 100) : 0;

  const blindSpotCaption =
    blindSpots === 0
      ? 'All domains active'
      : `${String(blindSpots)} ${blindSpots === 1 ? 'domain' : 'domains'} quiet 4+ days`;

  return (
    <div className="grid grid-cols-3 gap-3 md:gap-4">
      <div className="editorial-card editorial-card-lift stagger-enter stagger-1 relative flex min-w-0 flex-col justify-between gap-1.5 overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3 md:p-4">
        <CornerArcs color="var(--accent)" />
        <span className="relative z-10 text-[11px] leading-[14px] font-medium text-[var(--text-secondary)] sm:text-[12px] sm:leading-[16px]">
          Focus This Week
        </span>
        <span className="tnum relative z-10 text-[18px] leading-[24px] font-medium tracking-[-0.02em] text-[var(--text-primary)] sm:text-[24px] sm:leading-[32px]">
          {formatHours(Math.round(animatedFocusMins))}
        </span>
        {isFocusEmpty ? (
          <span className="relative z-10 text-[11px] leading-[15px] text-[var(--text-secondary)] sm:text-[12px] sm:leading-[16px]">
            <span className="sr-only">{`${formatHours(focusThisWeek)} `}</span>— Log your first session
          </span>
        ) : (
          <span
            className="tnum relative z-10 text-[11px] leading-[15px] font-medium sm:text-[12px] sm:leading-[16px]"
            style={{ color: deltaColor }}
          >
            {focusDelta.text}
          </span>
        )}
      </div>

      <div className="editorial-card editorial-card-lift stagger-enter stagger-2 relative flex min-w-0 flex-col justify-between gap-1.5 overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3 md:p-4">
        <CornerArcs color="var(--accent)" />
        <span className="relative z-10 text-[11px] leading-[14px] font-medium text-[var(--text-secondary)] sm:text-[12px] sm:leading-[16px]">
          Tasks Done
        </span>
        <span className="tnum relative z-10 whitespace-nowrap text-[18px] leading-[24px] font-medium tracking-[-0.02em] text-[var(--text-primary)] sm:text-[24px] sm:leading-[32px]">
          {String(Math.round(animatedTasksDone))} / {String(tasksPlanned)}
        </span>
        <div className="relative z-10 flex flex-col gap-1.5">
          <div
            className="h-[4px] w-full overflow-hidden rounded-full bg-[var(--bg-recessed)]"
            role="progressbar"
            aria-label="Weekly tasks completed"
            aria-valuemin={0}
            aria-valuemax={Math.max(1, tasksPlanned)}
            aria-valuenow={tasksDone}
          >
            <div
              className="progress-fill-grow h-full rounded-full bg-[var(--accent)] transition-[width] duration-[150ms] ease-[var(--ease-crisp)]"
              style={{ width: `${String(taskPercent)}%` }}
            />
          </div>
          {isTasksEmpty ? (
            <span className="text-[11px] leading-[15px] text-[var(--text-secondary)] sm:text-[12px] sm:leading-[16px]">
              <span className="sr-only">0 / 0 </span>— No tasks planned
            </span>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        onClick={onToggleBlindSpotFilter}
        aria-pressed={blindSpotFilterActive}
        title="Filter domain health to blind spots"
        className="editorial-card editorial-card-lift tactile-press stagger-enter stagger-3 relative flex min-h-[44px] min-w-0 cursor-pointer flex-col justify-between gap-1.5 overflow-hidden rounded-[8px] border bg-[var(--bg-panel)] p-3 text-left md:p-4"
        style={{
          borderColor: blindSpotFilterActive ? 'var(--status-ignored)' : 'var(--border-hairline)',
          backgroundColor: blindSpotFilterActive ? 'var(--status-ignored-soft)' : 'var(--bg-panel)',
        }}
      >
        <CornerArcs color={blindSpots > 0 ? 'var(--status-ignored)' : 'var(--accent)'} />
        <span className="relative z-10 text-[11px] leading-[14px] font-medium text-[var(--text-secondary)] sm:text-[12px] sm:leading-[16px]">
          Blind Spots
        </span>
        <span
          className="tnum relative z-10 text-[18px] leading-[24px] font-medium tracking-[-0.02em] sm:text-[24px] sm:leading-[32px]"
          style={{ color: blindSpots > 0 ? 'var(--status-ignored-text)' : 'var(--text-primary)' }}
        >
          {String(Math.round(animatedBlindSpots))}
        </span>
        <span className="relative z-10 text-[11px] leading-[15px] text-[var(--text-secondary)] sm:text-[12px] sm:leading-[16px]">
          {blindSpotCaption}
        </span>
      </button>
    </div>
  );
}
