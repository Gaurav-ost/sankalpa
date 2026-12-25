import { X } from 'lucide-react';
import { useEffect, useState, type SubmitEvent } from 'react';
import type { GoalCreateInput, GoalUpdateInput } from '../../api/goals';
import type { Goal, GoalHorizon, GoalStatus } from '../../types/api';

const INPUT_CLS =
  'h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none md:h-10';
const LABEL_CLS = 'text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]';

interface GoalModalProps {
  readonly domainId: string;
  readonly goal: Goal | null;
  readonly initialHorizon: GoalHorizon;
  readonly isSaving: boolean;
  readonly onClose: () => void;
  readonly onCreate: (input: GoalCreateInput) => Promise<void>;
  readonly onUpdate: (goalId: string, input: GoalUpdateInput) => Promise<void>;
}

export function GoalModal({
  domainId,
  goal,
  initialHorizon,
  isSaving,
  onClose,
  onCreate,
  onUpdate,
}: GoalModalProps) {
  const isEditing = goal !== null;
  const [title, setTitle] = useState(goal?.title ?? '');
  const [horizon, setHorizon] = useState<GoalHorizon>(goal?.horizon ?? initialHorizon);
  const [status, setStatus] = useState<GoalStatus>(goal?.status ?? 'active');
  const [targetDate, setTargetDate] = useState(goal?.target_date ?? '');
  const [currentValue, setCurrentValue] = useState(String(goal?.current_value ?? 0));
  const [targetValue, setTargetValue] = useState(
    goal?.target_value !== null && goal?.target_value !== undefined
      ? String(goal.target_value)
      : '',
  );
  const [unit, setUnit] = useState(goal?.unit ?? '');
  const [description, setDescription] = useState(goal?.description ?? '');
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
    const trimmedTitle = title.trim();
    if (trimmedTitle.length === 0) {
      setError('Goal title is required');
      return;
    }

    const parsedCurrent = currentValue.trim().length > 0 ? Number(currentValue) : 0;
    if (!Number.isFinite(parsedCurrent) || parsedCurrent < 0) {
      setError('Current progress must be zero or positive');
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

    const trimmedDate = targetDate.trim();
    const trimmedUnit = unit.trim();
    const trimmedDesc = description.trim();
    setError(null);

    const request = isEditing
      ? onUpdate(goal.id, {
          title: trimmedTitle,
          horizon,
          status,
          target_date: trimmedDate.length > 0 ? trimmedDate : null,
          current_value: parsedCurrent,
          target_value: parsedTarget,
          unit: trimmedUnit.length > 0 ? trimmedUnit : null,
          description: trimmedDesc.length > 0 ? trimmedDesc : null,
        })
      : onCreate({
          domain_id: domainId,
          title: trimmedTitle,
          horizon,
          status,
          target_date: trimmedDate.length > 0 ? trimmedDate : null,
          current_value: parsedCurrent,
          target_value: parsedTarget,
          unit: trimmedUnit.length > 0 ? trimmedUnit : null,
          description: trimmedDesc.length > 0 ? trimmedDesc : null,
        });

    void request
      .then(() => {
        onClose();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to save goal');
      });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-modal-heading"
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
            id="goal-modal-heading"
            className="text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            {isEditing ? 'Edit goal' : 'New goal'}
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
              <span className={LABEL_CLS}>Title</span>
              <input
                autoFocus
                name="goal_title"
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                }}
                placeholder="Finish 12 books this year"
                className={INPUT_CLS}
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLS}>Horizon</span>
                <select
                  name="goal_horizon"
                  value={horizon}
                  onChange={(e) => {
                    setHorizon(e.target.value as GoalHorizon);
                  }}
                  className={INPUT_CLS}
                >
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                  <option value="year">Year</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLS}>Target date (optional)</span>
                <input
                  name="goal_target_date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => {
                    setTargetDate(e.target.value);
                  }}
                  className={`${INPUT_CLS} tnum`}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLS}>Current</span>
                <input
                  name="goal_current_value"
                  type="number"
                  step="any"
                  min={0}
                  inputMode="decimal"
                  value={currentValue}
                  onChange={(e) => {
                    setCurrentValue(e.target.value);
                  }}
                  className={`${INPUT_CLS} tnum`}
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLS}>Target</span>
                <input
                  name="goal_target_value"
                  type="number"
                  step="any"
                  min={0}
                  inputMode="decimal"
                  value={targetValue}
                  onChange={(e) => {
                    setTargetValue(e.target.value);
                  }}
                  placeholder="Optional"
                  className={`${INPUT_CLS} tnum`}
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLS}>Unit</span>
                <input
                  name="goal_unit"
                  type="text"
                  maxLength={40}
                  value={unit}
                  onChange={(e) => {
                    setUnit(e.target.value);
                  }}
                  placeholder="books, hrs"
                  className={INPUT_CLS}
                />
              </label>
            </div>

            {isEditing ? (
              <label className="flex flex-col gap-1.5">
                <span className={LABEL_CLS}>Status</span>
                <select
                  name="goal_status"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value as GoalStatus);
                  }}
                  className={INPUT_CLS}
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="completed">Completed</option>
                </select>
              </label>
            ) : null}

            <label className="flex flex-col gap-1.5">
              <span className={LABEL_CLS}>Description (optional)</span>
              <textarea
                name="goal_description"
                rows={2}
                maxLength={1000}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                }}
                className="w-full resize-y rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 py-2 text-[14px] leading-[20px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none"
              />
            </label>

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
              {isSaving ? 'Saving…' : isEditing ? 'Save changes' : 'Add goal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
