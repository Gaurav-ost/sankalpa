import { useState } from 'react';
import { formatHours } from '../../lib/format';
import type { TimeSplitSegment } from '../../types/api';

type SplitWindow = 'today' | 'week';

interface TimeSplitBarProps {
  readonly todaySegments: readonly TimeSplitSegment[];
  readonly weekSegments: readonly TimeSplitSegment[];
}

export function TimeSplitBar({ todaySegments, weekSegments }: TimeSplitBarProps) {
  const [windowMode, setWindowMode] = useState<SplitWindow>('week');

  const rawSegments = windowMode === 'today' ? todaySegments : weekSegments;
  const segments = [...rawSegments]
    .filter((segment) => segment.focus_mins > 0)
    .sort((a, b) => b.focus_mins - a.focus_mins || a.domain_name.localeCompare(b.domain_name));
  const totalMins = segments.reduce((sum, segment) => sum + segment.focus_mins, 0);

  return (
    <section
      aria-labelledby="pulse-time-split-heading"
      className="editorial-card stagger-enter stagger-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="pulse-time-split-heading"
          className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
        >
          Where Did My Time Go?
        </h2>

        <div
          role="tablist"
          aria-label="Time split range"
          className="inline-flex items-center rounded-[6px] bg-[var(--bg-recessed)] p-1"
        >
          {(
            [
              { id: 'today', label: 'Today' },
              { id: 'week', label: 'This week' },
            ] as const
          ).map((option) => {
            const active = windowMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setWindowMode(option.id);
                }}
                className="tactile-press inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] px-3 text-[12px] leading-[16px] font-medium"
                style={{
                  backgroundColor: active ? 'var(--bg-panel)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="mt-4 flex h-[12px] w-full overflow-hidden rounded-full bg-[var(--bg-recessed)]"
        role="img"
        aria-label={
          totalMins > 0
            ? `Time split totaling ${formatHours(totalMins)}`
            : 'No time logged yet'
        }
      >
        {segments.map((segment) => {
          const share = totalMins > 0 ? Math.round((segment.focus_mins / totalMins) * 100) : 0;
          return (
            <div
              key={segment.domain_id}
              title={`${segment.domain_name} · ${formatHours(segment.focus_mins)} (${String(share)}%)`}
              className="progress-fill-grow h-full min-w-[2px]"
              style={{
                flexGrow: segment.focus_mins,
                backgroundColor: segment.color_token,
              }}
            />
          );
        })}
      </div>

      {segments.length === 0 ? (
        <p className="mt-3 text-[13px] leading-[18px] text-[var(--text-secondary)]">
          No time logged yet
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {segments.map((segment) => (
            <li
              key={segment.domain_id}
              className="flex items-center text-[13px] leading-[18px]"
            >
              <span
                aria-hidden="true"
                className="mr-2 h-[6px] w-[6px] shrink-0 rounded-full"
                style={{ backgroundColor: segment.color_token }}
              />
              <span className="max-w-[60%] truncate text-[var(--text-primary)]">
                {segment.domain_name}
              </span>
              <span
                aria-hidden="true"
                className="mx-2 mb-[3px] min-w-[16px] flex-1 border-b border-dotted border-[var(--border-hairline)]"
              />
              <span className="tnum shrink-0 font-medium text-[var(--text-secondary)]">
                {formatHours(segment.focus_mins)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
