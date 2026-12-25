import { X } from 'lucide-react';
import { useEffect, useState, type SubmitEvent } from 'react';
import type { TrackerCreateInput, TrackerUpdateInput } from '../../api/trackers';
import type { MetricType, TargetPeriod, Tracker } from '../../types/api';

const INPUT_CLS =
  'h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none md:h-10';
const LABEL_CLS = 'text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]';

interface TrackerModalProps {
  readonly tracker: Tracker | null;
  readonly isSaving: boolean;
  readonly onClose: () => void;
  readonly onCreate: (input: TrackerCreateInput) => Promise<void>;
  readonly onUpdate: (trackerId: string, input: TrackerUpdateInput) => Promise<void>;
}

export function TrackerModal({
  tracker,
  isSaving,
  onClose,
  onCreate,
  onUpdate,
}: TrackerModalProps) {
  const isEditing = tracker !== null;
  const [name, setName] = useState(tracker?.name ?? '');
  const [metricType, setMetricType] = useState<MetricType>(tracker?.metric_type ?? 'counter');
  const [unit, setUnit] = useState(tracker?.unit ?? '');
  const [targetValue, setTargetValue] = useState(
    tracker?.target_value !== null && tracker?.target_value !== undefined
      ? String(tracker.target_value)
      : '',
  );
  const [targetPeriod, setTargetPeriod] = useState<TargetPeriod>(tracker?.target_period ?? 'daily');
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
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      setError('Tracker name is required');
      return;
    }

    let parsedTarget: number | null = null;
    if (targetValue.trim().length > 0) {
      const num = Number(targetValue);
      if (!Number.isFinite(num) || num < 0) {
        setError('Target value must be zero or positive');
        return;
      }
      parsedTarget = num;
    }

    const trimmedUnit = unit.trim();
    const payload = {
      name: trimmed,
      metric_type: metricType,
      unit: trimmedUnit.length > 0 ? trimmedUnit : null,
      target_value: parsedTarget,
      target_period: targetPeriod,
    };

    setError(null);
    const request = isEditing ? onUpdate(tracker.id, payload) : onCreate(payload);
    void request
      .then(() => {
        onClose();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to save tracker');
      });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tracker-modal-heading"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        className="flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-[var(--bg-panel)] md:h-auto md:max-h-[90dvh] md:max-w-[520px] md:rounded-[8px] md:border md:border-[var(--border-hairline)]"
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
            id="tracker-modal-heading"
            className="text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            {isEditing ? 'Edit tracker' : 'New tracker'}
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
            <label className="flex flex-col gap-1.5">
              <span className={LABEL_CLS}>Name</span>
              <input
                autoFocus
                name="tracker_name"
                type="text"
                maxLength={80}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                }}
                placeholder="Pages read"
                className={INPUT_CLS}
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLS}>Metric type</span>
                <select
                  name="tracker_metric_type"
                  value={metricType}
                  onChange={(e) => {
                    const next = e.target.value as MetricType;
                    setMetricType(next);
                    if (next === 'duration_mins' && unit.trim().length === 0) {
                      setUnit('min');
                    }
                  }}
                  className={INPUT_CLS}
                >
                  <option value="counter">Counter (+1)</option>
                  <option value="number">Number (latest)</option>
                  <option value="duration_mins">Duration (minutes)</option>
                  <option value="boolean">Boolean (Yes / No)</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLS}>Unit (optional)</span>
                <input
                  name="tracker_unit"
                  type="text"
                  maxLength={40}
                  value={unit}
                  onChange={(e) => {
                    setUnit(e.target.value);
                  }}
                  placeholder={metricType === 'duration_mins' ? 'min' : 'pages, %, problems'}
                  className={INPUT_CLS}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLS}>Target value (optional)</span>
                <input
                  name="tracker_target_value"
                  type="number"
                  step="any"
                  min={0}
                  inputMode="decimal"
                  value={targetValue}
                  onChange={(e) => {
                    setTargetValue(e.target.value);
                  }}
                  placeholder="20"
                  className={`${INPUT_CLS} tnum`}
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLS}>Target period</span>
                <select
                  name="tracker_target_period"
                  value={targetPeriod}
                  onChange={(e) => {
                    setTargetPeriod(e.target.value as TargetPeriod);
                  }}
                  className={INPUT_CLS}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="total">Total</option>
                </select>
              </label>
            </div>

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
              {isSaving ? 'Saving…' : isEditing ? 'Save changes' : 'Create tracker'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
