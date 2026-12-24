import type { SubmitEvent } from 'react';
import { formatShortDate } from '../../lib/format';

export interface CheckInDraft {
  readonly energy_score: number | null;
  readonly summary_note: string;
  readonly social_win: string;
}

interface CheckInCardProps {
  readonly dateStr: string;
  readonly draft: CheckInDraft;
  readonly isDirty: boolean;
  readonly isSaving: boolean;
  readonly lastSavedAt: string | null;
  readonly onChange: (next: CheckInDraft) => void;
  readonly onSave: () => void;
}

const ENERGY_VALUES = [1, 2, 3, 4, 5] as const;

export function CheckInCard({
  dateStr,
  draft,
  isDirty,
  isSaving,
  lastSavedAt,
  onChange,
  onSave,
}: CheckInCardProps) {
  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    onSave();
  };

  return (
    <section
      aria-labelledby="today-checkin-heading"
      className="flex flex-col rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="today-checkin-heading"
          className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
        >
          End-of-Day Check-In
        </h2>
        <span className="tnum text-[12px] leading-[16px] text-[var(--text-muted)]">
          {formatShortDate(dateStr)}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
            Energy (1–5)
          </span>
          <div className="flex items-center gap-2" role="group" aria-label="Energy score">
            {ENERGY_VALUES.map((score) => {
              const selected = draft.energy_score === score;
              return (
                <button
                  key={score}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    onChange({
                      ...draft,
                      energy_score: selected ? null : score,
                    });
                  }}
                  className="tnum flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] border text-[14px] leading-[20px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:h-9 md:w-9"
                  style={{
                    borderColor: selected ? 'var(--accent)' : 'var(--border-hairline)',
                    backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-recessed)',
                    color: selected ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  {String(score)}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
            Summary
          </span>
          <textarea
            name="checkin_summary"
            rows={2}
            value={draft.summary_note}
            onChange={(event) => {
              onChange({ ...draft, summary_note: event.target.value });
            }}
            maxLength={4000}
            placeholder="What went well, or what slipped today?"
            className="w-full resize-y rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 py-2 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
            Social / offline win
          </span>
          <input
            name="checkin_social_win"
            type="text"
            value={draft.social_win}
            onChange={(event) => {
              onChange({ ...draft, social_win: event.target.value });
            }}
            maxLength={1000}
            placeholder="Coffee with a friend, call home…"
            className="h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none md:h-9"
          />
        </label>

        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] leading-[16px] text-[var(--text-muted)]">
            {isDirty
              ? 'Unsaved changes'
              : lastSavedAt !== null
                ? 'Saved for today'
                : 'Not saved yet'}
          </span>

          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] disabled:opacity-60 md:min-h-[36px]"
          >
            {isSaving ? 'Saving…' : 'Save check-in'}
          </button>
        </div>
      </form>
    </section>
  );
}
