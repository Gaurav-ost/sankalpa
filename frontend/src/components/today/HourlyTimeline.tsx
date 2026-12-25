import { Play, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFocusTimer } from '../../hooks/focusTimerContext';
import {
  formatDurationMins,
  formatHourLabel,
  formatTime12h,
  getZonedParts,
  hexToRgba,
  parseHHMMToMinutes,
} from '../../lib/date';
import type { Domain, ScheduleBlockOccurrence, TimeSession } from '../../types/api';
import { WidgetError } from '../pulse/WidgetError';
import { EmptyStateArt } from '../ui/EmptyStateArt';

const START_HOUR = 6;
const END_HOUR = 24;
const START_MINS = START_HOUR * 60;
const END_MINS = END_HOUR * 60;
const HOUR_HEIGHT_PX = 48;
const TOTAL_HEIGHT_PX = (END_HOUR - START_HOUR) * HOUR_HEIGHT_PX;
const HOURS = Array.from({ length: END_HOUR - START_HOUR }, (_, idx) => START_HOUR + idx);

interface HourlyTimelineProps {
  readonly timeZone: string;
  readonly domains: readonly Domain[];
  readonly blocks: readonly ScheduleBlockOccurrence[];
  readonly sessions: readonly TimeSession[];
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly errorMessage?: string | undefined;
  readonly onRetry: () => void;
  readonly onAddBlock: () => void;
  readonly onArchiveSession: (sessionId: string) => void;
}

function getBlockBounds(startMins: number, endMins: number): { top: number; height: number } | null {
  const clampedStart = Math.max(START_MINS, startMins);
  const clampedEnd = Math.min(END_MINS, endMins);
  if (clampedEnd <= START_MINS || clampedStart >= END_MINS) return null;
  const top = ((clampedStart - START_MINS) / 60) * HOUR_HEIGHT_PX;
  const rawHeight = ((Math.max(clampedEnd, clampedStart + 15) - clampedStart) / 60) * HOUR_HEIGHT_PX;
  return {
    top,
    height: Math.max(24, rawHeight),
  };
}

