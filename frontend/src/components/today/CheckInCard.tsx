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

const ENERGY_META: readonly { readonly score: number; readonly label: string }[] = [
  { score: 1, label: 'Low' },
  { score: 2, label: 'Tired' },
  { score: 3, label: 'Steady' },
  { score: 4, label: 'Clear' },
  { score: 5, label: 'Sharp' },
];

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
      className="editorial-card stagger-enter stagger-3 flex flex-col rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6"
    >
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <h2
            id="today-checkin-heading"
            className="font-editorial text-[22px] leading-[26px] text-[var(--text-primary)]"
          >
            End-of-day <em className="text-[var(--accent-text)]">reflection.</em>
          </h2>
        </div>
        <span className="tnum shrink-0 text-[12px] leading-[16px] text-[var(--text-muted)]">
          {formatShortDate(dateStr)}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
            Energy &amp; mood
          </span>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Energy score">
            {ENERGY_META.map(({ score, label }) => {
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
                  className="tactile-press flex min-h-[44px] cursor-pointer items-center gap-1 rounded-full border px-2.5 text-[12px] leading-[16px] font-medium whitespace-nowrap md:min-h-[32px]"
                  style={{
                    borderColor: selected ? 'var(--accent)' : 'var(--border-hairline)',
                    backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-recessed)',
                    color: selected ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  <span className="tnum font-semibold">{String(score)}</span>
                  <span>{label}</span>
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
            id="checkin-summary"
            name="checkin_summary"
            rows={4}
            value={draft.summary_note}
            onChange={(event) => {
              onChange({ ...draft, summary_note: event.target.value });
            }}
            maxLength={4000}
            placeholder="What went well, or what slipped today?"
            className="editorial-lined-paper w-full resize-y rounded-[6px] border border-[var(--border-hairline)] pr-3 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
            Social / offline win
          </span>
          <input
            id="checkin-social-win"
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
            className="tactile-press inline-flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] disabled:opacity-60 md:min-h-[36px]"
          >
            {isSaving ? 'Saving…' : 'Save check-in'}
          </button>
        </div>
      </form>
    </section>
  );
}
