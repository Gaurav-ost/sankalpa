import { ChevronDown } from 'lucide-react';
import type { TrackerScopeOption } from '../../hooks/usePulseData';
import { formatHours, formatShortDate } from '../../lib/format';
import type { Domain, PulseResponse } from '../../types/api';

interface ConsistencyGridProps {
  readonly days: PulseResponse['consistency_30d'];
  readonly domains: readonly Domain[];
  readonly trackerOptions: readonly TrackerScopeOption[];
  readonly scopeValue: string;
  readonly isUpdating: boolean;
  readonly onScopeChange: (value: string) => void;
}

export function ConsistencyGrid({
  days,
  domains,
  trackerOptions,
  scopeValue,
  isUpdating,
  onScopeChange,
}: ConsistencyGridProps) {
  const activeDays = days.filter((day) => day.is_active).length;
  const totalDays = days.length > 0 ? days.length : 30;
  const caption =
    activeDays === 0
      ? 'No active days yet'
      : `${String(activeDays)} active ${activeDays === 1 ? 'day' : 'days'} in the last ${String(totalDays)}`;

  return (
    <section
      aria-labelledby="pulse-consistency-heading"
      aria-busy={isUpdating}
      className="editorial-card stagger-enter stagger-4 flex flex-col rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6"
    >
      <div className="flex flex-col gap-3">
        <h2
          id="pulse-consistency-heading"
          className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
        >
          30-Day Consistency
        </h2>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative inline-flex max-w-full items-center">
            <label htmlFor="consistency-scope" className="sr-only">
              30-day consistency scope
            </label>
            <select
              id="consistency-scope"
              name="consistency_scope"
              value={scopeValue}
              onChange={(event) => {
                onScopeChange(event.target.value);
              }}
              className="hover-surface-border-focus min-h-[44px] max-w-full cursor-pointer appearance-none rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] py-2 pr-8 pl-3 text-[12px] leading-[16px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)]"
            >
              <option value="all">All focus</option>
              {domains.length > 0 ? (
                <optgroup label="Domains">
                  {domains.map((domain) => (
                    <option key={domain.id} value={`domain:${domain.id}`}>
                      {domain.name}
                    </option>
                  ))}
                </optgroup>
              ) : null}
              {trackerOptions.length > 0 ? (
                <optgroup label="Trackers">
                  {trackerOptions.map(({ tracker, domain }) => (
                    <option key={tracker.id} value={`tracker:${tracker.id}`}>
                      {tracker.name} ({domain.name})
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
            <ChevronDown
              size={14}
              strokeWidth={1.75}
              aria-hidden="true"
              className="pointer-events-none absolute right-2.5 text-[var(--text-secondary)]"
            />
          </div>

          <p className="tnum text-[12px] leading-[16px] text-[var(--text-secondary)]">{caption}</p>
        </div>
      </div>

      <div
        className="mt-4 grid grid-cols-6 gap-1 md:grid-cols-10"
        role="img"
        aria-label={`30-day consistency grid: ${caption}`}
      >
        {days.map((day, index) => {
          const isToday = index === days.length - 1;
          const statusText = day.is_active
            ? day.focus_mins > 0
              ? `Active · ${formatHours(day.focus_mins)}`
              : 'Active'
            : 'No activity';

          return (
            <div
              key={day.day}
              title={`${formatShortDate(day.day)} · ${statusText}`}
              className="consistency-tile-in aspect-square rounded-[2px] transition-opacity duration-[120ms] ease-[var(--ease-crisp)]"
              style={{
                backgroundColor: day.is_active ? 'var(--accent)' : 'var(--bg-recessed)',
                opacity: day.is_active ? (isToday ? 1 : 0.8) : 1,
                animationDelay: `${String(Math.min(index * 10, 260))}ms`,
              }}
            />
          );
        })}
      </div>
    </section>
  );
}