export function HourlyTimeline({
  timeZone,
  domains,
  blocks,
  sessions,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  onAddBlock,
  onArchiveSession,
}: HourlyTimelineProps) {
  const { start: startTimer, status: timerStatus } = useFocusTimer();
  const [nowDate, setNowDate] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowDate(new Date());
    }, 30_000);
    return () => {
      window.clearInterval(id);
    };
  }, []);

  const domainMap = new Map<string, Domain>();
  for (const domain of domains) {
    domainMap.set(domain.id, domain);
  }

  const zonedNow = getZonedParts(nowDate, timeZone);
  const showNowLine = zonedNow.minutesFromMidnight >= START_MINS && zonedNow.minutesFromMidnight <= END_MINS;
  const nowLineTopPx = ((zonedNow.minutesFromMidnight - START_MINS) / 60) * HOUR_HEIGHT_PX;

  const isEmpty = !isLoading && blocks.length === 0 && sessions.length === 0;

  return (
    <section
      aria-labelledby="today-timeline-heading"
      className="editorial-card stagger-enter stagger-1 flex flex-col rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3">
        <div className="min-w-0">
          <h2
            id="today-timeline-heading"
            className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            Timeline
          </h2>
          <p className="tnum mt-0.5 text-[12px] leading-[16px] text-[var(--text-muted)]">
            6 AM – 11 PM
          </p>
        </div>

        <button
          type="button"
          onClick={onAddBlock}
          className="hover-surface-border-focus inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[12px] leading-[16px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[32px]"
        >
          <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
          <span>Block</span>
        </button>
      </div>

      {isError ? (
        <div className="p-4">
          <WidgetError message={errorMessage ?? 'Unable to load timeline'} onRetry={onRetry} />
        </div>
      ) : (
        <div className="px-3 py-3 md:px-4 md:py-4">
          {isEmpty ? (
            <div className="mb-3 flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <EmptyStateArt variant="schedule" size={28} />
                <p className="text-[13px] leading-[18px] text-[var(--text-secondary)]">
                  No blocks scheduled
                </p>
              </div>
              <button
                type="button"
                onClick={onAddBlock}
                className="tactile-press inline-flex min-h-[44px] shrink-0 cursor-pointer items-center text-[12px] leading-[16px] font-medium text-[var(--accent-text)] hover:underline md:min-h-[32px]"
              >
                Add block
              </button>
            </div>
          ) : null}

          <div className="mb-2 flex items-center pl-[44px] text-[11px] leading-[16px] font-medium tracking-[0.04em] text-[var(--text-muted)] uppercase">
            <span className="flex-1 pr-1">Planned</span>
            <span className="flex-1 pl-2">Logged</span>
          </div>

          <div className="relative flex" style={{ height: `${String(TOTAL_HEIGHT_PX)}px` }}>
            {/* Hour labels gutter */}
            <div className="relative w-[44px] shrink-0 select-none">
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  className="tnum absolute left-0 right-2 -translate-y-1/2 text-right text-[11px] leading-[16px] text-[var(--text-muted)]"
                  style={{ top: `${String((hour - START_HOUR) * HOUR_HEIGHT_PX)}px` }}
                >
                  {formatHourLabel(hour)}
                </div>
              ))}
            </div>

            {/* Grid & side-by-side Planned | Logged lanes */}
            <div className="relative min-w-0 flex-1 border-l border-[var(--border-hairline)]">
              {/* Hour hairlines */}
              {HOURS.map((hour) => (
                <div
                  key={hour}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 border-t border-[var(--border-hairline)]"
                  style={{ top: `${String((hour - START_HOUR) * HOUR_HEIGHT_PX)}px` }}
                />
              ))}

              {/* Center divider separating Planned blocks & Logged sessions */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-[var(--border-hairline)]"
              />

              {/* Planned Schedule Blocks (Left Lane) */}
              <div className="absolute inset-y-0 left-0 right-1/2 pr-1">
                {blocks.map((block) => {
                  const startMins = parseHHMMToMinutes(block.start_time);
                  const endMins = parseHHMMToMinutes(block.end_time);
                  const bounds = getBlockBounds(startMins, endMins);
                  if (bounds === null) return null;

                  const domain = domainMap.get(block.domain_id);
                  const color = domain?.color_token ?? 'var(--accent)';
                  const isFocus = block.block_type === 'focus';
                  const compact = bounds.height < 42;

                  return (
                    <div
                      key={`${block.id}-${block.occurrence_date}`}
                      title={`${block.title} · ${formatTime12h(block.start_time)}–${formatTime12h(block.end_time)}${
                        block.location_or_link !== null ? ` · ${block.location_or_link}` : ''
                      }`}
                      className="group absolute left-1 right-1 overflow-hidden rounded-[6px] px-2 py-1"
                      style={{
                        top: `${String(bounds.top + 1)}px`,
                        height: `${String(Math.max(22, bounds.height - 2))}px`,
                        backgroundColor: isFocus
                          ? 'transparent'
                          : domain !== undefined
                            ? hexToRgba(domain.color_token, 0.12)
                            : 'var(--accent-soft)',
                        borderLeftWidth: '2px',
                        borderLeftStyle: 'solid',
                        borderLeftColor: color,
                        borderTop: isFocus ? `1px dashed ${hexToRgba(domain?.color_token ?? '#1F9D78', 0.55)}` : undefined,
                        borderRight: isFocus ? `1px dashed ${hexToRgba(domain?.color_token ?? '#1F9D78', 0.55)}` : undefined,
                        borderBottom: isFocus ? `1px dashed ${hexToRgba(domain?.color_token ?? '#1F9D78', 0.55)}` : undefined,
                      }}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12px] leading-[16px] font-medium text-[var(--text-primary)]">
                            {block.title}
                          </p>
                          {!compact ? (
                            <p className="tnum truncate text-[11px] leading-[14px] text-[var(--text-secondary)]">
                              {block.start_time}–{block.end_time}
                              {block.location_or_link !== null ? ` · ${block.location_or_link}` : ''}
                            </p>
                          ) : null}
                        </div>

                        {timerStatus === 'idle' && bounds.height >= 36 ? (
                          <button
                            type="button"
                            onClick={() => {
                              startTimer({ domainId: block.domain_id, taskId: null, title: block.title });
                            }}
                            aria-label={`Start timer for ${block.title}`}
                            title="Start focus timer"
                            className="hidden h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] group-hover:flex focus-visible:flex"
                          >
                            <Play size={12} strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Logged Time Sessions (Right Lane) */}
              <div className="absolute inset-y-0 left-1/2 right-0 pl-1">
                {sessions.map((session) => {
                  const startDate = new Date(session.started_at);
                  if (Number.isNaN(startDate.getTime())) return null;
                  const zoned = getZonedParts(startDate, timeZone);
                  const startMins = zoned.minutesFromMidnight;
                  const endMins = startMins + Math.max(15, session.duration_mins);
                  const bounds = getBlockBounds(startMins, endMins);
                  if (bounds === null) return null;

                  const domain = domainMap.get(session.domain_id);
                  const color = domain?.color_token ?? 'var(--accent)';
                  const compact = bounds.height < 40;

                  return (
                    <div
                      key={session.id}
                      title={`${session.title} · ${formatDurationMins(session.duration_mins)} (${session.source})`}
                      className="group absolute left-1 right-1 overflow-hidden rounded-[6px] bg-[var(--bg-recessed)] px-2 py-1"
                      style={{
                        top: `${String(bounds.top + 1)}px`,
                        height: `${String(Math.max(22, bounds.height - 2))}px`,
                        borderLeftWidth: '2px',
                        borderLeftStyle: 'solid',
                        borderLeftColor: color,
                      }}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <p className="min-w-0 flex-1 truncate text-[12px] leading-[16px] font-medium text-[var(--text-primary)]">
                              {session.title}
                            </p>
                            <span className="tnum shrink-0 text-[11px] leading-[16px] text-[var(--text-secondary)]">
                              {formatDurationMins(session.duration_mins)}
                            </span>
                          </div>
                          {!compact ? (
                            <p className="tnum truncate text-[11px] leading-[14px] text-[var(--text-muted)]">
                              {String(zoned.hour).padStart(2, '0')}:{String(zoned.minute).padStart(2, '0')} · {session.source}
                            </p>
                          ) : null}
                        </div>

                        {bounds.height >= 36 ? (
                          <button
                            type="button"
                            onClick={() => {
                              onArchiveSession(session.id);
                            }}
                            aria-label={`Archive ${session.title}`}
                            title="Move to Trash"
                            className="hidden h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] group-hover:flex focus-visible:flex"
                          >
                            <Trash2 size={12} strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 2px Teal Now Line */}
              {showNowLine ? (
                <div
                  aria-label={`Current time ${String(zonedNow.hour).padStart(2, '0')}:${String(zonedNow.minute).padStart(2, '0')}`}
                  className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                  style={{ top: `${String(nowLineTopPx)}px`, transform: 'translateY(-50%)' }}
                >
                  <span
                    aria-hidden="true"
                    className="-ml-[3px] h-[6px] w-[6px] shrink-0 rounded-full bg-[var(--accent)]"
                  />
                  <span aria-hidden="true" className="h-[2px] flex-1 bg-[var(--accent)]" />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
