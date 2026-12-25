import {
  Bell,
  BellOff,
  CalendarDays,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ScheduleBlockModal } from '../components/modals/ScheduleBlockModal';
import { WidgetError } from '../components/pulse/WidgetError';
import { EmptyState } from '../components/ui/EmptyState';
import { useIsDesktop } from '../hooks/useIsDesktop';
import {
  useAllPipelineItems,
  useScheduleBlockMutations,
  useScheduleBlocks,
} from '../hooks/usePhase4BData';
import { useDomains } from '../hooks/usePulseData';
import { useSettings } from '../hooks/useTodayData';
import {
  addDaysToDateStr,
  formatHourLabel,
  formatMinutesToHHMM,
  formatTime12h,
  getCurrentWeekDaysMonSun,
  getDaysLeftFromDate,
  getSemesterProgress,
  getTodayStr,
  getZonedParts,
  hexToRgba,
  parseHHMMToMinutes,
} from '../lib/date';
import { formatDaysLeft, formatHours, formatShortDate } from '../lib/format';
import type { BlockType, Domain, PipelineItemType, ScheduleBlock } from '../types/api';

type BlockTypeFilter = 'all' | BlockType;

const START_HOUR = 6;
const END_HOUR = 23;
const START_MINS = START_HOUR * 60;
const END_MINS = END_HOUR * 60;
const HOUR_HEIGHT_PX = 44;
const GRID_HEIGHT_PX = (END_HOUR - START_HOUR) * HOUR_HEIGHT_PX;
const HOURS = Array.from({ length: END_HOUR - START_HOUR }, (_, idx) => START_HOUR + idx);

const BLOCK_TYPE_LABEL: Readonly<Record<BlockType, string>> = {
  lecture: 'Lecture',
  focus: 'Focus',
  exam: 'Exam',
  event: 'Event',
};

const PIPELINE_TYPE_LABEL: Readonly<Record<PipelineItemType, string>> = {
  job: 'Job',
  internship: 'Internship',
  exam: 'Exam',
  cert: 'Cert',
  hackathon: 'Hackathon',
};

function isExternalUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

function getBlockBounds(startHHMM: string, endHHMM: string): { top: number; height: number } | null {
  const start = Math.max(START_MINS, parseHHMMToMinutes(startHHMM));
  const end = Math.min(END_MINS, parseHHMMToMinutes(endHHMM));
  if (end <= START_MINS || start >= END_MINS) return null;
  const top = ((start - START_MINS) / 60) * HOUR_HEIGHT_PX;
  const rawHeight = ((Math.max(end, start + 30) - start) / 60) * HOUR_HEIGHT_PX;
  return { top, height: Math.max(26, rawHeight) };
}

interface UpcomingItem {
  readonly kind: 'block' | 'pipeline';
  readonly id: string;
  readonly dateStr: string;
  readonly title: string;
  readonly subtitle: string;
  readonly badgeLabel: string;
  readonly domainId: string;
  readonly daysLeft: number;
  readonly block?: ScheduleBlock | undefined;
}

