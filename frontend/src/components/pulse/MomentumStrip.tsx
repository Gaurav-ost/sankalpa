import { formatFocusDelta, formatHours } from '../../lib/format';
import type { PulseResponse } from '../../types/api';

interface MomentumStripProps {
  readonly momentum: PulseResponse['momentum'] | undefined;
  readonly isLoading: boolean;
  readonly blindSpotFilterActive: boolean;
  readonly onToggleBlindSpotFilter: () => void;
}

export function MomentumStrip({
  momentum,
  isLoading,
  blindSpotFilterActive,
  onToggleBlindSpotFilter,
}: MomentumStripProps) {
  if (isLoading && momentum === undefined) {
    return (
      <div className="grid grid-cols-3 gap-3 md:gap-4" aria-busy="true" aria-label="Loading momentum metrics">
        {['Focus This Week', 'Tasks Done', 'Blind Spots'].map((label) => (
          <div
            key={label}
            className="flex min-w-0 flex-col gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3 md:p-4"
          >
            <span className="text-[12px] leading-[16px] text-[var(--text-secondary)]">{label}</span>
            <div className="momentum-shimmer h-[24px] w-16 rounded-[4px] md:h-[32px] md:w-20" />
            <div className="momentum-shimmer h-[12px] w-full max-w-[112px] rounded-[4px]" />
          </div>
        ))}
      </div>
    );
  }

  const focusThisWeek = momentum?.focus_mins_this_week ?? 0;
  const focusPrevWeek = momentum?.focus_mins_prev_week ?? 0;
  const tasksDone = momentum?.tasks_done_this_week ?? 0;
  const tasksPlanned = momentum?.tasks_planned_this_week ?? 0;
  const blindSpots = momentum?.blind_spot_count ?? 0;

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
      <div className="flex min-w-0 flex-col justify-between gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3 md:p-4">
        <span className="text-[11px] leading-[14px] font-medium text-[var(--text-secondary)] sm:text-[12px] sm:leading-[16px]">
          Focus This Week
        </span>
        <span className="tnum text-[18px] leading-[24px] font-medium tracking-[-0.02em] text-[var(--text-primary)] sm:text-[24px] sm:leading-[32px]">
          {formatHours(focusThisWeek)}
        </span>
        {isFocusEmpty ? (
          <span className="text-[11px] leading-[15px] text-[var(--text-secondary)] sm:text-[12px] sm:leading-[16px]">
            <span className="sr-only">{`${formatHours(focusThisWeek)} `}</span>— Log your first session
          </span>
        ) : (
          <span
            className="tnum text-[11px] leading-[15px] font-medium sm:text-[12px] sm:leading-[16px]"
            style={{ color: deltaColor }}
          >
            {focusDelta.text}
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-col justify-between gap-1.5 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3 md:p-4">
        <span className="text-[11px] leading-[14px] font-medium text-[var(--text-secondary)] sm:text-[12px] sm:leading-[16px]">
          Tasks Done
        </span>
        <span className="tnum whitespace-nowrap text-[18px] leading-[24px] font-medium tracking-[-0.02em] text-[var(--text-primary)] sm:text-[24px] sm:leading-[32px]">
          {String(tasksDone)} / {String(tasksPlanned)}
        </span>
        <div className="flex flex-col gap-1.5">
          <div
            className="h-[4px] w-full overflow-hidden rounded-full bg-[var(--bg-recessed)]"
            role="progressbar"
            aria-label="Weekly tasks completed"
            aria-valuemin={0}
            aria-valuemax={Math.max(1, tasksPlanned)}
            aria-valuenow={tasksDone}
          >
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-[150ms] ease-[var(--ease-crisp)]"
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
        className="hover-surface-border-focus flex min-h-[44px] min-w-0 cursor-pointer flex-col justify-between gap-1.5 rounded-[8px] border bg-[var(--bg-panel)] p-3 text-left transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:p-4"
        style={{
          borderColor: blindSpotFilterActive ? 'var(--status-ignored)' : 'var(--border-hairline)',
          backgroundColor: blindSpotFilterActive ? 'var(--status-ignored-soft)' : 'var(--bg-panel)',
        }}
      >
        <span className="text-[11px] leading-[14px] font-medium text-[var(--text-secondary)] sm:text-[12px] sm:leading-[16px]">
          Blind Spots
        </span>
        <span
          className="tnum text-[18px] leading-[24px] font-medium tracking-[-0.02em] sm:text-[24px] sm:leading-[32px]"
          style={{ color: blindSpots > 0 ? 'var(--status-ignored-text)' : 'var(--text-primary)' }}
        >
          {String(blindSpots)}
        </span>
        <span className="text-[11px] leading-[15px] text-[var(--text-secondary)] sm:text-[12px] sm:leading-[16px]">
          {blindSpotCaption}
        </span>
      </button>
    </div>
  );
}
