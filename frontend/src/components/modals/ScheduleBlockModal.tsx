import { Trash2, X } from 'lucide-react';
import { useEffect, useState, type SubmitEvent } from 'react';
import type { ScheduleBlockCreateInput, ScheduleBlockUpdateInput } from '../../api/schedule';
import { isValidHHMM, parseHHMMToMinutes } from '../../lib/date';
import type { BlockType, Domain, ScheduleBlock } from '../../types/api';

const INPUT_CLS =
  'h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none md:h-10';
const LABEL_CLS = 'text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]';

const DOW_OPTIONS: readonly { readonly value: number; readonly label: string }[] = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 0, label: 'Sunday' },
];

interface ScheduleBlockModalProps {
  readonly block: ScheduleBlock | null;
  readonly domains: readonly Domain[];
  readonly defaultDow: number;
  readonly todayStr: string;
  readonly defaultLectureReminder: number;
  readonly defaultFocusReminder: number;
  readonly defaultStartTime?: string | undefined;
  readonly defaultEndTime?: string | undefined;
  readonly isSaving: boolean;
  readonly onClose: () => void;
  readonly onCreate: (input: ScheduleBlockCreateInput) => Promise<void>;
  readonly onUpdate: (blockId: string, input: ScheduleBlockUpdateInput) => Promise<void>;
  readonly onArchive?: ((block: ScheduleBlock) => void) | undefined;
}

