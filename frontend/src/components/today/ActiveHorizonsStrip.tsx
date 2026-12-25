import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { getDaysLeftFromDate } from '../../lib/date';
import { formatDaysLeft, formatPercent } from '../../lib/format';
import type { Domain, Goal } from '../../types/api';
import { EmptyStateArt } from '../ui/EmptyStateArt';

interface ActiveHorizonsStripProps {
  readonly goals: readonly Goal[];
  readonly domains: readonly Domain[];
  readonly todayStr: string;
  readonly collapsed: boolean;
  readonly alwaysExpanded?: boolean | undefined;
  readonly onToggleCollapsed: () => void;
  readonly onAddGoal: () => void;
}

export function ActiveHorizonsStrip({
  goals,
  domains,
  todayStr,
  collapsed,
  alwaysExpanded = false,
  onToggleCollapsed,
  onAddGoal,
}: ActiveHorizonsStripProps) {
  const domainMap = new Map<string, Domain>();
  for (const domain of domains) {
    domainMap.set(domain.id, domain);
  }

  const activeGoals = goals.filter((g) => g.status === 'active');
  const isOpen = alwaysExpanded || !collapsed;

  return (
    <section
      aria-labelledby="today-horizons-heading"
      className="editorial-card stagger-enter stagger-3 flex flex-col rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)]"
    >
      <div className="flex items-center justify-between gap-2 px-4 py-2">
        {alwaysExpanded ? (
          <div className="flex min-h-[44px] items-center gap-2">
            <h2
              id="today-horizons-heading"
              className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
            >
              Active Horizons
            </h2>
            {activeGoals.length > 0 ? (
              <span className="tnum rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] leading-[16px] font-medium text-[var(--text-secondary)]">
                {String(activeGoals.length)}
              </span>
            ) : null}
          </div>
        ) : (
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={onToggleCollapsed}
            className="flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center gap-2 text-left md:min-h-[36px]"
          >
            {isOpen ? (
              <ChevronDown size={15} strokeWidth={1.75} className="shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
            ) : (
              <ChevronRight size={15} strokeWidth={1.75} className="shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
            )}
            <h2
              id="today-horizons-heading"
              className="truncate text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
            >
              Active Horizons
            </h2>
            {activeGoals.length > 0 ? (
              <span className="tnum shrink-0 rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] leading-[16px] font-medium text-[var(--text-secondary)]">
                {String(activeGoals.length)}
              </span>
            ) : null}
          </button>
        )}

        <button
          type="button"
          onClick={onAddGoal}
          aria-label="Add goal"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:min-h-[32px] md:min-w-[32px]"
        >
          <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {isOpen ? (
        <div className="border-t border-[var(--border-hairline)] px-4 py-3">
          {activeGoals.length === 0 ? (
            <div className="flex items-center justify-between gap-3 py-1">
              <div className="flex min-w-0 items-center gap-2.5">
                <EmptyStateArt variant="horizon" size={28} />
                <p className="text-[13px] leading-[18px] text-[var(--text-secondary)]">
                  No long-term targets yet
                </p>
              </div>
              <button
                type="button"
                onClick={onAddGoal}
                className="tactile-press inline-flex min-h-[44px] shrink-0 cursor-pointer items-center text-[12px] leading-[16px] font-medium text-[var(--accent-text)] hover:underline md:min-h-[32px]"
              >
                + Add goal
              </button>
            </div>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {activeGoals.map((goal) => {
                const domain = domainMap.get(goal.domain_id);
                const percent =
                  goal.target_value !== null && goal.target_value > 0
                    ? Math.min(100, (goal.current_value / goal.target_value) * 100)
                    : 0;
                const daysLeftText = formatDaysLeft(getDaysLeftFromDate(goal.target_date, todayStr));

                return (
                  <li
                    key={goal.id}
                    className="border-b border-[var(--border-hairline)] py-3 first:pt-1 last:border-b-0 last:pb-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-[6px] w-[6px] shrink-0 rounded-full"
                          style={{ backgroundColor: domain?.color_token ?? 'var(--accent)' }}
                        />
                        <span className="truncate text-[13px] leading-[18px] font-medium text-[var(--text-primary)]">
                          {goal.title}
                        </span>
                      </div>
                      <span className="tnum shrink-0 text-[12px] leading-[16px] text-[var(--text-secondary)]">
                        {goal.target_value !== null && goal.target_value > 0
                          ? formatPercent(percent)
                          : goal.horizon}
                      </span>
                    </div>

                    <div className="mt-2 h-[4px] w-full overflow-hidden rounded-full bg-[var(--bg-recessed)]">
                      <div
                        className="progress-fill-grow h-full rounded-full"
                        style={{
                          width: `${String(Math.max(goal.target_value !== null && goal.target_value > 0 ? 4 : 0, Math.round(percent)))}%`,
                          backgroundColor: domain?.color_token ?? 'var(--accent)',
                        }}
                      />
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] leading-[16px] text-[var(--text-muted)]">
                      <span className="capitalize">{goal.horizon}</span>
                      {daysLeftText !== null ? <span className="tnum">{daysLeftText}</span> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
