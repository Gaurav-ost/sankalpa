import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ActionVerb, AiAction } from '../../types/api';

const DOW_LABELS: readonly string[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const IGNORED_DIFF_KEYS = new Set([
  'action_type',
  'domain_id',
  'task_id',
  'goal_id',
  'block_id',
  'tracker_id',
  'item_id',
  'temp_ref',
  'domain_ref',
  'id',
]);

const FIELD_LABELS: Readonly<Record<string, string>> = {
  title: 'Title',
  name: 'Name',
  domain_name: 'Domain',
  tracker_name: 'Tracker',
  organization: 'Organization',
  item_type: 'Type',
  block_type: 'Block type',
  status: 'Status',
  priority: 'Priority',
  horizon: 'Horizon',
  due_date: 'Due date',
  specific_date: 'Date',
  target_date: 'Target date',
  deadline: 'Deadline',
  day_of_week: 'Day',
  is_recurring: 'Recurring',
  start_time: 'Start time',
  end_time: 'End time',
  location_or_link: 'Location',
  reminder_mins_before: 'Reminder',
  duration_mins: 'Duration',
  estimated_mins: 'Estimate',
  value_num: 'Value',
  target_value: 'Target',
  current_value: 'Current',
  target_period: 'Period',
  unit: 'Unit',
  metric_type: 'Metric',
  stage: 'Stage',
  url: 'URL',
  score_or_notes: 'Notes',
  notes: 'Notes',
  description: 'Description',
  has_pipeline: 'Pipeline',
  color_token: 'Color',
  icon: 'Icon',
};

const VERB_STYLES: Readonly<
  Record<
    ActionVerb,
    {
      readonly borderVar: string;
      readonly softVar: string;
      readonly textVar: string;
    }
  >
> = {
  ADD: {
    borderVar: 'var(--status-growing)',
    softVar: 'var(--status-growing-soft)',
    textVar: 'var(--status-growing-text)',
  },
  EDIT: {
    borderVar: 'var(--status-slipping)',
    softVar: 'var(--status-slipping-soft)',
    textVar: 'var(--status-slipping-text)',
  },
  REMOVE: {
    borderVar: 'var(--status-ignored)',
    softVar: 'var(--status-ignored-soft)',
    textVar: 'var(--status-ignored-text)',
  },
};

function formatFieldValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (key === 'day_of_week' && typeof value === 'number') {
    return DOW_LABELS[value] ?? String(value);
  }
  if (key === 'duration_mins' || key === 'estimated_mins' || key === 'reminder_mins_before') {
    if (typeof value === 'number') return `${String(value)}m`;
    if (typeof value === 'string') return value;
    return JSON.stringify(value);
  }
  if (key === 'is_recurring' || key === 'has_pipeline') {
    return value === true ? 'Yes' : 'No';
  }
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function getDiffEntries(
  action: AiAction,
): Array<{ readonly key: string; readonly label: string; readonly oldVal: string; readonly newVal: string }> {
  const entries: Array<{
    readonly key: string;
    readonly label: string;
    readonly oldVal: string;
    readonly newVal: string;
  }> = [];
  const oldValues = action.old_values ?? {};
  const newValues = action.new_values;

  for (const [key, nextVal] of Object.entries(newValues)) {
    if (IGNORED_DIFF_KEYS.has(key)) continue;
    if (nextVal === undefined || nextVal === null) continue;
    const prevVal = oldValues[key];
    const oldStr = formatFieldValue(key, prevVal);
    const newStr = formatFieldValue(key, nextVal);
    if (oldStr === newStr && action.verb === 'EDIT') continue;
    entries.push({
      key,
      label: FIELD_LABELS[key] ?? key.replace(/_/g, ' '),
      oldVal: oldStr,
      newVal: newStr,
    });
  }
  return entries;
}

function getAddSummaryPairs(
  newValues: Readonly<Record<string, unknown>>,
): Array<{ readonly label: string; readonly value: string }> {
  const pairs: Array<{ readonly label: string; readonly value: string }> = [];
  const preferredOrder = [
    'domain_name',
    'tracker_name',
    'organization',
    'title',
    'name',
    'priority',
    'horizon',
    'due_date',
    'specific_date',
    'day_of_week',
    'start_time',
    'end_time',
    'duration_mins',
    'estimated_mins',
    'value_num',
    'target_value',
    'target_period',
    'stage',
    'item_type',
    'block_type',
    'target_date',
    'deadline',
    'location_or_link',
    'notes',
  ];
  const seen = new Set<string>();
  for (const key of preferredOrder) {
    const val = newValues[key];
    if (val === undefined || val === null || val === '') continue;
    seen.add(key);
    pairs.push({
      label: FIELD_LABELS[key] ?? key.replace(/_/g, ' '),
      value: formatFieldValue(key, val),
    });
  }
  for (const [key, val] of Object.entries(newValues)) {
    if (seen.has(key) || IGNORED_DIFF_KEYS.has(key)) continue;
    if (val === undefined || val === null || val === '') continue;
    pairs.push({
      label: FIELD_LABELS[key] ?? key.replace(/_/g, ' '),
      value: formatFieldValue(key, val),
    });
  }
  return pairs;
}

function getRemoveSnapshotText(oldValues: Readonly<Record<string, unknown>> | null): string | null {
  if (oldValues === null) return null;
  const parts: string[] = [];
  if (typeof oldValues.organization === 'string' && oldValues.organization.length > 0) {
    parts.push(oldValues.organization);
  }
  const mainTitle = oldValues.title ?? oldValues.name;
  if (typeof mainTitle === 'string' && mainTitle.length > 0) {
    parts.push(mainTitle);
  }
  if (typeof oldValues.day_of_week === 'number') {
    parts.push(DOW_LABELS[oldValues.day_of_week] ?? '');
  }
  if (typeof oldValues.start_time === 'string' && typeof oldValues.end_time === 'string') {
    parts.push(`${oldValues.start_time}–${oldValues.end_time}`);
  }
  if (typeof oldValues.due_date === 'string') {
    parts.push(`Due ${oldValues.due_date}`);
  }
  if (typeof oldValues.stage === 'string') {
    parts.push(`Stage: ${oldValues.stage}`);
  }
  const joined = parts.filter((p) => p.length > 0).join(' · ');
  return joined.length > 0 ? joined : null;
}

interface InlineActionEditorProps {
  readonly action: AiAction;
  readonly onChange: (patch: Record<string, unknown>) => void;
  readonly onDone: () => void;
}

function InlineActionEditor({ action, onChange, onDone }: InlineActionEditorProps) {
  const nv = action.new_values;
  const strVal = (key: string): string => (typeof nv[key] === 'string' ? nv[key] : '');
  const numVal = (key: string): string => (typeof nv[key] === 'number' ? String(nv[key]) : '');

  const hasTitle =
    'title' in nv ||
    action.action_type.includes('task') ||
    action.action_type.includes('goal') ||
    action.action_type.includes('block') ||
    action.action_type.includes('session') ||
    action.action_type.includes('pipeline');
  const hasName = 'name' in nv || action.action_type.includes('domain') || action.action_type.includes('tracker');
  const hasDueDate = 'due_date' in nv || action.action_type === 'create_task' || action.action_type === 'update_task';
  const hasPriority = 'priority' in nv || action.action_type === 'create_task' || action.action_type === 'update_task';
  const hasHorizon =
    'horizon' in nv ||
    action.action_type === 'create_task' ||
    action.action_type === 'update_task' ||
    action.action_type === 'create_goal' ||
    action.action_type === 'update_goal';
  const hasTimes =
    'start_time' in nv ||
    'end_time' in nv ||
    action.action_type === 'create_schedule_block' ||
    action.action_type === 'reschedule_block';
  const hasDuration = 'duration_mins' in nv || action.action_type === 'log_time_session';
  const hasValueNum = 'value_num' in nv || action.action_type === 'log_tracker_entry';
  const hasStage = 'stage' in nv || action.action_type === 'update_pipeline_item' || action.action_type === 'create_pipeline_item';

  const inputClass =
    'h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none md:h-9';

  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-[var(--border-hairline)] pt-3">
      {hasTitle && !hasName ? (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">Title</span>
          <input
            id={`diff-title-${action.id}`}
            name={`diff_title_${action.id}`}
            type="text"
            value={strVal('title')}
            onChange={(e) => {
              onChange({ title: e.target.value });
            }}
            className={inputClass}
          />
        </label>
      ) : null}

      {hasName ? (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">Name</span>
          <input
            id={`diff-name-${action.id}`}
            name={`diff_name_${action.id}`}
            type="text"
            value={strVal('name')}
            onChange={(e) => {
              onChange({ name: e.target.value });
            }}
            className={inputClass}
          />
        </label>
      ) : null}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {hasDueDate ? (
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">Due date</span>
            <input
              id={`diff-due-${action.id}`}
              name={`diff_due_${action.id}`}
              type="date"
              value={strVal('due_date')}
              onChange={(e) => {
                onChange({ due_date: e.target.value || undefined });
              }}
              className={`${inputClass} tnum`}
            />
          </label>
        ) : null}

        {hasPriority ? (
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">Priority</span>
            <select
              id={`diff-priority-${action.id}`}
              name={`diff_priority_${action.id}`}
              value={strVal('priority') || 'medium'}
              onChange={(e) => {
                onChange({ priority: e.target.value });
              }}
              className={inputClass}
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>
        ) : null}

        {hasHorizon ? (
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">Horizon</span>
            <select
              id={`diff-horizon-${action.id}`}
              name={`diff_horizon_${action.id}`}
              value={strVal('horizon') || 'today'}
              onChange={(e) => {
                onChange({ horizon: e.target.value });
              }}
              className={inputClass}
            >
              <option value="today">Today</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
              <option value="year">Year</option>
            </select>
          </label>
        ) : null}

        {hasTimes ? (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">Start time</span>
              <input
                id={`diff-start-${action.id}`}
                name={`diff_start_${action.id}`}
                type="time"
                value={strVal('start_time')}
                onChange={(e) => {
                  onChange({ start_time: e.target.value || undefined });
                }}
                className={`${inputClass} tnum`}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">End time</span>
              <input
                id={`diff-end-${action.id}`}
                name={`diff_end_${action.id}`}
                type="time"
                value={strVal('end_time')}
                onChange={(e) => {
                  onChange({ end_time: e.target.value || undefined });
                }}
                className={`${inputClass} tnum`}
              />
            </label>
          </>
        ) : null}

        {hasDuration ? (
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">Duration (mins)</span>
            <input
              id={`diff-duration-${action.id}`}
              name={`diff_duration_${action.id}`}
              type="number"
              min={1}
              max={1440}
              value={numVal('duration_mins')}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n) && n > 0) {
                  onChange({ duration_mins: Math.round(n) });
                }
              }}
              className={`${inputClass} tnum`}
            />
          </label>
        ) : null}

        {hasValueNum ? (
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">Value</span>
            <input
              id={`diff-value-${action.id}`}
              name={`diff_value_${action.id}`}
              type="number"
              min={0}
              step="any"
              value={numVal('value_num')}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n) && n >= 0) {
                  onChange({ value_num: n });
                }
              }}
              className={`${inputClass} tnum`}
            />
          </label>
        ) : null}

        {hasStage ? (
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">Stage</span>
            <select
              id={`diff-stage-${action.id}`}
              name={`diff_stage_${action.id}`}
              value={strVal('stage') || 'saved'}
              onChange={(e) => {
                onChange({ stage: e.target.value });
              }}
              className={inputClass}
            >
              <option value="saved">Saved</option>
              <option value="applied">Applied</option>
              <option value="test">Test</option>
              <option value="interview">Interview</option>
              <option value="offer">Offer</option>
              <option value="rejected">Rejected</option>
              <option value="completed">Completed</option>
            </select>
          </label>
        ) : null}
      </div>

      <div className="flex justify-end pt-1">
        <button
          type="button"
          onClick={onDone}
          className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[12px] font-medium text-[var(--text-primary)] md:min-h-[32px]"
        >
          Done editing
        </button>
      </div>
    </div>
  );
}