export function ScheduleBlockModal({
  block,
  domains,
  defaultDow,
  todayStr,
  defaultLectureReminder,
  defaultFocusReminder,
  defaultStartTime = '10:00',
  defaultEndTime = '11:00',
  isSaving,
  onClose,
  onCreate,
  onUpdate,
  onArchive,
}: ScheduleBlockModalProps) {
  const isEditing = block !== null;
  const [domainId, setDomainId] = useState(block?.domain_id ?? domains[0]?.id ?? '');
  const [title, setTitle] = useState(block?.title ?? '');
  const [blockType, setBlockType] = useState<BlockType>(block?.block_type ?? 'lecture');
  const [isRecurring, setIsRecurring] = useState<boolean>(block?.is_recurring ?? true);
  const [dayOfWeek, setDayOfWeek] = useState<number>(block?.day_of_week ?? defaultDow);
  const [specificDate, setSpecificDate] = useState(block?.specific_date ?? todayStr);
  const [startTime, setStartTime] = useState(block?.start_time ?? defaultStartTime);
  const [endTime, setEndTime] = useState(block?.end_time ?? defaultEndTime);
  const [locationOrLink, setLocationOrLink] = useState(block?.location_or_link ?? '');
  const [reminderMins, setReminderMins] = useState(
    block !== null
      ? block.reminder_mins_before !== null
        ? String(block.reminder_mins_before)
        : ''
      : String(defaultLectureReminder),
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !isSaving) {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [isSaving, onClose]);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (domainId.length === 0) {
      setError('Select a domain first');
      return;
    }
    const trimmedTitle = title.trim();
    if (trimmedTitle.length === 0) {
      setError('Title is required');
      return;
    }
    if (!isValidHHMM(startTime)) {
      setError('Start time must be HH:MM (24-hour)');
      return;
    }
    if (!isValidHHMM(endTime)) {
      setError('End time must be HH:MM (24-hour)');
      return;
    }
    if (parseHHMMToMinutes(endTime) <= parseHHMMToMinutes(startTime)) {
      setError('End time must be after start time');
      return;
    }
    if (!isRecurring && specificDate.trim().length === 0) {
      setError('Select a date for a one-off block');
      return;
    }

    let parsedReminder: number | null = null;
    if (reminderMins.trim().length > 0) {
      const num = Number(reminderMins);
      if (!Number.isInteger(num) || num < 0 || num > 1440) {
        setError('Reminder must be a whole number between 0 and 1440 minutes');
        return;
      }
      parsedReminder = num;
    }

    const trimmedLoc = locationOrLink.trim();
    setError(null);

    const payload = {
      domain_id: domainId,
      title: trimmedTitle,
      block_type: blockType,
      is_recurring: isRecurring,
      day_of_week: isRecurring ? dayOfWeek : null,
      specific_date: isRecurring ? null : specificDate.trim(),
      start_time: startTime.trim(),
      end_time: endTime.trim(),
      location_or_link: trimmedLoc.length > 0 ? trimmedLoc : null,
      reminder_mins_before: parsedReminder,
    };

    const request = isEditing ? onUpdate(block.id, payload) : onCreate(payload);
    void request
      .then(() => {
        onClose();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to save schedule block');
      });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="schedule-block-modal-heading"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        className="flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-[var(--bg-panel)] md:h-auto md:max-h-[90dvh] md:max-w-[540px] md:rounded-[8px] md:border md:border-[var(--border-hairline)]"
        style={{ boxShadow: 'var(--shadow-modal)' }}
        onClick={(event) => {
          event.stopPropagation();
        }}
      >
        <div
          className="flex shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-4 pb-3 md:px-6 md:pt-4"
          style={{ paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))' }}
        >
          <h2
            id="schedule-block-modal-heading"
            className="text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            {isEditing ? 'Edit schedule block' : 'Add schedule block'}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            disabled={isSaving}
            className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:h-9 md:w-9"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-6">
            <label className="flex flex-col gap-1.5" htmlFor="block-title">
              <span className={LABEL_CLS}>Title</span>
              <input
                autoFocus
                id="block-title"
                name="title"
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                }}
                placeholder="Machine Learning Lecture"
                className={INPUT_CLS}
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5" htmlFor="block-domain">
                <span className={LABEL_CLS}>Domain</span>
                <select
                  id="block-domain"
                  name="domain_id"
                  value={domainId}
                  onChange={(e) => {
                    setDomainId(e.target.value);
                  }}
                  className={INPUT_CLS}
                >
                  {domains.map((domain) => (
                    <option key={domain.id} value={domain.id}>
                      {domain.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5" htmlFor="block-type">
                <span className={LABEL_CLS}>Type</span>
                <select
                  id="block-type"
                  name="block_type"
                  value={blockType}
                  onChange={(e) => {
                    const next = e.target.value as BlockType;
                    setBlockType(next);
                    if (!isEditing) {
                      setReminderMins(
                        String(next === 'lecture' ? defaultLectureReminder : defaultFocusReminder),
                      );
                    }
                  }}
                  className={INPUT_CLS}
                >
                  <option value="lecture">Lecture</option>
                  <option value="focus">Focus</option>
                  <option value="exam">Exam</option>
                  <option value="event">Event</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5" htmlFor="block-repeat">
                <span className={LABEL_CLS}>Frequency</span>
                <select
                  id="block-repeat"
                  name="is_recurring"
                  value={isRecurring ? 'recurring' : 'once'}
                  onChange={(e) => {
                    setIsRecurring(e.target.value === 'recurring');
                  }}
                  className={INPUT_CLS}
                >
                  <option value="recurring">Weekly recurring</option>
                  <option value="once">One-off date</option>
                </select>
              </label>

              {isRecurring ? (
                <label className="flex flex-col gap-1.5" htmlFor="block-dow">
                  <span className={LABEL_CLS}>Day of week</span>
                  <select
                    id="block-dow"
                    name="day_of_week"
                    value={dayOfWeek}
                    onChange={(e) => {
                      setDayOfWeek(Number(e.target.value));
                    }}
                    className={INPUT_CLS}
                  >
                    {DOW_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="flex flex-col gap-1.5" htmlFor="block-date">
                  <span className={LABEL_CLS}>Date</span>
                  <input
                    id="block-date"
                    name="specific_date"
                    type="date"
                    value={specificDate}
                    onChange={(e) => {
                      setSpecificDate(e.target.value);
                    }}
                    className={`${INPUT_CLS} tnum`}
                  />
                </label>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5" htmlFor="block-start">
                <span className={LABEL_CLS}>Start time (HH:MM)</span>
                <input
                  id="block-start"
                  name="start_time"
                  type="time"
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                  }}
                  className={`${INPUT_CLS} tnum`}
                />
              </label>

              <label className="flex flex-col gap-1.5" htmlFor="block-end">
                <span className={LABEL_CLS}>End time (HH:MM)</span>
                <input
                  id="block-end"
                  name="end_time"
                  type="time"
                  value={endTime}
                  onChange={(e) => {
                    setEndTime(e.target.value);
                  }}
                  className={`${INPUT_CLS} tnum`}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5" htmlFor="block-location">
                <span className={LABEL_CLS}>Room or link (optional)</span>
                <input
                  id="block-location"
                  name="location_or_link"
                  type="text"
                  maxLength={500}
                  value={locationOrLink}
                  onChange={(e) => {
                    setLocationOrLink(e.target.value);
                  }}
                  placeholder="Room 204 or https://meet..."
                  className={INPUT_CLS}
                />
              </label>

              <label className="flex flex-col gap-1.5" htmlFor="block-reminder">
                <span className={LABEL_CLS}>Reminder (mins before)</span>
                <input
                  id="block-reminder"
                  name="reminder_mins_before"
                  type="number"
                  step={1}
                  min={0}
                  max={1440}
                  inputMode="numeric"
                  value={reminderMins}
                  onChange={(e) => {
                    setReminderMins(e.target.value);
                  }}
                  placeholder="Off if blank"
                  className={`${INPUT_CLS} tnum`}
                />
              </label>
            </div>

            {error !== null ? (
              <p role="alert" className="text-[12px] leading-[16px]" style={{ color: 'var(--status-ignored-text)' }}>
                {error}
              </p>
            ) : null}
          </div>

          <div
            className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-hairline)] px-4 pt-3 md:px-6 md:py-4"
            style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))' }}
          >
            <div>
              {isEditing && onArchive !== undefined ? (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    onArchive(block);
                    onClose();
                  }}
                  className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] font-medium disabled:opacity-60 md:min-h-[36px]"
                  style={{ color: 'var(--status-ignored-text)' }}
                >
                  <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Archive</span>
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] disabled:opacity-60 md:min-h-[36px]"
              >
                {isSaving ? 'Saving…' : isEditing ? 'Save changes' : 'Add block'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
