import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react';
import { createDomain } from '../../api/domains';
import { createGoal } from '../../api/goals';
import { createPipelineItem } from '../../api/pipeline';
import { queryKeys } from '../../api/queryKeys';
import { createScheduleBlock } from '../../api/schedule';
import { createTimeSession } from '../../api/sessions';
import { createTask } from '../../api/tasks';
import { createTrackerEntry, fetchDomainTrackers } from '../../api/trackers';
import { useToast } from '../../hooks/toastContext';
import { emitScheduleBlocksChanged } from '../../hooks/useNotificationSync';
import { useSettings } from '../../hooks/useTodayData';
import type { QuickAddEntity } from '../../lib/constants';
import {
  buildIsoInTimezone,
  formatMinutesToHHMM,
  getTodayStr,
  getZonedParts,
  parseHHMMToMinutes,
} from '../../lib/date';
import { DOMAIN_COLOR_SWATCHES, DOMAIN_ICON_OPTIONS } from '../../lib/domainIcons';
import type {
  BlockType,
  Domain,
  GoalHorizon,
  PipelineItemType,
  PipelineStage,
  TaskHorizon,
  TaskPriority,
} from '../../types/api';

interface QuickAddModalProps {
  readonly open: boolean;
  readonly initialEntity: QuickAddEntity;
  readonly domains: readonly Domain[];
  readonly onClose: () => void;
}

const ENTITY_OPTIONS: readonly { readonly id: QuickAddEntity; readonly label: string }[] = [
  { id: 'task', label: 'Task' },
  { id: 'schedule_block', label: 'Schedule Block' },
  { id: 'time_session', label: 'Log Time' },
  { id: 'tracker_entry', label: 'Tracker Entry' },
  { id: 'goal', label: 'Goal' },
  { id: 'pipeline_item', label: 'Pipeline' },
  { id: 'domain', label: 'Domain' },
];

const DOW_OPTIONS: readonly { readonly value: number; readonly label: string }[] = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
];

const PIPELINE_STAGES: readonly { readonly value: PipelineStage; readonly label: string }[] = [
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value:  'test', label: 'Test' },
  { value: 'interview', label: 'Interview' },
  { value: 'offer', label: 'Offer' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'completed', label: 'Completed' },
];

const INPUT_CLS =
  'h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none md:h-10';
const LABEL_CLS = 'text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]';