interface DiffConfirmationDrawerProps {
  readonly open: boolean;
  readonly transcript: string;
  readonly modelUsed: string;
  readonly warnings: readonly string[];
  readonly actions: readonly AiAction[];
  readonly rowErrors: Readonly<Record<string, string>>;
  readonly isCommitting: boolean;
  readonly isReparsing: boolean;
  readonly onUpdateAction: (id: string, patch: Record<string, unknown>) => void;
  readonly onReparse: (editedTranscript: string) => void;
  readonly onCommit: (selectedIds: readonly string[]) => void;
  readonly onClose: () => void;
}

export function DiffConfirmationDrawer({
  open,
  transcript,
  modelUsed,
  warnings,
  actions,
  rowErrors,
  isCommitting,
  isReparsing,
  onUpdateAction,
  onReparse,
  onCommit,
  onClose,
}: DiffConfirmationDrawerProps) {
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [editingTranscript, setEditingTranscript] = useState(false);
  const [draftTranscript, setDraftTranscript] = useState(transcript);

  // Sync selection defaults when action batch changes (auto-uncheck unknown_id rows)
  const actionIdsKey = useMemo(() => actions.map((a) => a.id).join('|'), [actions]);

  useEffect(() => {
    const next: Record<string, boolean> = {};
    for (const action of actions) {
      next[action.id] = action.warning !== 'unknown_id';
    }
    setSelectedMap(next);
    setEditingId(null);
  }, [actionIdsKey, actions]);

  useEffect(() => {
    setDraftTranscript(transcript);
    setEditingTranscript(false);
  }, [transcript]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !isCommitting) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, isCommitting, onClose]);

  if (!open) return null;

  const isTranscriptStale = draftTranscript.trim() !== transcript.trim();
  const totalCount = actions.length;
  const selectedIds = actions.filter((a) => selectedMap[a.id] === true).map((a) => a.id);
  const selectedCount = selectedIds.length;
  const hasErrors = Object.keys(rowErrors).length > 0;

  const toggleRow = (id: string): void => {
    setSelectedMap((prev) => ({
      ...prev,
      [id]: prev[id] !== true,
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-black/60 md:items-stretch"
      role="dialog"
      aria-modal="true"
      aria-labelledby="diff-drawer-title"
      onClick={() => {
        if (!isCommitting) onClose();
      }}
    >
      <div
        className="flex h-[92dvh] max-h-[100dvh] w-full flex-col overflow-hidden rounded-t-[8px] border-t border-[var(--border-hairline)] bg-[var(--bg-panel)] md:h-[100dvh] md:w-[560px] md:max-w-full md:rounded-none md:border-t-0 md:border-l"
        style={{ boxShadow: 'var(--shadow-modal)' }}
        onClick={(event) => {
          event.stopPropagation();
        }}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <h2
              id="diff-drawer-title"
              className="truncate text-[16px] leading-[24px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
            >
              Review changes
            </h2>
            {modelUsed.length > 0 && modelUsed !== 'none' ? (
              <span className="tnum hidden shrink-0 rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] leading-[16px] font-medium text-[var(--text-muted)] sm:inline">
                {modelUsed}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            disabled={isCommitting}
            onClick={onClose}
            aria-label="Close review drawer"
            className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] disabled:opacity-50 md:h-9 md:w-9"
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* Collapsible verbatim transcript */}
          <div className="border-b border-[var(--border-hairline)] px-4 py-3">
            <button
              type="button"
              aria-expanded={transcriptOpen}
              onClick={() => {
                setTranscriptOpen((prev) => !prev);
              }}
              className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 text-left md:min-h-[32px]"
            >
              <div className="min-w-0 flex-1">
                <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
                  Transcript
                </span>
                {!transcriptOpen && transcript.length > 0 ? (
                  <p className="m-0 truncate text-[13px] leading-[18px] text-[var(--text-primary)]">
                    &ldquo;{transcript}&rdquo;
                  </p>
                ) : null}
              </div>
              {transcriptOpen ? (
                <ChevronUp size={16} strokeWidth={1.75} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              ) : (
                <ChevronDown size={16} strokeWidth={1.75} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              )}
            </button>

            {transcriptOpen ? (
              <div className="mt-2 flex flex-col gap-2">
                {editingTranscript ? (
                  <>
                    <textarea
                      id="diff-transcript-editor"
                      name="diff_transcript_editor"
                      rows={3}
                      value={draftTranscript}
                      onChange={(e) => {
                        setDraftTranscript(e.target.value);
                      }}
                      className="w-full resize-none rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-2 text-[13px] leading-[18px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDraftTranscript(transcript);
                          setEditingTranscript(false);
                        }}
                        className="min-h-[44px] cursor-pointer rounded-[6px] px-3 text-[12px] font-medium text-[var(--text-secondary)] md:min-h-[32px]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={draftTranscript.trim().length === 0 || isReparsing}
                        onClick={() => {
                          onReparse(draftTranscript.trim());
                        }}
                        className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] bg-[var(--accent-button)] px-3 text-[12px] font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] disabled:opacity-50 md:min-h-[32px]"
                      >
                        <RotateCcw size={13} strokeWidth={1.75} aria-hidden="true" />
                        <span>{isReparsing ? 'Re-parsing…' : 'Re-parse'}</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <p className="m-0 min-w-0 flex-1 break-words text-[13px] leading-[18px] text-[var(--text-primary)]">
                      {transcript || 'No transcript'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTranscript(true);
                      }}
                      className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:min-h-[32px]"
                    >
                      <Pencil size={13} strokeWidth={1.75} aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>
                )}

                {isTranscriptStale ? (
                  <p
                    role="status"
                    className="m-0 text-[12px] leading-[16px]"
                    style={{ color: 'var(--status-slipping-text)' }}
                  >
                    Transcript edited — re-parse to refresh proposed actions.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Warnings banner */}
          {warnings.length > 0 ? (
            <div
              role="status"
              className="border-b border-[var(--border-hairline)] px-4 py-3 text-[12px] leading-[16px]"
              style={{
                backgroundColor: 'var(--status-slipping-soft)',
                color: 'var(--status-slipping-text)',
              }}
            >
              {warnings.map((warning, idx) => (
                <p key={idx} className="m-0 flex items-start gap-2">
                  <AlertCircle size={14} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{warning}</span>
                </p>
              ))}
            </div>
          ) : null}

          {hasErrors ? (
            <div
              role="alert"
              className="border-b border-[var(--border-hairline)] px-4 py-3 text-[12px] leading-[16px]"
              style={{
                backgroundColor: 'var(--status-ignored-soft)',
                color: 'var(--status-ignored-text)',
              }}
            >
              Some actions could not be applied. Valid sibling actions were saved. Review the errors below and retry.
            </div>
          ) : null}

          {/* Proposed action list (flat rows separated by 1px hairline — zero nested cards) */}
          <ul className="m-0 list-none divide-y divide-[var(--border-hairline)] p-0">
            {actions.map((action) => {
              const verbStyle = VERB_STYLES[action.verb];
              const checked = selectedMap[action.id] === true;
              const isEditing = editingId === action.id;
              const rowErr = rowErrors[action.id];
              const diffEntries = action.verb === 'EDIT' ? getDiffEntries(action) : [];
              const addPairs = action.verb === 'ADD' ? getAddSummaryPairs(action.new_values) : [];
              const removeText =
                action.verb === 'REMOVE' ? getRemoveSnapshotText(action.old_values) : null;

              return (
                <li
                  key={action.id}
                  className="flex items-start gap-1 py-3 pr-4 pl-2 transition-colors duration-[120ms] ease-[var(--ease-crisp)]"
                  style={{
                    borderLeft: `2px solid ${verbStyle.borderVar}`,
                    opacity: checked ? 1 : 0.6,
                  }}
                >
                  {/* 44×44 touch-target checkbox */}
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    aria-label={`${checked ? 'Exclude' : 'Include'} ${action.summary}`}
                    onClick={() => {
                      toggleRow(action.id);
                    }}
                    className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full"
                  >
                    <span
                      className="flex h-[20px] w-[20px] items-center justify-center rounded-[4px] border transition-colors duration-[120ms] ease-[var(--ease-crisp)]"
                      style={{
                        backgroundColor: checked ? 'var(--accent)' : 'transparent',
                        borderColor: checked ? 'var(--accent)' : 'var(--border-focus)',
                      }}
                    >
                      {checked ? (
                        <Check
                          size={13}
                          strokeWidth={2.5}
                          className="text-[var(--accent-on-primary)]"
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                  </button>

                  <div className="min-w-0 flex-1 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="tnum shrink-0 rounded-[4px] px-1.5 py-0.5 text-[11px] leading-[16px] font-semibold tracking-[0.04em]"
                          style={{
                            backgroundColor: verbStyle.softVar,
                            color: verbStyle.textVar,
                          }}
                        >
                          {action.verb}
                        </span>
                        <span className="truncate text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
                          {action.target_label}
                        </span>
                      </div>

                      {action.verb !== 'REMOVE' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(isEditing ? null : action.id);
                          }}
                          aria-label={`Edit ${action.summary}`}
                          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1 rounded-[6px] px-2 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:min-h-[32px] md:min-w-0"
                        >
                          <Pencil size={13} strokeWidth={1.75} aria-hidden="true" />
                          <span>{isEditing ? 'Close' : 'Edit'}</span>
                        </button>
                      ) : null}
                    </div>

                    <p className="m-0 mt-1 text-[14px] leading-[20px] text-[var(--text-primary)]">
                      {action.summary}
                    </p>

                    {/* ADD details */}
                    {action.verb === 'ADD' && addPairs.length > 0 && !isEditing ? (
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] leading-[16px] text-[var(--text-secondary)]">
                        {addPairs.map((pair) => (
                          <span key={pair.label} className="inline-flex items-center gap-1">
                            <span className="text-[var(--text-muted)]">{pair.label}:</span>
                            <span className="tnum text-[var(--text-primary)]">{pair.value}</span>
                          </span>
                        ))}
                      </div>
                    ) : null}

                    {/* EDIT Old → New diff from DB truth */}
                    {action.verb === 'EDIT' && !isEditing ? (
                      <div className="mt-2 flex flex-col gap-1 text-[12px] leading-[16px]">
                        {diffEntries.length > 0 ? (
                          diffEntries.map((entry) => (
                            <div
                              key={entry.key}
                              className="flex flex-wrap items-center gap-1.5"
                            >
                              <span className="text-[var(--text-muted)]">{entry.label}:</span>
                              <span className="tnum text-[var(--text-secondary)] line-through">
                                {entry.oldVal}
                              </span>
                              <ArrowRight
                                size={12}
                                strokeWidth={1.75}
                                className="shrink-0 text-[var(--status-slipping-text)]"
                                aria-hidden="true"
                              />
                              <span className="tnum font-medium text-[var(--text-primary)]">
                                {entry.newVal}
                              </span>
                            </div>
                          ))
                        ) : (
                          <span className="text-[var(--text-muted)]">
                            {action.old_values === null
                              ? 'Current record not found'
                              : 'No field differences detected'}
                          </span>
                        )}
                      </div>
                    ) : null}

                    {/* REMOVE soft-delete note + real DB snapshot */}
                    {action.verb === 'REMOVE' ? (
                      <div className="mt-2 flex flex-col gap-1 text-[12px] leading-[16px]">
                        {removeText !== null ? (
                          <span className="tnum text-[var(--text-secondary)]">{removeText}</span>
                        ) : null}
                        <span
                          className="inline-flex items-center gap-1 font-medium"
                          style={{ color: 'var(--status-ignored-text)' }}
                        >
                          <Trash2 size={12} strokeWidth={1.75} aria-hidden="true" />
                          <span>Recovers from Trash for 7 days</span>
                        </span>
                      </div>
                    ) : null}

                    {/* Warning flag (e.g. unknown_id) */}
                    {action.warning !== null ? (
                      <p
                        className="m-0 mt-2 flex items-center gap-1.5 text-[12px] leading-[16px]"
                        style={{ color: 'var(--status-slipping-text)' }}
                      >
                        <AlertCircle size={13} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
                        <span>
                          {action.warning === 'unknown_id'
                            ? 'Could not match this record in your database — unchecked for safety.'
                            : action.warning === 'invalid_time_range'
                              ? 'End time must be after start time.'
                              : action.warning}
                        </span>
                      </p>
                    ) : null}

                    {/* Per-action inline savepoint error */}
                    {rowErr !== undefined ? (
                      <p
                        role="alert"
                        className="m-0 mt-2 flex items-center gap-1.5 text-[12px] leading-[16px] font-medium"
                        style={{ color: 'var(--status-ignored-text)' }}
                      >
                        <AlertCircle size={13} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
                        <span>Failed: {rowErr}</span>
                      </p>
                    ) : null}

                    {/* Inline editor */}
                    {isEditing ? (
                      <InlineActionEditor
                        action={action}
                        onChange={(patch) => {
                          onUpdateAction(action.id, patch);
                        }}
                        onDone={() => {
                          setEditingId(null);
                        }}
                      />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Sticky footer with safe-area padding */}
        <div
          className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 pt-3"
          style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
        >
          <button
            type="button"
            disabled={isCommitting}
            onClick={onClose}
            className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] disabled:opacity-50 md:min-h-[36px]"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={selectedCount === 0 || isCommitting || isReparsing}
            onClick={() => {
              onCommit(selectedIds);
            }}
            className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] disabled:opacity-50 md:min-h-[36px]"
          >
            {isCommitting
              ? 'Applying…'
              : hasErrors
                ? `Retry ${String(selectedCount)} of ${String(totalCount)}`
                : `Confirm & Apply (${String(selectedCount)} of ${String(totalCount)})`}
          </button>
        </div>
      </div>
    </div>
  );
}
