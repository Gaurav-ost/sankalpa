import { ChevronDown, ChevronUp, MoreVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react';
import {
  useDomainTrackers,
  useTrackerEntries,
  useTrackerMutations,
} from '../../hooks/useDomainData';
import { addDaysToDateStr, formatDurationMins, getZonedParts } from '../../lib/date';
import { formatPercent, formatShortDate } from '../../lib/format';
import type { Domain, MetricType, TargetPeriod, Tracker, TrackerEntry } from '../../types/api';
import { TrackerModal } from '../modals/TrackerModal';
import { WidgetError } from '../pulse/WidgetError';
import { EmptyState } from '../ui/EmptyState';
import { SparkleBurst } from '../ui/SparkleBurst';

type ProgressWindow = '7d' | '30d';

const METRIC_LABEL: Readonly<Record<MetricType, string>> = {
  counter: 'Counter',
  number: 'Number',
  duration_mins: 'Duration',
  boolean: 'Boolean',
};

const PERIOD_LABEL: Readonly<Record<TargetPeriod, string>> = {
  daily: 'daily',
  weekly: 'weekly',
  monthly: 'monthly',
  total: 'total',
};

function formatNumeric(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}

function formatUnitSuffix(unit: string | null, value: number): string {
  if (unit === null || unit.length === 0) return '';
  if (unit === '%') return '%';
  if (value === 1 && unit.toLowerCase() === 'pages') return ' page';
  if (value === 1 && unit.toLowerCase() === 'books') return ' book';
  if (value === 1 && unit.toLowerCase() === 'hours') return ' hour';
  if (value === 1 && unit.toLowerCase() === 'days') return ' day';
  return ` ${unit}`;
}

function formatEntryValue(tracker: Tracker, value: number): string {
  if (tracker.metric_type === 'boolean') {
    return value >= 1 ? 'Done' : 'Missed';
  }
  if (tracker.metric_type === 'duration_mins') {
    return formatDurationMins(Math.round(value));
  }
  const numStr = formatNumeric(value);
  return `${numStr}${formatUnitSuffix(tracker.unit, value)}`;
}

function formatEntryTimestamp(iso: string, timeZone: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  const parts = getZonedParts(parsed, timeZone);
  const hh = String(parts.hour).padStart(2, '0');
  const mm = String(parts.minute).padStart(2, '0');
  return `${formatShortDate(parts.dateStr)} · ${hh}:${mm}`;
}

interface DayBucket {
  readonly day: string;
  readonly value: number;
  readonly hasEntry: boolean;
}

function buildDayBuckets(
  entries: readonly TrackerEntry[],
  metricType: MetricType,
  todayStr: string,
  daysCount: number,
  timeZone: string,
): DayBucket[] {
  const dayTotals = new Map<string, number>();
  const dayCounts = new Map<string, number>();

  for (const entry of entries) {
    const dt = new Date(entry.logged_at);
    if (Number.isNaN(dt.getTime())) continue;
    const dayKey = getZonedParts(dt, timeZone).dateStr;
    const prevVal = dayTotals.get(dayKey) ?? 0;
    const prevCnt = dayCounts.get(dayKey) ?? 0;
    if (metricType === 'number') {
      // Entries are sorted newest-first from the API; keep latest value per day
      if (!dayTotals.has(dayKey)) {
        dayTotals.set(dayKey, entry.value_num);
      }
    } else if (metricType === 'boolean') {
      dayTotals.set(dayKey, Math.max(prevVal, entry.value_num >= 1 ? 1 : 0));
    } else {
      dayTotals.set(dayKey, prevVal + entry.value_num);
    }
    dayCounts.set(dayKey, prevCnt + 1);
  }

  const buckets: DayBucket[] = [];
  for (let offset = daysCount - 1; offset >= 0; offset -= 1) {
    const day = addDaysToDateStr(todayStr, -offset);
    const hasEntry = (dayCounts.get(day) ?? 0) > 0;
    buckets.push({
      day,
      value: dayTotals.get(day) ?? 0,
      hasEntry,
    });
  }
  return buckets;
}

function computePeriodMetric(
  tracker: Tracker,
  entries: readonly TrackerEntry[],
  todayStr: string,
  timeZone: string,
): number {
  if (entries.length === 0) return 0;

  if (tracker.metric_type === 'number') {
    return entries[0]?.value_num ?? 0;
  }

  const cutoffDays =
    tracker.target_period === 'daily'
      ? 0
      : tracker.target_period === 'weekly'
        ? 6
        : tracker.target_period === 'monthly'
          ? 29
          : null;
  const cutoffDate = cutoffDays !== null ? addDaysToDateStr(todayStr, -cutoffDays) : null;

  let sum = 0;
  for (const entry of entries) {
    if (cutoffDate !== null) {
      const dt = new Date(entry.logged_at);
      if (Number.isNaN(dt.getTime())) continue;
      const dayKey = getZonedParts(dt, timeZone).dateStr;
      if (dayKey < cutoffDate) continue;
    }
    sum += entry.value_num;
  }
  return sum;
}

interface TrackerCardProps {
  readonly tracker: Tracker;
  readonly domain: Domain;
  readonly todayStr: string;
  readonly timeZone: string;
  readonly progressWindow: ProgressWindow;
  readonly isLogging: boolean;
  readonly onLog: (value: number, note: string | null) => void;
  readonly onEdit: () => void;
  readonly onArchive: () => void;
}

function TrackerCard({
  tracker,
  domain,
  todayStr,
  timeZone,
  progressWindow,
  isLogging,
  onLog,
  onEdit,
  onArchive,
}: TrackerCardProps) {
  const entriesQuery = useTrackerEntries(tracker.id, 60);
  const entries = useMemo(() => entriesQuery.data ?? [], [entriesQuery.data]);

  const [inputVal, setInputVal] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteVal, setNoteVal] = useState('');
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [logBurstKey, setLogBurstKey] = useState(0);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (event: MouseEvent): void => {
      if (menuRef.current !== null && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const daysCount = progressWindow === '7d' ? 7 : 30;
  const buckets = useMemo(
    () => buildDayBuckets(entries, tracker.metric_type, todayStr, daysCount, timeZone),
    [entries, tracker.metric_type, todayStr, daysCount, timeZone],
  );

  const activeDaysCount = useMemo(
    () =>
      buckets.filter((b) =>
        tracker.metric_type === 'boolean' ? b.value >= 1 : b.hasEntry && b.value > 0,
      ).length,
    [buckets, tracker.metric_type],
  );

  const maxBucketValue = useMemo(
    () => buckets.reduce((max, b) => Math.max(max, b.value), 0),
    [buckets],
  );

  const currentValue = useMemo(
    () => computePeriodMetric(tracker, entries, todayStr, timeZone),
    [tracker, entries, todayStr, timeZone],
  );

  const todayEntryForBool = useMemo(() => {
    if (tracker.metric_type !== 'boolean') return undefined;
    return entries.find((entry) => {
      const dt = new Date(entry.logged_at);
      return !Number.isNaN(dt.getTime()) && getZonedParts(dt, timeZone).dateStr === todayStr;
    });
  }, [entries, tracker.metric_type, todayStr, timeZone]);

  const headlineText = useMemo(() => {
    if (entries.length === 0) return '—';
    if (tracker.metric_type === 'boolean') {
      if (todayEntryForBool === undefined) return 'Not yet';
      return todayEntryForBool.value_num >= 1 ? 'Done' : 'Missed';
    }
    if (tracker.metric_type === 'duration_mins') {
      return formatDurationMins(Math.round(currentValue));
    }
    const numStr = formatNumeric(currentValue);
    return tracker.unit === '%' ? `${numStr}%` : numStr;
  }, [entries.length, tracker.metric_type, tracker.unit, todayEntryForBool, currentValue]);

  const headlineSubLabel = useMemo(() => {
    if (tracker.metric_type === 'number') return 'latest';
    if (tracker.metric_type === 'boolean') return 'today';
    return PERIOD_LABEL[tracker.target_period];
  }, [tracker.metric_type, tracker.target_period]);

  const hasTarget = tracker.target_value !== null && tracker.target_value > 0;
  const targetPct =
    hasTarget && tracker.target_value !== null
      ? Math.min(100, Math.max(0, (currentValue / tracker.target_value) * 100))
      : 0;

  const submitEntry = (value: number, celebrate = true): void => {
    const trimmedNote = noteVal.trim();
    if (celebrate) {
      setLogBurstKey((prev) => prev + 1);
    }
    onLog(value, trimmedNote.length > 0 ? trimmedNote : null);
    setInputVal('');
    setNoteVal('');
    setNoteOpen(false);
  };

  const handleFormSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const parsed = Number(inputVal);
    if (inputVal.trim().length === 0 || !Number.isFinite(parsed) || parsed < 0) return;
    submitEntry(parsed);
  };

  const recentSlice = showAllRecent ? entries.slice(0, 14) : entries.slice(0, 3);

  return (
    <article className="editorial-card editorial-card-lift stagger-enter flex flex-col gap-4 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6">
      {/* Header row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            {tracker.name}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] leading-[14px] font-medium text-[var(--text-secondary)]">
              {METRIC_LABEL[tracker.metric_type]}
            </span>
            {tracker.unit !== null && tracker.unit.length > 0 ? (
              <span className="rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] leading-[14px] text-[var(--text-muted)]">
                {tracker.unit}
              </span>
            ) : null}
          </div>
        </div>

        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            aria-label={`Actions for ${tracker.name}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => {
              setMenuOpen((prev) => !prev);
            }}
            className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:h-9 md:w-9"
          >
            <MoreVertical size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>

          {menuOpen ? (
            <div
              role="menu"
              className="absolute right-0 top-[calc(100%+4px)] z-30 min-w-[148px] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] py-1"
              style={{ boxShadow: 'var(--shadow-modal)' }}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onEdit();
                }}
                className="flex min-h-[44px] w-full cursor-pointer items-center gap-2 px-3 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-recessed)] md:min-h-[36px]"
              >
                <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onArchive();
                }}
                className="flex min-h-[44px] w-full cursor-pointer items-center gap-2 px-3 text-left text-[13px] hover:bg-[var(--bg-recessed)] md:min-h-[36px]"
                style={{ color: 'var(--status-ignored-text)' }}
              >
                <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Archive</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Latest / period stat + mini target progress */}
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="tnum text-[24px] leading-[32px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
              {headlineText}
            </span>
            <span className="text-[12px] leading-[16px] text-[var(--text-secondary)]">
              {headlineSubLabel}
              {tracker.metric_type === 'number' &&
              tracker.unit !== null &&
              tracker.unit.length > 0 &&
              tracker.unit !== '%'
                ? ` · ${tracker.unit}`
                : ''}
            </span>
          </div>

          {hasTarget && tracker.target_value !== null ? (
            <span className="tnum text-[12px] leading-[16px] text-[var(--text-secondary)]">
              {formatPercent(targetPct)} of {formatNumeric(tracker.target_value)}
              {formatUnitSuffix(tracker.unit, tracker.target_value)}
            </span>
          ) : null}
        </div>

        {hasTarget ? (
          <div
            className="h-[6px] w-full overflow-hidden rounded-full bg-[var(--bg-recessed)]"
            role="progressbar"
            aria-label={`${tracker.name} target progress`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(targetPct)}
          >
            <div
              className="progress-fill-grow h-full rounded-full transition-[width] duration-[150ms] ease-[var(--ease-crisp)]"
              style={{
                width: `${String(targetPct)}%`,
                backgroundColor: domain.color_token,
              }}
            />
          </div>
        ) : null}
      </div>

      {/* Mini 7-day / 30-day progress indicator */}
      <div className="flex flex-col gap-1.5 border-t border-[var(--border-hairline)] pt-3">
        <div className="flex items-center justify-between gap-2 text-[12px] leading-[16px]">
          <span className="text-[var(--text-secondary)]">
            Last {progressWindow === '7d' ? '7 days' : '30 days'}
          </span>
          <span className="tnum text-[var(--text-secondary)]">
            {String(activeDaysCount)}/{String(daysCount)} active
          </span>
        </div>

        <div
          className={[
            'flex h-[28px] w-full items-end',
            progressWindow === '7d' ? 'gap-1' : 'gap-[2px]',
          ].join(' ')}
          role="img"
          aria-label={`${progressWindow} activity for ${tracker.name}`}
        >
          {buckets.map((bucket, index) => {
            const isToday = index === buckets.length - 1;
            const isActive =
              tracker.metric_type === 'boolean' ? bucket.value >= 1 : bucket.hasEntry && bucket.value > 0;
            const heightPct =
              tracker.metric_type === 'boolean'
                ? isActive
                  ? 100
                  : 0
                : isActive && maxBucketValue > 0
                  ? Math.max(18, Math.round((bucket.value / maxBucketValue) * 100))
                  : 0;
            const label = bucket.hasEntry
              ? `${formatShortDate(bucket.day)} · ${formatEntryValue(tracker, bucket.value)}`
              : `${formatShortDate(bucket.day)} · no entry`;

            return (
              <div
                key={bucket.day}
                title={label}
                className={[
                  'spark-bar-grow min-h-[3px] flex-1',
                  progressWindow === '7d' ? 'rounded-t-[2px]' : 'rounded-t-[1px]',
                ].join(' ')}
                style={{
                  height: isActive ? `${String(heightPct)}%` : '3px',
                  backgroundColor: isActive ? domain.color_token : 'var(--bg-recessed)',
                  opacity: isActive ? (isToday ? 1 : 0.85) : 1,
                  animationDelay: `${String(Math.min(index * 16, 280))}ms`,
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Quick inline entry logging */}
      <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-3">
        {tracker.metric_type === 'boolean' ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isLogging}
              onClick={() => {
                submitEntry(1, true);
              }}
              className="tactile-press hover-surface-border-focus relative inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--accent-soft)] px-3 text-[13px] leading-[18px] font-medium text-[var(--accent-text)] disabled:opacity-50 md:min-h-[36px]"
            >
              <SparkleBurst burstKey={logBurstKey} size={42} />
              <span>Done</span>
            </button>
            <button
              type="button"
              disabled={isLogging}
              onClick={() => {
                submitEntry(0, false);
              }}
              className="tactile-press hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50 md:min-h-[36px]"
            >
              Missed
            </button>
          </div>
        ) : (
          <form onSubmit={handleFormSubmit} className="flex flex-col gap-2">
            {tracker.metric_type === 'duration_mins' ? (
              <div className="flex flex-wrap items-center gap-2">
                {([15, 30, 60] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isLogging}
                    onClick={() => {
                      submitEntry(preset);
                    }}
                    className="tnum hover-surface-border-focus inline-flex h-[44px] shrink-0 cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[12px] leading-[16px] font-medium text-[var(--text-primary)] disabled:opacity-50 md:h-9"
                  >
                    +{String(preset)}m
                  </button>
                ))}
              </div>
            ) : null}

            <div className="flex items-center gap-2">
              {tracker.metric_type === 'counter' ? (
                <button
                  type="button"
                  disabled={isLogging}
                  onClick={() => {
                    submitEntry(1);
                  }}
                  className="tnum inline-flex h-[44px] shrink-0 cursor-pointer items-center rounded-[6px] bg-[var(--accent-button)] px-3 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] disabled:opacity-50 md:h-9"
                >
                  +1
                </button>
              ) : null}

              <input
                id={`tracker-entry-${tracker.id}`}
                name={`tracker_entry_${tracker.id}`}
                type="number"
                step="any"
                min={0}
                inputMode="decimal"
                value={inputVal}
                onChange={(e) => {
                  setInputVal(e.target.value);
                }}
                aria-label={`Log value for ${tracker.name}`}
                placeholder={
                  tracker.metric_type === 'duration_mins'
                    ? 'Mins'
                    : tracker.unit !== null && tracker.unit.length > 0
                      ? tracker.unit
                      : 'Value'
                }
                className="tnum h-[44px] min-w-[76px] flex-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none md:h-9"
              />

              <button
                type="submit"
                disabled={isLogging || inputVal.trim().length === 0}
                className="tactile-press hover-surface-border-focus relative inline-flex h-[44px] shrink-0 cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] disabled:opacity-50 md:h-9"
              >
                <SparkleBurst burstKey={logBurstKey} size={42} />
                <span>Log</span>
              </button>
            </div>
          </form>
        )}

        {noteOpen ? (
          <input
            id={`tracker-note-${tracker.id}`}
            name={`tracker_note_${tracker.id}`}
            type="text"
            maxLength={500}
            value={noteVal}
            onChange={(e) => {
              setNoteVal(e.target.value);
            }}
            placeholder="Optional note for this entry…"
            aria-label="Entry note"
            className="h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none md:h-9"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setNoteOpen(true);
            }}
            className="inline-flex min-h-[44px] w-fit cursor-pointer items-center text-[12px] leading-[16px] text-[var(--text-muted)] hover:text-[var(--text-secondary)] md:min-h-[32px]"
          >
            + Add note
          </button>
        )}
      </div>

      {/* Recent entries */}
      {entries.length > 0 ? (
        <div className="flex flex-col gap-1 border-t border-[var(--border-hairline)] pt-3">
          <p className="text-[11px] leading-[16px] font-medium tracking-[0.04em] text-[var(--text-muted)] uppercase">
            Recent
          </p>
          <ul className="m-0 list-none divide-y divide-[var(--border-hairline)] p-0">
            {recentSlice.map((entry) => (
              <li
                key={entry.id}
                className="flex items-baseline justify-between gap-3 py-1.5 text-[12px] leading-[16px]"
              >
                <div className="flex min-w-0 flex-1 items-baseline gap-2">
                  <span className="tnum shrink-0 font-medium text-[var(--text-primary)]">
                    {formatEntryValue(tracker, entry.value_num)}
                  </span>
                  {entry.note !== null && entry.note.length > 0 ? (
                    <span className="min-w-0 truncate text-[var(--text-secondary)]">{entry.note}</span>
                  ) : null}
                </div>
                <span className="tnum shrink-0 text-[var(--text-muted)]">
                  {formatEntryTimestamp(entry.logged_at, timeZone)}
                </span>
              </li>
            ))}
          </ul>

          {entries.length > 3 ? (
            <button
              type="button"
              onClick={() => {
                setShowAllRecent((prev) => !prev);
              }}
              className="mt-1 inline-flex min-h-[44px] w-fit cursor-pointer items-center gap-1 rounded-[6px] px-1 text-[12px] leading-[16px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] md:min-h-[32px]"
            >
              {showAllRecent ? (
                <>
                  <ChevronUp size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Show less</span>
                </>
              ) : (
                <>
                  <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Show {String(Math.min(entries.length, 14) - 3)} more</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      ) : entriesQuery.isLoading ? (
        <p className="border-t border-[var(--border-hairline)] pt-3 text-[12px] text-[var(--text-muted)]">
          Loading entries…
        </p>
      ) : (
        <p className="border-t border-[var(--border-hairline)] pt-3 text-[12px] text-[var(--text-muted)]">
          No entries yet
        </p>
      )}
    </article>
  );
}

interface DomainTrackersTabProps {
  readonly domain: Domain;
  readonly todayStr: string;
  readonly timeZone: string;
}

export function DomainTrackersTab({ domain, todayStr, timeZone }: DomainTrackersTabProps) {
  const trackersQuery = useDomainTrackers(domain.id);
  const mutations = useTrackerMutations(domain.id);

  const [progressWindow, setProgressWindow] = useState<ProgressWindow>('7d');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTracker, setEditingTracker] = useState<Tracker | null>(null);

  const trackers = trackersQuery.data ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-1"
          role="group"
          aria-label="Progress indicator range"
        >
          {(['7d', '30d'] as const).map((win) => {
            const active = progressWindow === win;
            return (
              <button
                key={win}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setProgressWindow(win);
                }}
                className={[
                  'tnum inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] px-3 text-[12px] leading-[16px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[28px]',
                  active
                    ? 'bg-[var(--bg-panel)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)]',
                ].join(' ')}
              >
                {win === '7d' ? '7-day' : '30-day'}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingTracker(null);
            setModalOpen(true);
          }}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] md:min-h-[36px]"
        >
          <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>New tracker</span>
        </button>
      </div>

      {trackersQuery.isError ? (
        <WidgetError
          message={trackersQuery.error.message || 'Unable to load trackers'}
          onRetry={() => {
            void trackersQuery.refetch();
          }}
        />
      ) : trackersQuery.isLoading && trackers.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-[13px] leading-[18px] text-[var(--text-muted)]">
          Loading trackers…
        </div>
      ) : trackers.length === 0 ? (
        <EmptyState
          art="trackers"
          message="No trackers yet"
          action={
            <button
              type="button"
              onClick={() => {
                setEditingTracker(null);
                setModalOpen(true);
              }}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
            >
              <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>New tracker</span>
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {trackers.map((tracker) => (
            <TrackerCard
              key={tracker.id}
              tracker={tracker}
              domain={domain}
              todayStr={todayStr}
              timeZone={timeZone}
              progressWindow={progressWindow}
              isLogging={
                mutations.logEntry.isPending &&
                mutations.logEntry.variables.trackerId === tracker.id
              }
              onLog={(value, note) => {
                mutations.logEntry.mutate({
                  trackerId: tracker.id,
                  trackerName: tracker.name,
                  input: { value_num: value, note },
                });
              }}
              onEdit={() => {
                setEditingTracker(tracker);
                setModalOpen(true);
              }}
              onArchive={() => {
                mutations.archiveTracker.mutate(tracker);
              }}
            />
          ))}
        </div>
      )}

      {modalOpen ? (
        <TrackerModal
          tracker={editingTracker}
          isSaving={mutations.createTracker.isPending || mutations.updateTracker.isPending}
          onClose={() => {
            setModalOpen(false);
            setEditingTracker(null);
          }}
          onCreate={async (input) => {
            await mutations.createTracker.mutateAsync(input);
          }}
          onUpdate={async (trackerId, input) => {
            await mutations.updateTracker.mutateAsync({ trackerId, input });
          }}
        />
      ) : null}
    </div>
  );
}
