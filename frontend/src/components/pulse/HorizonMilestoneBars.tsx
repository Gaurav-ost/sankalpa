import { Plus } from 'lucide-react';
import { useState } from 'react';
import { formatDaysLeft, formatPercent } from '../../lib/format';
import type { HorizonGoalProgress } from '../../types/api';
import { EmptyStateArt } from '../ui/EmptyStateArt';

const INITIAL_VISIBLE = 4;

interface HorizonMilestoneBarsProps {
  readonly horizons: readonly HorizonGoalProgress[];
  readonly onAddGoalStub: () => void;
}

export function HorizonMilestoneBars({ horizons, onAddGoalStub }: HorizonMilestoneBarsProps) {
  const [expanded, setExpanded] = useState(false);

  if (horizons.length === 0) {
    return (
      <section
        aria-labelledby="pulse-horizons-heading"
        className="editorial-card stagger-enter stagger-5 hidden flex-col justify-between rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:flex md:p-6"
      >
        <h2
          id="pulse-horizons-heading"
          className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
        >
          Horizon Milestones
        </h2>
        <div className="mt-4 flex flex-col items-start gap-3">
          <EmptyStateArt variant="horizon" />
          <p className="text-[14px] leading-[20px] text-[var(--text-secondary)]">
            No long-term targets yet
          </p>
          <button
            type="button"
            onClick={onAddGoalStub}
            className="tactile-press hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)]"
          >
            <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Add long-term target</span>
          </button>
        </div>
      </section>
    );
  }

  const visible = expanded ? horizons : horizons.slice(0, INITIAL_VISIBLE);
  const hasMore = horizons.length > INITIAL_VISIBLE;

  return (
    <section
      aria-labelledby="pulse-horizons-heading"
      className="editorial-card stagger-enter stagger-5 flex flex-col rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6"
    >
      <h2
        id="pulse-horizons-heading"
        className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
      >
        Horizon Milestones
      </h2>

      <ul className="mt-4 divide-y divide-[var(--border-hairline)]">
        {visible.map((goal) => {
          const clamped = Math.max(0, Math.min(100, goal.percent_complete));
          const daysLeftText = formatDaysLeft(goal.days_left);
          const isOverdue = goal.days_left !== null && goal.days_left < 0;

          return (
            <li key={goal.goal_id} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-[6px] w-[6px] shrink-0 rounded-full"
                    style={{ backgroundColor: goal.color_token }}
                  />
                  <span className="truncate text-[14px] leading-[20px] font-medium text-[var(--text-primary)]">
                    {goal.title}
                  </span>
                </div>

                <div className="flex shrink-0 items-baseline gap-2">
                  <span className="tnum text-[13px] leading-[18px] font-medium text-[var(--text-primary)]">
                    {formatPercent(goal.percent_complete)}
                  </span>
                  {daysLeftText !== null ? (
                    <span
                      className="tnum whitespace-nowrap text-[12px] leading-[16px]"
                      style={{ color: isOverdue ? 'var(--status-ignored-text)' : 'var(--text-secondary)' }}
                    >
                      {daysLeftText}
                    </span>
                  ) : null}
                </div>
              </div>

              <div
                className="mt-2 h-[6px] w-full overflow-hidden rounded-full bg-[var(--bg-recessed)]"
                role="progressbar"
                aria-label={goal.title}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(clamped)}
              >
                <div
                  className="progress-fill-grow h-full rounded-full transition-[width] duration-[150ms] ease-[var(--ease-crisp)]"
                  style={{
                    width: `${String(clamped)}%`,
                    backgroundColor: goal.color_token,
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>

      {hasMore ? (
        <button
          type="button"
          onClick={() => {
            setExpanded((prev) => !prev);
          }}
          className="mt-3 inline-flex min-h-[44px] w-fit cursor-pointer items-center rounded-[6px] px-2 text-[12px] leading-[16px] font-medium text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)]"
        >
          {expanded ? 'Show less' : `Show all ${String(horizons.length)}`}
        </button>
      ) : null}
    </section>
  );
}