export default function SchedulePage() {
  const isDesktop = useIsDesktop();
  const settingsQuery = useSettings();
  const domainsQuery = useDomains(false);
  const blocksQuery = useScheduleBlocks();
  const pipelineQuery = useAllPipelineItems();
  const mutations = useScheduleBlockMutations();

  const timeZone = settingsQuery.data?.timezone ?? 'Asia/Kolkata';
  const zonedNow = getZonedParts(new Date(), timeZone);
  const todayStr = getTodayStr(timeZone);
  const defaultLectureReminder = settingsQuery.data?.default_lecture_reminder ?? 15;
  const defaultFocusReminder = settingsQuery.data?.default_focus_reminder ?? 10;

  const [blockFilter, setBlockFilter] = useState<BlockTypeFilter>('all');
  const [selectedDow, setSelectedDow] = useState<number>(zonedNow.pgDow);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState<ScheduleBlock | null>(null);
  const [modalDefaultDow, setModalDefaultDow] = useState<number>(zonedNow.pgDow);
  const [modalDefaultStart, setModalDefaultStart] = useState('10:00');
  const [modalDefaultEnd, setModalDefaultEnd] = useState('11:00');

  const domains = useMemo(() => domainsQuery.data ?? [], [domainsQuery.data]);
  const domainMap = useMemo(() => {
    const map = new Map<string, Domain>();
    for (const d of domains) map.set(d.id, d);
    return map;
  }, [domains]);

  const allBlocks = useMemo(() => blocksQuery.data ?? [], [blocksQuery.data]);
  const weekDays = useMemo(() => getCurrentWeekDaysMonSun(todayStr), [todayStr]);
  const weekDateSet = useMemo(() => new Set(weekDays.map((d) => d.dateStr)), [weekDays]);

  const filteredBlocks = useMemo(() => {
    if (blockFilter === 'all') return allBlocks;
    return allBlocks.filter((b) => b.block_type === blockFilter);
  }, [allBlocks, blockFilter]);

  // Map blocks into each day of the current week (recurring + one-off in this week)
  const blocksByDate = useMemo(() => {
    const map = new Map<string, ScheduleBlock[]>();
    for (const day of weekDays) {
      map.set(day.dateStr, []);
    }
    for (const block of filteredBlocks) {
      if (block.is_recurring && block.day_of_week !== null) {
        const matchDay = weekDays.find((d) => d.pgDow === block.day_of_week);
        if (matchDay !== undefined) {
          map.get(matchDay.dateStr)?.push(block);
        }
      } else if (block.specific_date !== null && weekDateSet.has(block.specific_date)) {
        map.get(block.specific_date)?.push(block);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.start_time.localeCompare(b.start_time));
    }
    return map;
  }, [filteredBlocks, weekDays, weekDateSet]);

  const totalWeeklyBlocks = useMemo(() => {
    let count = 0;
    for (const list of blocksByDate.values()) count += list.length;
    return count;
  }, [blocksByDate]);

  const recurringMinsPerWeek = useMemo(() => {
    let mins = 0;
    for (const block of allBlocks) {
      if (!block.is_recurring) continue;
      mins += Math.max(0, parseHHMMToMinutes(block.end_time) - parseHHMMToMinutes(block.start_time));
    }
    return mins;
  }, [allBlocks]);

  const recurringCount = useMemo(
    () => allBlocks.filter((b) => b.is_recurring).length,
    [allBlocks],
  );

  // Upcoming 60 days merged list: one-off schedule_blocks + pipeline_items deadlines
  const upcomingItems = useMemo(() => {
    const horizonEnd = addDaysToDateStr(todayStr, 60);
    const list: UpcomingItem[] = [];

    for (const block of allBlocks) {
      if (block.is_recurring || block.specific_date === null) continue;
      if (block.specific_date < todayStr || block.specific_date > horizonEnd) continue;
      const daysLeft = getDaysLeftFromDate(block.specific_date, todayStr) ?? 0;
      const domName = domainMap.get(block.domain_id)?.name ?? '';
      list.push({
        kind: 'block',
        id: `block-${block.id}`,
        dateStr: block.specific_date,
        title: block.title,
        subtitle: `${formatTime12h(block.start_time)} – ${formatTime12h(block.end_time)}${
          domName.length > 0 ? ` · ${domName}` : ''
        }`,
        badgeLabel: BLOCK_TYPE_LABEL[block.block_type],
        domainId: block.domain_id,
        daysLeft,
        block,
      });
    }

    for (const item of pipelineQuery.data ?? []) {
      if (item.deadline === null) continue;
      if (item.stage === 'rejected' || item.stage === 'completed') continue;
      if (item.deadline < todayStr || item.deadline > horizonEnd) continue;
      const daysLeft = getDaysLeftFromDate(item.deadline, todayStr) ?? 0;
      list.push({
        kind: 'pipeline',
        id: `pipe-${item.id}`,
        dateStr: item.deadline,
        title: `${item.organization} — ${item.title}`,
        subtitle: domainMap.get(item.domain_id)?.name ?? 'Pipeline',
        badgeLabel: PIPELINE_TYPE_LABEL[item.item_type],
        domainId: item.domain_id,
        daysLeft,
      });
    }

    list.sort((a, b) => {
      if (a.dateStr !== b.dateStr) return a.dateStr.localeCompare(b.dateStr);
      return a.title.localeCompare(b.title);
    });
    return list;
  }, [allBlocks, pipelineQuery.data, todayStr, domainMap]);

  const semester = getSemesterProgress(
    settingsQuery.data?.semester_start_date ?? null,
    settingsQuery.data?.semester_exam_date ?? null,
    todayStr,
  );
  const semesterName = settingsQuery.data?.semester_name ?? 'Current Semester';
  const examDate = settingsQuery.data?.semester_exam_date ?? null;
  const nextMilestone = upcomingItems[0] ?? null;

  const selectedDayInfo = weekDays.find((d) => d.pgDow === selectedDow) ?? weekDays[0];
  const selectedDayBlocks =
    selectedDayInfo !== undefined ? (blocksByDate.get(selectedDayInfo.dateStr) ?? []) : [];

  const openCreateModal = (dow = selectedDow, startHHMM = '10:00'): void => {
    const startMins = parseHHMMToMinutes(startHHMM);
    const endMins = Math.min(23 * 60 + 30, startMins + 60);
    setEditingBlock(null);
    setModalDefaultDow(dow);
    setModalDefaultStart(startHHMM);
    setModalDefaultEnd(formatMinutesToHHMM(endMins));
    setModalOpen(true);
  };

  const openEditModal = (block: ScheduleBlock): void => {
    setEditingBlock(block);
    setModalDefaultDow(block.day_of_week ?? selectedDow);
    setModalDefaultStart(block.start_time);
    setModalDefaultEnd(block.end_time);
    setModalOpen(true);
  };

  const handleToggleReminder = (block: ScheduleBlock): void => {
    const nextReminder =
      block.reminder_mins_before !== null
        ? null
        : block.block_type === 'lecture'
          ? defaultLectureReminder
          : defaultFocusReminder;
    mutations.updateBlock.mutate({
      blockId: block.id,
      input: { reminder_mins_before: nextReminder },
      toastMessage:
        nextReminder !== null
          ? `Reminder set (${String(nextReminder)}m before)`
          : 'Reminder turned off',
    });
  };

  const filterOptions: readonly { readonly id: BlockTypeFilter; readonly label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'lecture', label: 'Lecture' },
    { id: 'focus', label: 'Focus' },
    { id: 'exam', label: 'Exam' },
    { id: 'event', label: 'Event' },
  ];

  return (
    <section className="flex flex-col gap-6">
      <div className="stagger-enter flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-editorial hidden text-[34px] leading-[38px] text-[var(--text-primary)] md:block">
          Weekly <em className="text-[var(--accent-text)]">schedule.</em>
        </h1>

        <button
          type="button"
          onClick={() => {
            openCreateModal(selectedDow);
          }}
          className="tactile-press inline-flex h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] sm:w-auto md:h-9"
        >
          <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>Add block</span>
        </button>
      </div>

      {/* Semester & Milestone Countdown Row */}
      <div className="no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:pb-0 lg:grid-cols-3">
        {/* Card 1: Semester Countdown */}
        <article className="editorial-card editorial-card-lift stagger-enter stagger-1 flex w-[min(280px,80vw)] shrink-0 snap-start flex-col justify-between gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 sm:w-auto">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
              {semesterName}
            </span>
            {semester !== null ? (
              <span className="tnum shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] leading-[14px] font-medium text-[var(--accent-text)]">
                Week {String(semester.currentWeek)} of {String(semester.totalWeeks)}
              </span>
            ) : null}
          </div>

          {semester !== null ? (
            <>
              <p className="tnum text-[24px] leading-[32px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                {semester.hasEnded
                  ? 'Completed'
                  : semester.daysLeft === 0
                    ? 'Exam today'
                    : `${String(semester.daysLeft)} days left`}
              </p>
              <div className="flex flex-col gap-1.5">
                <div className="h-[4px] w-full overflow-hidden rounded-full bg-[var(--bg-recessed)]">
                  <div
                    className="progress-fill-grow h-full rounded-full bg-[var(--accent)]"
                    style={{ width: `${String(Math.round(semester.percentComplete))}%` }}
                  />
                </div>
                {examDate !== null ? (
                  <span className="tnum text-[12px] leading-[16px] text-[var(--text-muted)]">
                    Target: {formatShortDate(examDate)}
                  </span>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <p className="tnum text-[24px] leading-[32px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                Unset
              </p>
              <p className="text-[12px] leading-[16px] text-[var(--text-secondary)]">
                Add term dates in Settings
              </p>
            </>
          )}
        </article>

        {/* Card 2: Next Upcoming Milestone */}
        <article className="editorial-card editorial-card-lift stagger-enter stagger-2 flex w-[min(280px,80vw)] shrink-0 snap-start flex-col justify-between gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 sm:w-auto">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
              Next milestone
            </span>
            {nextMilestone !== null ? (
              <span className="rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] leading-[14px] font-medium text-[var(--text-secondary)]">
                {nextMilestone.badgeLabel}
              </span>
            ) : null}
          </div>

          {nextMilestone !== null ? (
            <>
              <p className="tnum text-[24px] leading-[32px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                {formatDaysLeft(nextMilestone.daysLeft) ?? formatShortDate(nextMilestone.dateStr)}
              </p>
              <p className="truncate text-[12px] leading-[16px] text-[var(--text-secondary)]">
                {nextMilestone.title} · {formatShortDate(nextMilestone.dateStr)}
              </p>
            </>
          ) : (
            <>
              <p className="tnum text-[24px] leading-[32px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                —
              </p>
              <p className="text-[12px] leading-[16px] text-[var(--text-secondary)]">
                Nothing scheduled ahead
              </p>
            </>
          )}
        </article>

        {/* Card 3: Weekly Recurring Load */}
        <article className="editorial-card editorial-card-lift stagger-enter stagger-3 flex w-[min(280px,80vw)] shrink-0 snap-start flex-col justify-between gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 sm:w-auto">
          <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
            Weekly routine
          </span>
          <p className="tnum text-[24px] leading-[32px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
            {formatHours(recurringMinsPerWeek)}
          </p>
          <p className="tnum text-[12px] leading-[16px] text-[var(--text-secondary)]">
            {String(recurringCount)} recurring {recurringCount === 1 ? 'block' : 'blocks'}
          </p>
        </article>
      </div>

      {/* Weekly Timetable */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Weekly timetable
          </h2>

          <div
            className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0"
            role="group"
            aria-label="Filter schedule blocks by type"
          >
            {filterOptions.map((opt) => {
              const active = blockFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setBlockFilter(opt.id);
                  }}
                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border px-3 text-[12px] leading-[16px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[32px] md:min-w-0"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-panel)',
                    color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {blocksQuery.isError ? (
          <WidgetError
            message={blocksQuery.error.message || 'Unable to load schedule blocks'}
            onRetry={() => {
              void blocksQuery.refetch();
            }}
          />
        ) : blocksQuery.isLoading && allBlocks.length === 0 ? (
          <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-[13px] text-[var(--text-muted)]">
            Loading timetable…
          </div>
        ) : isDesktop ? (
          /* Desktop (>= 768px): 7-column Mon–Sun grid (44px/hr) */
          totalWeeklyBlocks === 0 ? (
            <EmptyState
              art="schedule"
              message={
                blockFilter === 'all' || allBlocks.length === 0
                  ? 'No blocks scheduled'
                  : `No ${BLOCK_TYPE_LABEL[blockFilter].toLowerCase()} blocks this week`
              }
              action={
                <button
                  type="button"
                  onClick={() => {
                    openCreateModal(zonedNow.pgDow);
                  }}
                  className="tactile-press hover-surface-border-focus inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] font-medium text-[var(--text-primary)]"
                >
                  <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span>Add block</span>
                </button>
              }
            />
          ) : (
            <div className="editorial-card stagger-enter stagger-2 overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)]">
              {/* Day Header Row */}
              <div className="grid grid-cols-[52px_repeat(7,minmax(0,1fr))] border-b border-[var(--border-hairline)] bg-[var(--bg-recessed)]">
                <div className="p-2" aria-hidden="true" />
                {weekDays.map((day) => (
                  <div
                    key={day.dateStr}
                    className="flex flex-col items-center justify-center border-l border-[var(--border-hairline)] py-2"
                  >
                    <span
                      className="text-[11px] leading-[14px] font-medium uppercase"
                      style={{ color: day.isToday ? 'var(--accent-text)' : 'var(--text-secondary)' }}
                    >
                      {day.shortLabel}
                    </span>
                    <span
                      className={[
                        'tnum mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-medium',
                        day.isToday
                          ? 'bg-[var(--accent)] text-[var(--accent-on-primary)]'
                          : 'text-[var(--text-primary)]',
                      ].join(' ')}
                    >
                      {day.dayNum}
                    </span>
                  </div>
                ))}
              </div>

              {/* Hourly Grid Body */}
              <div
                className="relative grid grid-cols-[52px_repeat(7,minmax(0,1fr))]"
                style={{ height: `${String(GRID_HEIGHT_PX)}px` }}
              >
                {/* Hour Labels */}
                <div className="relative select-none">
                  {HOURS.map((hour) => (
                    <div
                      key={hour}
                      className="tnum absolute right-2 text-[11px] leading-[14px] text-[var(--text-muted)]"
                      style={{ top: `${String((hour - START_HOUR) * HOUR_HEIGHT_PX + 2)}px` }}
                    >
                      {formatHourLabel(hour)}
                    </div>
                  ))}
                </div>

                {/* Day Columns */}
                {weekDays.map((day) => {
                  const dayBlocks = blocksByDate.get(day.dateStr) ?? [];
                  return (
                    <div
                      key={day.dateStr}
                      className="relative border-l border-[var(--border-hairline)]"
                    >
                      {/* Hour guide lines (clickable to quick-add) */}
                      {HOURS.map((hour) => (
                        <button
                          key={hour}
                          type="button"
                          aria-label={`Add block on ${day.shortLabel} at ${formatHourLabel(hour)}`}
                          onClick={() => {
                            openCreateModal(day.pgDow, `${String(hour).padStart(2, '0')}:00`);
                          }}
                          className="block w-full cursor-pointer border-b border-[var(--border-hairline)] bg-transparent text-left transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)]"
                          style={{ height: `${String(HOUR_HEIGHT_PX)}px` }}
                        />
                      ))}

                      {/* Positioned Blocks */}
                      {dayBlocks.map((block) => {
                        const bounds = getBlockBounds(block.start_time, block.end_time);
                        if (bounds === null) return null;
                        const color = domainMap.get(block.domain_id)?.color_token ?? '#5B84B1';
                        const isFocus = block.block_type === 'focus';

                        return (
                          <button
                            key={block.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(block);
                            }}
                            title={`${block.title} (${formatTime12h(block.start_time)} – ${formatTime12h(block.end_time)})`}
                            className="absolute right-1 left-1 z-10 flex cursor-pointer flex-col overflow-hidden rounded-[6px] px-1.5 py-1 text-left transition-opacity duration-[120ms] ease-[var(--ease-crisp)] hover:opacity-90"
                            style={{
                              top: `${String(bounds.top + 1)}px`,
                              height: `${String(Math.max(24, bounds.height - 2))}px`,
                              backgroundColor: isFocus
                                ? 'var(--bg-recessed)'
                                : hexToRgba(color, 0.14),
                              borderLeft: `2px solid ${color}`,
                              borderTop: isFocus ? `1px dashed ${hexToRgba(color, 0.6)}` : undefined,
                              borderRight: isFocus ? `1px dashed ${hexToRgba(color, 0.6)}` : undefined,
                              borderBottom: isFocus ? `1px dashed ${hexToRgba(color, 0.6)}` : undefined,
                            }}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="tnum truncate text-[10px] leading-[12px] text-[var(--text-secondary)]">
                                {block.start_time}
                              </span>
                              {block.reminder_mins_before !== null ? (
                                <Bell
                                  size={10}
                                  strokeWidth={2}
                                  className="shrink-0 text-[var(--text-secondary)]"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </div>
                            <span className="truncate text-[11px] leading-[14px] font-medium text-[var(--text-primary)]">
                              {block.title}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          )
        ) : (
          /* Mobile (< 768px): Horizontal day-pill strip + single-day 64px rows */
          <div className="flex flex-col gap-3">
            <div
              className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1"
              role="tablist"
              aria-label="Select day of week"
            >
              {weekDays.map((day) => {
                const active = selectedDow === day.pgDow;
                const hasBlocks = (blocksByDate.get(day.dateStr)?.length ?? 0) > 0;
                return (
                  <button
                    key={day.dateStr}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSelectedDow(day.pgDow);
                    }}
                    className="flex min-h-[52px] min-w-[46px] flex-1 shrink-0 cursor-pointer flex-col items-center justify-center rounded-[6px] border px-2 py-1 transition-colors duration-[120ms] ease-[var(--ease-crisp)]"
                    style={{
                      borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-panel)',
                      color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                    }}
                  >
                    <span className="text-[11px] leading-[14px] font-medium">{day.shortLabel}</span>
                    <span className="tnum text-[13px] leading-[16px] font-semibold">
                      {day.dayNum}
                    </span>
                    <span
                      aria-hidden="true"
                      className="mt-0.5 h-1 w-1 rounded-full"
                      style={{
                        backgroundColor: hasBlocks
                          ? active
                            ? 'var(--accent)'
                            : 'var(--text-muted)'
                          : 'transparent',
                      }}
                    />
                  </button>
                );
              })}
            </div>

            {selectedDayBlocks.length === 0 ? (
              <EmptyState
                art="schedule"
                message="No blocks scheduled"
                action={
                  <button
                    type="button"
                    onClick={() => {
                      openCreateModal(selectedDow);
                    }}
                    className="tactile-press hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] font-medium text-[var(--text-primary)]"
                  >
                    <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
                    <span>Add block</span>
                  </button>
                }
              />
            ) : (
              <ul className="m-0 list-none divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-0">
                {selectedDayBlocks.map((block) => {
                  const domain = domainMap.get(block.domain_id);
                  const color = domain?.color_token ?? '#5B84B1';
                  const hasReminder = block.reminder_mins_before !== null;
                  const loc = block.location_or_link;
                  const locIsUrl = loc !== null && isExternalUrl(loc);

                  return (
                    <li
                      key={block.id}
                      className="flex min-h-[64px] items-stretch gap-3 px-4 py-3"
                    >
                      <span
                        aria-hidden="true"
                        className="w-[2px] shrink-0 rounded-full"
                        style={{ backgroundColor: color }}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="tnum text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
                            {block.start_time} – {block.end_time}
                          </span>
                          <span className="rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] leading-[14px] text-[var(--text-secondary)]">
                            {BLOCK_TYPE_LABEL[block.block_type]}
                          </span>
                          {!block.is_recurring ? (
                            <span
                              className="rounded-full px-2 py-0.5 text-[11px] leading-[14px] font-medium"
                              style={{
                                backgroundColor: 'var(--status-slipping-soft)',
                                color: 'var(--status-slipping-text)',
                              }}
                            >
                              Once
                            </span>
                          ) : null}
                        </div>

                        <p className="mt-1 text-[14px] leading-[20px] font-medium text-[var(--text-primary)]">
                          {block.title}
                        </p>

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] leading-[16px] text-[var(--text-muted)]">
                          {domain !== undefined ? <span>{domain.name}</span> : null}
                          {loc !== null && loc.length > 0 ? (
                            locIsUrl ? (
                              <a
                                href={loc}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[44px] items-center gap-1 text-[var(--accent-text)] hover:underline"
                              >
                                <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
                                <span>Join link</span>
                              </a>
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <MapPin size={12} strokeWidth={1.75} aria-hidden="true" />
                                <span>{loc}</span>
                              </span>
                            )
                          ) : null}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center">
                        <button
                          type="button"
                          onClick={() => {
                            handleToggleReminder(block);
                          }}
                          aria-label={
                            hasReminder
                              ? `Disable reminder for "${block.title}"`
                              : `Enable reminder for "${block.title}"`
                          }
                          aria-pressed={hasReminder}
                          className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)]"
                          style={{
                            color: hasReminder ? 'var(--accent-text)' : 'var(--text-muted)',
                          }}
                        >
                          {hasReminder ? (
                            <Bell size={16} strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <BellOff size={16} strokeWidth={1.75} aria-hidden="true" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            openEditModal(block);
                          }}
                          aria-label={`Edit "${block.title}"`}
                          className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)]"
                        >
                          <Pencil size={15} strokeWidth={1.75} aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            mutations.archiveBlock.mutate(block);
                          }}
                          aria-label={`Archive "${block.title}"`}
                          className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] hover:bg-[var(--bg-recessed)]"
                          style={{ color: 'var(--status-ignored-text)' }}
                        >
                          <Trash2 size={15} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Upcoming (Next 60 Days) */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <CalendarDays size={16} strokeWidth={1.75} className="text-[var(--text-secondary)]" aria-hidden="true" />
          <h2 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Upcoming (next 60 days)
          </h2>
        </div>

        {upcomingItems.length === 0 ? (
          <EmptyState art="horizon" message="Nothing scheduled ahead" />
        ) : (
          <ul className="m-0 list-none divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-0">
            {upcomingItems.map((item) => {
              const color = domainMap.get(item.domainId)?.color_token ?? '#5B84B1';
              const daysLabel = formatDaysLeft(item.daysLeft) ?? formatShortDate(item.dateStr);
              const content = (
                <div className="flex w-full min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="h-[6px] w-[6px] shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] leading-[20px] font-medium text-[var(--text-primary)]">
                        {item.title}
                      </p>
                      <p className="truncate text-[12px] leading-[16px] text-[var(--text-secondary)]">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 pl-[18px] sm:flex-col sm:items-end sm:gap-0.5 sm:pl-0">
                    <span className="rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] leading-[14px] font-medium text-[var(--text-secondary)]">
                      {item.badgeLabel}
                    </span>
                    <span className="tnum text-[12px] leading-[16px] text-[var(--text-secondary)]">
                      {formatShortDate(item.dateStr)} · {daysLabel}
                    </span>
                  </div>
                </div>
              );

              if (item.kind === 'pipeline') {
                return (
                  <li key={item.id}>
                    <Link
                      to={`/domains/${item.domainId}?tab=pipeline`}
                      className="flex min-h-[64px] items-center justify-between gap-3 px-4 py-3 transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)]"
                    >
                      {content}
                    </Link>
                  </li>
                );
              }

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (item.block !== undefined) openEditModal(item.block);
                    }}
                    className="flex min-h-[64px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)]"
                  >
                    {content}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {modalOpen ? (
        <ScheduleBlockModal
          block={editingBlock}
          domains={domains}
          defaultDow={modalDefaultDow}
          todayStr={todayStr}
          defaultLectureReminder={defaultLectureReminder}
          defaultFocusReminder={defaultFocusReminder}
          defaultStartTime={modalDefaultStart}
          defaultEndTime={modalDefaultEnd}
          isSaving={mutations.createBlock.isPending || mutations.updateBlock.isPending}
          onClose={() => {
            setModalOpen(false);
            setEditingBlock(null);
          }}
          onCreate={async (input) => {
            await mutations.createBlock.mutateAsync(input);
          }}
          onUpdate={async (blockId, input) => {
            await mutations.updateBlock.mutateAsync({ blockId, input });
          }}
          onArchive={(block) => {
            mutations.archiveBlock.mutate(block);
          }}
        />
      ) : null}
    </section>
  );
}