export function QuickAddModal({ open, initialEntity, domains, onClose }: QuickAddModalProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const settingsQuery = useSettings();

  const timeZone = settingsQuery.data?.timezone ?? 'Asia/Kolkata';
  const defaultLectureReminder = settingsQuery.data?.default_lecture_reminder ?? 15;
  const defaultFocusReminder = settingsQuery.data?.default_focus_reminder ?? 10;

  const [entity, setEntity] = useState<QuickAddEntity>(initialEntity);
  const [domainId, setDomainId] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Task fields
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskHorizon, setTaskHorizon] = useState<TaskHorizon>('today');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskEstMins, setTaskEstMins] = useState('');
  const [taskNotes, setTaskNotes] = useState('');

  // Schedule block fields
  const [blockTitle, setBlockTitle] = useState('');
  const [blockType, setBlockType] = useState<BlockType>('focus');
  const [blockRecurring, setBlockRecurring] = useState(true);
  const [blockDow, setBlockDow] = useState(1);
  const [blockDate, setBlockDate] = useState('');
  const [blockStart, setBlockStart] = useState('10:00');
  const [blockEnd, setBlockEnd] = useState('11:00');
  const [blockLocation, setBlockLocation] = useState('');
  const [blockReminder, setBlockReminder] = useState(String(defaultFocusReminder));

  // Log Time fields
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionDate, setSessionDate] = useState('');
  const [sessionStartTime, setSessionStartTime] = useState('09:00');
  const [sessionDuration, setSessionDuration] = useState('45');
  const [sessionNotes, setSessionNotes] = useState('');

  // Tracker entry fields
  const [trackerId, setTrackerId] = useState('');
  const [trackerValue, setTrackerValue] = useState('');
  const [trackerBoolValue, setTrackerBoolValue] = useState<1 | 0>(1);
  const [trackerNote, setTrackerNote] = useState('');

  // Goal fields
  const [goalTitle, setGoalTitle] = useState('');
  const [goalHorizon, setGoalHorizon] = useState<GoalHorizon>('month');
  const [goalTargetDate, setGoalTargetDate] = useState('');
  const [goalTargetValue, setGoalTargetValue] = useState('');
  const [goalCurrentValue, setGoalCurrentValue] = useState('0');
  const [goalUnit, setGoalUnit] = useState('');
  const [goalDescription, setGoalDescription] = useState('');

  // Pipeline fields
  const [pipeType, setPipeType] = useState<PipelineItemType>('job');
  const [pipeOrg, setPipeOrg] = useState('');
  const [pipeTitle, setPipeTitle] = useState('');
  const [pipeStage, setPipeStage] = useState<PipelineStage>('saved');
  const [pipeDeadline, setPipeDeadline] = useState('');
  const [pipeUrl, setPipeUrl] = useState('');
  const [pipeNotes, setPipeNotes] = useState('');

  // Domain fields
  const [domainName, setDomainName] = useState('');
  const [domainIcon, setDomainIcon] = useState('book-open');
  const [domainColor, setDomainColor] = useState(DOMAIN_COLOR_SWATCHES[5]?.hex ?? '#6B8FA3');
  const [domainHasPipeline, setDomainHasPipeline] = useState(false);

  const wasOpenRef = useRef(false);

  // Reset modal form cleanly only when transitioning closed -> open
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    const zoned = getZonedParts(new Date(), timeZone);
    const todayStr = zoned.dateStr;
    const defaultStartMins = Math.max(60, zoned.minutesFromMidnight - 45);
    const defaultBlockStartMins = Math.min(22 * 60, Math.max(6 * 60, (zoned.hour + 1) * 60));

    setEntity(initialEntity);
    setError(null);

    const preferredDomain =
      initialEntity === 'pipeline_item'
        ? (domains.find((d) => d.has_pipeline) ?? domains[0])
        : domains[0];
    setDomainId(preferredDomain?.id ?? '');

    setTaskTitle('');
    setTaskPriority('medium');
    setTaskHorizon('today');
    setTaskDueDate(todayStr);
    setTaskEstMins('');
    setTaskNotes('');

    setBlockTitle('');
    setBlockType('focus');
    setBlockRecurring(true);
    setBlockDow(zoned.pgDow);
    setBlockDate(todayStr);
    setBlockStart(formatMinutesToHHMM(defaultBlockStartMins));
    setBlockEnd(formatMinutesToHHMM(Math.min(23 * 60 + 45, defaultBlockStartMins + 60)));
    setBlockLocation('');
    setBlockReminder(String(defaultFocusReminder));

    setSessionTitle('');
    setSessionDate(todayStr);
    setSessionStartTime(formatMinutesToHHMM(defaultStartMins));
    setSessionDuration('45');
    setSessionNotes('');

    setTrackerId('');
    setTrackerValue('');
    setTrackerBoolValue(1);
    setTrackerNote('');

    setGoalTitle('');
    setGoalHorizon('month');
    setGoalTargetDate('');
    setGoalTargetValue('');
    setGoalCurrentValue('0');
    setGoalUnit('');
    setGoalDescription('');

    setPipeType('job');
    setPipeOrg('');
    setPipeTitle('');
    setPipeStage('saved');
    setPipeDeadline('');
    setPipeUrl('');
    setPipeNotes('');

    setDomainName('');
    setDomainIcon('book-open');
    const existingColors = new Set(domains.map((d) => d.color_token.toLowerCase()));
    const nextColor =
      DOMAIN_COLOR_SWATCHES.find((s) => !existingColors.has(s.hex.toLowerCase()))?.hex ??
      DOMAIN_COLOR_SWATCHES[domains.length % DOMAIN_COLOR_SWATCHES.length]?.hex ??
      '#6B8FA3';
    setDomainColor(nextColor);
    setDomainHasPipeline(false);
  }, [open, initialEntity, domains, timeZone, defaultFocusReminder]);

  // Populate domainId if domains finish loading after modal opened
  useEffect(() => {
    if (!open || domainId.length > 0 || domains.length === 0) return;
    const preferred =
      entity === 'pipeline_item'
        ? (domains.find((d) => d.has_pipeline) ?? domains[0])
        : domains[0];
    if (preferred !== undefined) {
      setDomainId(preferred.id);
    }
  }, [open, domainId, domains, entity]);

  // Escape key closes modal
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  const trackersQuery = useQuery({
    queryKey: queryKeys.trackers.byDomain(domainId, false),
    queryFn: ({ signal }) => fetchDomainTrackers(domainId, false, signal),
    enabled: open && entity === 'tracker_entry' && domainId.length > 0,
    staleTime: 30_000,
  });

  const domainTrackers = useMemo(() => trackersQuery.data ?? [], [trackersQuery.data]);
  const selectedTracker = domainTrackers.find((t) => t.id === trackerId) ?? domainTrackers[0];

  useEffect(() => {
    if (entity !== 'tracker_entry') return;
    const first = domainTrackers[0];
    if (first === undefined) {
      setTrackerId('');
      return;
    }
    if (!domainTrackers.some((t) => t.id === trackerId)) {
      setTrackerId(first.id);
    }
  }, [entity, domainTrackers, trackerId]);

  const submitMutation = useMutation({
    mutationFn: async (): Promise<string> => {
      if (entity === 'domain') {
        const trimmed = domainName.trim();
        if (trimmed.length === 0) throw new Error('Domain name is required');
        await createDomain({
          name: trimmed,
          icon: domainIcon,
          color_token: domainColor,
          has_pipeline: domainHasPipeline,
        });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.domains.all }),
          queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all }),
        ]);
        return `Created domain "${trimmed}"`;
      }

      if (domainId.length === 0) {
        throw new Error('Select a domain first');
      }

      switch (entity) {
        case 'task': {
          const trimmed = taskTitle.trim();
          if (trimmed.length === 0) throw new Error('Task title is required');
          const est = taskEstMins.trim().length > 0 ? Number(taskEstMins) : null;
          if (est !== null && (!Number.isFinite(est) || est <= 0)) {
            throw new Error('Estimated minutes must be positive');
          }
          await createTask({
            domain_id: domainId,
            title: trimmed,
            priority: taskPriority,
            horizon: taskHorizon,
            due_date: taskDueDate.trim().length > 0 ? taskDueDate.trim() : null,
            estimated_mins: est !== null ? Math.round(est) : null,
            notes: taskNotes.trim().length > 0 ? taskNotes.trim() : null,
          });
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }),
            queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all }),
          ]);
          return 'Task added';
        }

        case 'schedule_block': {
          const trimmed = blockTitle.trim();
          if (trimmed.length === 0) throw new Error('Block title is required');
          const startMins = parseHHMMToMinutes(blockStart);
          const endMins = parseHHMMToMinutes(blockEnd);
          if (endMins <= startMins) {
            throw new Error('End time must be after start time');
          }
          if (!blockRecurring && blockDate.trim().length === 0) {
            throw new Error('Pick a date for a one-off block');
          }
          const parsedReminder =
            blockReminder.trim().length > 0 ? Number(blockReminder) : null;
          if (
            parsedReminder !== null &&
            (!Number.isFinite(parsedReminder) || parsedReminder < 0 || parsedReminder > 1440)
          ) {
            throw new Error('Reminder must be 0–1440 minutes');
          }
          await createScheduleBlock({
            domain_id: domainId,
            title: trimmed,
            block_type: blockType,
            is_recurring: blockRecurring,
            day_of_week: blockRecurring ? blockDow : null,
            specific_date: blockRecurring ? null : blockDate.trim(),
            start_time: blockStart,
            end_time: blockEnd,
            location_or_link: blockLocation.trim().length > 0 ? blockLocation.trim() : null,
            reminder_mins_before: parsedReminder !== null ? Math.round(parsedReminder) : null,
          });
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: queryKeys.scheduleBlocks.all }),
            queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all }),
          ]);
          emitScheduleBlocksChanged();
          return 'Schedule block added';
        }

        case 'time_session': {
          const trimmed = sessionTitle.trim();
          if (trimmed.length === 0) throw new Error('Session title is required');
          const duration = Number(sessionDuration);
          if (!Number.isFinite(duration) || duration <= 0) {
            throw new Error('Duration must be at least 1 minute');
          }
          const safeDuration = Math.round(duration);
          const dateVal = sessionDate.trim().length > 0 ? sessionDate.trim() : getTodayStr(timeZone);
          const startedAtIso = buildIsoInTimezone(dateVal, sessionStartTime, timeZone);
          const endedAtMs = Date.parse(startedAtIso) + safeDuration * 60_000;
          const endedAtIso = Number.isNaN(endedAtMs) ? null : new Date(endedAtMs).toISOString();

          await createTimeSession({
            domain_id: domainId,
            title: trimmed,
            started_at: startedAtIso,
            ended_at: endedAtIso,
            duration_mins: safeDuration,
            source: 'manual',
            notes: sessionNotes.trim().length > 0 ? sessionNotes.trim() : null,
          });
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: queryKeys.timeSessions.all }),
            queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all }),
          ]);
          return 'Time session logged';
        }

        case 'tracker_entry': {
          if (selectedTracker === undefined) {
            throw new Error('No tracker selected for this domain');
          }
          let numericVal: number;
          if (selectedTracker.metric_type === 'boolean') {
            numericVal = trackerBoolValue;
          } else {
            const parsed = Number(trackerValue);
            if (trackerValue.trim().length === 0 || !Number.isFinite(parsed) || parsed < 0) {
              throw new Error('Enter a valid non-negative value');
            }
            numericVal = parsed;
          }
          await createTrackerEntry(selectedTracker.id, {
            value_num: numericVal,
            note: trackerNote.trim().length > 0 ? trackerNote.trim() : null,
          });
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: queryKeys.trackers.all }),
            queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all }),
          ]);
          return `Logged "${selectedTracker.name}"`;
        }

        case 'goal': {
          const trimmed = goalTitle.trim();
          if (trimmed.length === 0) throw new Error('Goal title is required');
          const targetVal = goalTargetValue.trim().length > 0 ? Number(goalTargetValue) : null;
          if (targetVal !== null && (!Number.isFinite(targetVal) || targetVal < 0)) {
            throw new Error('Target value must be non-negative');
          }
          const currentVal = goalCurrentValue.trim().length > 0 ? Number(goalCurrentValue) : 0;
          if (!Number.isFinite(currentVal) || currentVal < 0) {
            throw new Error('Current value must be non-negative');
          }
          await createGoal({
            domain_id: domainId,
            title: trimmed,
            horizon: goalHorizon,
            target_date: goalTargetDate.trim().length > 0 ? goalTargetDate.trim() : null,
            target_value: targetVal,
            current_value: currentVal,
            unit: goalUnit.trim().length > 0 ? goalUnit.trim() : null,
            description: goalDescription.trim().length > 0 ? goalDescription.trim() : null,
          });
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: queryKeys.goals.all }),
            queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all }),
          ]);
          return 'Goal added';
        }

        case 'pipeline_item': {
          const org = pipeOrg.trim();
          const trimmed = pipeTitle.trim();
          if (org.length === 0) throw new Error('Organization is required');
          if (trimmed.length === 0) throw new Error('Role / title is required');
          const trimmedUrl = pipeUrl.trim();
          if (trimmedUrl.length > 0 && !/^https?:\/\//i.test(trimmedUrl)) {
            throw new Error('URL must start with http:// or https://');
          }
          await createPipelineItem({
            domain_id: domainId,
            item_type: pipeType,
            organization: org,
            title: trimmed,
            stage: pipeStage,
            deadline: pipeDeadline.trim().length > 0 ? pipeDeadline.trim() : null,
            url: trimmedUrl.length > 0 ? trimmedUrl : null,
            score_or_notes: pipeNotes.trim().length > 0 ? pipeNotes.trim() : null,
          });
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: queryKeys.pipelineItems.all }),
            queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all }),
          ]);
          return 'Pipeline item added';
        }
      }
    },
    onSuccess: (message) => {
      showToast({ message, tone: 'success', durationMs: 2_400 });
      onClose();
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Unable to save item');
    },
  });

  if (!open) return null;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    setError(null);
    submitMutation.mutate();
  };

  const handleSwitchEntity = (next: QuickAddEntity): void => {
    setEntity(next);
    setError(null);
    if (next === 'pipeline_item') {
      const pipelineDomain = domains.find((d) => d.has_pipeline);
      if (pipelineDomain !== undefined) {
        setDomainId(pipelineDomain.id);
      }
    }
  };

  const submitLabel =
    entity === 'domain'
      ? 'Create domain'
      : entity === 'time_session'
        ? 'Log time'
        : entity === 'tracker_entry'
          ? 'Log entry'
          : 'Add item';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-heading"
      onClick={() => {
        if (!submitMutation.isPending) onClose();
      }}
    >
      <div
        className="flex h-[100dvh] max-h-[100dvh] w-full min-w-0 flex-col overflow-hidden bg-[var(--bg-panel)] md:h-auto md:max-h-[90dvh] md:max-w-[560px] md:rounded-[8px] md:border md:border-[var(--border-hairline)]"
        style={{ boxShadow: 'var(--shadow-modal)' }}
        onClick={(event) => {
          event.stopPropagation();
        }}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 pb-3 md:px-6 md:pt-4"
          style={{ paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))' }}
        >
          <div className="flex items-center gap-2">
            <h2
              id="quick-add-heading"
              className="text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
            >
              Quick Add
            </h2>
            <kbd className="tnum hidden rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-1.5 py-0.5 text-[11px] leading-[14px] text-[var(--text-muted)] md:inline-block">
              N
            </kbd>
          </div>
          <button
            type="button"
            aria-label="Close quick add"
            onClick={onClose}
            className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:h-9 md:w-9"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Entity Selector */}
        <div
          role="tablist"
          aria-label="Item type"
          className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--border-hairline)] px-4 py-2 md:overflow-visible"
        >
          {ENTITY_OPTIONS.map((option) => {
            const active = entity === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  handleSwitchEntity(option.id);
                }}
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-[6px] border px-2 text-[12px] leading-[16px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[32px]"
                style={{
                  borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-6">
            {entity !== 'domain' ? (
              <label className="flex min-w-0 flex-col gap-1.5">
                <span className={LABEL_CLS}>Domain</span>
                <select
                  name="domain_id"
                  value={domainId}
                  onChange={(e) => {
                    setDomainId(e.target.value);
                  }}
                  className={INPUT_CLS}
                >
                  {domains.length === 0 ? <option value="">No domains yet</option> : null}
                  {domains.map((domain) => (
                    <option key={domain.id} value={domain.id}>
                      {domain.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {entity === 'task' ? (
              <>
                <label className="flex min-w-0 flex-col gap-1.5">
                  <span className={LABEL_CLS}>Title</span>
                  <input
                    autoFocus
                    name="task_title"
                    type="text"
                    value={taskTitle}
                    onChange={(e) => {
                      setTaskTitle(e.target.value);
                    }}
                    maxLength={200}
                    placeholder="Revise ML Unit 2 notes"
                    className={INPUT_CLS}
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Priority</span>
                    <select
                      name="task_priority"
                      value={taskPriority}
                      onChange={(e) => {
                        setTaskPriority(e.target.value as TaskPriority);
                      }}
                      className={INPUT_CLS}
                    >
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </label>

                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Horizon</span>
                    <select
                      name="task_horizon"
                      value={taskHorizon}
                      onChange={(e) => {
                        setTaskHorizon(e.target.value as TaskHorizon);
                      }}
                      className={INPUT_CLS}
                    >
                      <option value="today">Today</option>
                      <option value="week">Week</option>
                      <option value="month">Month</option>
                      <option value="year">Year</option>
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Due date</span>
                    <input
                      name="task_due_date"
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => {
                        setTaskDueDate(e.target.value);
                      }}
                      className={`${INPUT_CLS} tnum`}
                    />
                  </label>

                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Est. minutes</span>
                    <input
                      name="task_estimated_mins"
                      type="number"
                      min={1}
                      inputMode="numeric"
                      value={taskEstMins}
                      onChange={(e) => {
                        setTaskEstMins(e.target.value);
                      }}
                      placeholder="45"
                      className={`${INPUT_CLS} tnum`}
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLS}>Notes (optional)</span>
                  <textarea
                    name="task_notes"
                    rows={2}
                    value={taskNotes}
                    onChange={(e) => {
                      setTaskNotes(e.target.value);
                    }}
                    maxLength={4000}
                    className="w-full resize-y rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 py-2 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none"
                  />
                </label>
              </>
            ) : null}

            {entity === 'schedule_block' ? (
              <>
                <label className="flex min-w-0 flex-col gap-1.5">
                  <span className={LABEL_CLS}>Title</span>
                  <input
                    autoFocus
                    name="block_title"
                    type="text"
                    value={blockTitle}
                    onChange={(e) => {
                      setBlockTitle(e.target.value);
                    }}
                    maxLength={120}
                    placeholder="Machine Learning Lecture"
                    className={INPUT_CLS}
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Type</span>
                    <select
                      name="block_type"
                      value={blockType}
                      onChange={(e) => {
                        const next = e.target.value as BlockType;
                        setBlockType(next);
                        setBlockReminder(
                          String(next === 'lecture' ? defaultLectureReminder : defaultFocusReminder),
                        );
                      }}
                      className={INPUT_CLS}
                    >
                      <option value="lecture">Lecture</option>
                      <option value="focus">Focus</option>
                      <option value="exam">Exam</option>
                      <option value="event">Event</option>
                    </select>
                  </label>

                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Schedule</span>
                    <select
                      name="block_recurring"
                      value={blockRecurring ? 'recurring' : 'once'}
                      onChange={(e) => {
                        setBlockRecurring(e.target.value === 'recurring');
                      }}
                      className={INPUT_CLS}
                    >
                      <option value="recurring">Weekly recurring</option>
                      <option value="once">One-off date</option>
                    </select>
                  </label>
                </div>

                {blockRecurring ? (
                  <label className="flex flex-col gap-1.5">
                    <span className={LABEL_CLS}>Day of week</span>
                    <select
                      value={blockDow}
                      onChange={(e) => {
                        setBlockDow(Number(e.target.value));
                      }}
                      className={INPUT_CLS}
                    >
                      {DOW_OPTIONS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="flex flex-col gap-1.5">
                    <span className={LABEL_CLS}>Date</span>
                    <input
                      type="date"
                      value={blockDate}
                      onChange={(e) => {
                        setBlockDate(e.target.value);
                      }}
                      className={`${INPUT_CLS} tnum`}
                    />
                  </label>
                )}

                <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Start time</span>
                    <input
                      name="block_start_time"
                      type="time"
                      value={blockStart}
                      onChange={(e) => {
                        setBlockStart(e.target.value);
                      }}
                      className={`${INPUT_CLS} tnum`}
                    />
                  </label>

                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>End time</span>
                    <input
                      name="block_end_time"
                      type="time"
                      value={blockEnd}
                      onChange={(e) => {
                        setBlockEnd(e.target.value);
                      }}
                      className={`${INPUT_CLS} tnum`}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Room / link (optional)</span>
                    <input
                      name="block_location"
                      type="text"
                      value={blockLocation}
                      onChange={(e) => {
                        setBlockLocation(e.target.value);
                      }}
                      maxLength={500}
                      placeholder="Hall 204"
                      className={INPUT_CLS}
                    />
                  </label>

                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Reminder (mins before)</span>
                    <input
                      name="block_reminder"
                      type="number"
                      min={0}
                      max={1440}
                      inputMode="numeric"
                      value={blockReminder}
                      onChange={(e) => {
                        setBlockReminder(e.target.value);
                      }}
                      className={`${INPUT_CLS} tnum`}
                    />
                  </label>
                </div>
              </>
            ) : null}

            {entity === 'time_session' ? (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLS}>Session title</span>
                  <input
                    autoFocus
                    type="text"
                    value={sessionTitle}
                    onChange={(e) => {
                      setSessionTitle(e.target.value);
                    }}
                    maxLength={120}
                    placeholder="Deep coding on parser"
                    className={INPUT_CLS}
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Date</span>
                    <input
                      name="session_date"
                      type="date"
                      value={sessionDate}
                      onChange={(e) => {
                        setSessionDate(e.target.value);
                      }}
                      className={`${INPUT_CLS} tnum`}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className={LABEL_CLS}>Start</span>
                    <input
                      type="time"
                      value={sessionStartTime}
                      onChange={(e) => {
                        setSessionStartTime(e.target.value);
                      }}
                      className={`${INPUT_CLS} tnum`}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className={LABEL_CLS}>Minutes</span>
                    <input
                      type="number"
                      min={1}
                      inputMode="numeric"
                      value={sessionDuration}
                      onChange={(e) => {
                        setSessionDuration(e.target.value);
                      }}
                      className={`${INPUT_CLS} tnum`}
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLS}>Notes (optional)</span>
                  <textarea
                    rows={2}
                    value={sessionNotes}
                    onChange={(e) => {
                      setSessionNotes(e.target.value);
                    }}
                    maxLength={2000}
                    className="w-full resize-y rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 py-2 text-[14px] leading-[20px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none"
                  />
                </label>
              </>
            ) : null}

            {entity === 'tracker_entry' ? (
              trackersQuery.isLoading ? (
                <p className="text-[13px] leading-[18px] text-[var(--text-muted)]">
                  Loading trackers…
                </p>
              ) : domainTrackers.length === 0 ? (
                <p className="text-[13px] leading-[18px] text-[var(--text-secondary)]">
                  No trackers in this domain yet
                </p>
              ) : (
                <>
                  <label className="flex flex-col gap-1.5">
                    <span className={LABEL_CLS}>Tracker</span>
                    <select
                      value={selectedTracker?.id ?? ''}
                      onChange={(e) => {
                        setTrackerId(e.target.value);
                      }}
                      className={INPUT_CLS}
                    >
                      {domainTrackers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                          {t.unit !== null ? ` (${t.unit})` : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  {selectedTracker?.metric_type === 'boolean' ? (
                    <div className="flex flex-col gap-1.5">
                      <span className={LABEL_CLS}>Completed?</span>
                      <div className="grid grid-cols-2 gap-2">
                        {([1, 0] as const).map((val) => {
                          const selected = trackerBoolValue === val;
                          return (
                            <button
                              key={val}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => {
                                setTrackerBoolValue(val);
                              }}
                              className="min-h-[44px] cursor-pointer rounded-[6px] border text-[13px] leading-[18px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]"
                              style={{
                                borderColor: selected ? 'var(--accent)' : 'var(--border-hairline)',
                                backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-recessed)',
                                color: selected ? 'var(--accent-text)' : 'var(--text-secondary)',
                              }}
                            >
                              {val === 1 ? 'Yes (1)' : 'No (0)'}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <label className="flex flex-col gap-1.5">
                      <span className={LABEL_CLS}>
                        Value{selectedTracker?.unit !== null && selectedTracker?.unit !== undefined ? ` (${selectedTracker.unit})` : ''}
                      </span>
                      <input
                        autoFocus
                        type="number"
                        step="any"
                        min={0}
                        inputMode="decimal"
                        value={trackerValue}
                        onChange={(e) => {
                          setTrackerValue(e.target.value);
                        }}
                        placeholder="0"
                        className={`${INPUT_CLS} tnum`}
                      />
                    </label>
                  )}

                  <label className="flex flex-col gap-1.5">
                    <span className={LABEL_CLS}>Note (optional)</span>
                    <input
                      type="text"
                      value={trackerNote}
                      onChange={(e) => {
                        setTrackerNote(e.target.value);
                      }}
                      maxLength={500}
                      className={INPUT_CLS}
                    />
                  </label>
                </>
              )
            ) : null}

            {entity === 'goal' ? (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLS}>Goal title</span>
                  <input
                    autoFocus
                    type="text"
                    value={goalTitle}
                    onChange={(e) => {
                      setGoalTitle(e.target.value);
                    }}
                    maxLength={120}
                    placeholder="Finish 60 DSA problems"
                    className={INPUT_CLS}
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Horizon</span>
                    <select
                      name="goal_horizon"
                      value={goalHorizon}
                      onChange={(e) => {
                        setGoalHorizon(e.target.value as GoalHorizon);
                      }}
                      className={INPUT_CLS}
                    >
                      <option value="week">Week</option>
                      <option value="month">Month</option>
                      <option value="year">Year</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className={LABEL_CLS}>Target date</span>
                    <input
                      type="date"
                      value={goalTargetDate}
                      onChange={(e) => {
                        setGoalTargetDate(e.target.value);
                      }}
                      className={`${INPUT_CLS} tnum`}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Current</span>
                    <input
                      name="goal_current_value"
                      type="number"
                      step="any"
                      min={0}
                      inputMode="decimal"
                      value={goalCurrentValue}
                      onChange={(e) => {
                        setGoalCurrentValue(e.target.value);
                      }}
                      className={`${INPUT_CLS} tnum`}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className={LABEL_CLS}>Target</span>
                    <input
                      type="number"
                      step="any"
                      min={0}
                      inputMode="decimal"
                      value={goalTargetValue}
                      onChange={(e) => {
                        setGoalTargetValue(e.target.value);
                      }}
                      placeholder="100"
                      className={`${INPUT_CLS} tnum`}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className={LABEL_CLS}>Unit</span>
                    <input
                      type="text"
                      value={goalUnit}
                      onChange={(e) => {
                        setGoalUnit(e.target.value);
                      }}
                      maxLength={40}
                      placeholder="problems"
                      className={INPUT_CLS}
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLS}>Description (optional)</span>
                  <textarea
                    rows={2}
                    value={goalDescription}
                    onChange={(e) => {
                      setGoalDescription(e.target.value);
                    }}
                    maxLength={1000}
                    className="w-full resize-y rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 py-2 text-[14px] leading-[20px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none"
                  />
                </label>
              </>
            ) : null}

            {entity === 'pipeline_item' ? (
              <>
                <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Organization</span>
                    <input
                      autoFocus
                      name="pipeline_org"
                      type="text"
                      value={pipeOrg}
                      onChange={(e) => {
                        setPipeOrg(e.target.value);
                      }}
                      maxLength={120}
                      placeholder="Acme Labs"
                      className={INPUT_CLS}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className={LABEL_CLS}>Type</span>
                    <select
                      value={pipeType}
                      onChange={(e) => {
                        setPipeType(e.target.value as PipelineItemType);
                      }}
                      className={INPUT_CLS}
                    >
                      <option value="job">Job</option>
                      <option value="internship">Internship</option>
                      <option value="exam">Exam</option>
                      <option value="cert">Cert</option>
                      <option value="hackathon">Hackathon</option>
                    </select>
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLS}>Role / title</span>
                  <input
                    type="text"
                    value={pipeTitle}
                    onChange={(e) => {
                      setPipeTitle(e.target.value);
                    }}
                    maxLength={200}
                    placeholder="Backend Engineer Intern"
                    className={INPUT_CLS}
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className={LABEL_CLS}>Stage</span>
                    <select
                      name="pipeline_stage"
                      value={pipeStage}
                      onChange={(e) => {
                        setPipeStage(e.target.value as PipelineStage);
                      }}
                      className={INPUT_CLS}
                    >
                      {PIPELINE_STAGES.map((stage) => (
                        <option key={stage.value} value={stage.value}>
                          {stage.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className={LABEL_CLS}>Deadline</span>
                    <input
                      type="date"
                      value={pipeDeadline}
                      onChange={(e) => {
                        setPipeDeadline(e.target.value);
                      }}
                      className={`${INPUT_CLS} tnum`}
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLS}>URL (optional)</span>
                  <input
                    type="url"
                    value={pipeUrl}
                    onChange={(e) => {
                      setPipeUrl(e.target.value);
                    }}
                    maxLength={2000}
                    placeholder="https://…"
                    className={INPUT_CLS}
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLS}>Notes (optional)</span>
                  <textarea
                    rows={2}
                    value={pipeNotes}
                    onChange={(e) => {
                      setPipeNotes(e.target.value);
                    }}
                    maxLength={2000}
                    className="w-full resize-y rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 py-2 text-[14px] leading-[20px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none"
                  />
                </label>
              </>
            ) : null}

            {entity === 'domain' ? (
              <>
                <label className="flex flex-col gap-1.5">
                  <span className={LABEL_CLS}>Domain name</span>
                  <input
                    autoFocus
                    type="text"
                    value={domainName}
                    onChange={(e) => {
                      setDomainName(e.target.value);
                    }}
                    maxLength={60}
                    placeholder="Reading"
                    className={INPUT_CLS}
                  />
                </label>

                <div className="flex flex-col gap-2">
                  <span className={LABEL_CLS}>Color</span>
                  <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Domain color">
                    {DOMAIN_COLOR_SWATCHES.map((swatch) => {
                      const selected = domainColor.toLowerCase() === swatch.hex.toLowerCase();
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          aria-label={swatch.label}
                          aria-pressed={selected}
                          onClick={() => {
                            setDomainColor(swatch.hex);
                          }}
                          className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] border transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:h-9 md:w-9"
                          style={{
                            borderColor: selected ? 'var(--text-primary)' : 'var(--border-hairline)',
                            backgroundColor: selected ? 'var(--bg-recessed)' : 'transparent',
                          }}
                        >
                          <span
                            aria-hidden="true"
                            className="h-4 w-4 rounded-full"
                            style={{ backgroundColor: swatch.hex }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <span className={LABEL_CLS}>Icon</span>
                  <div className="grid grid-cols-6 gap-1 sm:grid-cols-8" role="group" aria-label="Domain icon">
                    {DOMAIN_ICON_OPTIONS.map((option) => {
                      const Icon = option.icon;
                      const selected = domainIcon === option.name;
                      return (
                        <button
                          key={option.name}
                          type="button"
                          title={option.label}
                          aria-label={option.label}
                          aria-pressed={selected}
                          onClick={() => {
                            setDomainIcon(option.name);
                          }}
                          className="flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[6px] border transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:h-9"
                          style={{
                            borderColor: selected ? 'var(--accent)' : 'var(--border-hairline)',
                            backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-recessed)',
                            color: selected ? 'var(--accent-text)' : 'var(--text-secondary)',
                          }}
                        >
                          <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3">
                  <input
                    type="checkbox"
                    checked={domainHasPipeline}
                    onChange={(e) => {
                      setDomainHasPipeline(e.target.checked);
                    }}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  <span className="text-[13px] leading-[18px] text-[var(--text-primary)]">
                    Enable Pipeline board (applications, exams, certifications)
                  </span>
                </label>
              </>
            ) : null}

            {error !== null ? (
              <p role="alert" className="text-[12px] leading-[16px]" style={{ color: 'var(--status-ignored-text)' }}>
                {error}
              </p>
            ) : null}
          </div>

          <div
            className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border-hairline)] px-4 pt-3 md:px-6 md:py-4"
            style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))' }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={submitMutation.isPending}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                submitMutation.isPending ||
                (entity !== 'domain' && domains.length === 0) ||
                (entity === 'tracker_entry' && selectedTracker === undefined)
              }
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] disabled:opacity-50 md:min-h-[36px]"
            >
              {submitMutation.isPending ? 'Saving…' : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
