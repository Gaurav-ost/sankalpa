import { format } from 'date-fns';
import { Mic, Moon, Plus, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ResolvedTheme } from '../../lib/constants';
import { formatHours } from '../../lib/format';

interface TopBarProps {
  readonly resolvedTheme: ResolvedTheme;
  readonly todayFocusMins: number;
  readonly semesterPillText: string | null;
  readonly aiCooldownSecs: number;
  readonly onToggleTheme: () => void;
  readonly onOpenQuickAdd: () => void;
  readonly onOpenVoice: () => void;
}

export function TopBar({
  resolvedTheme,
  todayFocusMins,
  semesterPillText,
  aiCooldownSecs,
  onToggleTheme,
  onOpenQuickAdd,
  onOpenVoice,
}: TopBarProps) {
  const formattedDate = format(new Date(), 'EEE, MMM d');
  const nextThemeLabel = resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <header className="sticky top-0 z-20 hidden h-[56px] items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-6 md:flex lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <span className="tnum whitespace-nowrap text-[13px] leading-[18px] font-medium text-[var(--text-primary)]">
          {formattedDate}
        </span>
        {semesterPillText !== null ? (
          <Link
            to="/schedule"
            title="View semester schedule and countdown"
            className="tnum inline-flex h-7 items-center whitespace-nowrap rounded-full border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[12px] leading-[16px] font-medium text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:text-[var(--text-primary)]"
          >
            {semesterPillText}
          </Link>
        ) : null}
        {todayFocusMins > 0 ? (
          <span
            aria-label="Today's focus time"
            className="tnum inline-flex h-7 items-center whitespace-nowrap rounded-full border border-[var(--border-hairline)] bg-[var(--accent-soft)] px-3 text-[12px] leading-[16px] font-medium text-[var(--accent-text)]"
          >
            {formatHours(todayFocusMins)} today
          </span>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenQuickAdd}
          title="Add item (N)"
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[6px] bg-[var(--accent-button)] px-3 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)]"
        >
          <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>Add</span>
        </button>

        <button
          type="button"
          onClick={onOpenVoice}
          disabled={aiCooldownSecs > 0}
          aria-label={
            aiCooldownSecs > 0
              ? `Voice command cooling down (${String(aiCooldownSecs)} seconds)`
              : 'Voice command'
          }
          title={
            aiCooldownSecs > 0
              ? `AI quota cooling down (${String(aiCooldownSecs)}s)`
              : 'Voice command (Ctrl/Cmd+K or Space)'
          }
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Mic size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={nextThemeLabel}
          title={nextThemeLabel}
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)]"
        >
          {resolvedTheme === 'dark' ? (
            <Sun size={16} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Moon size={16} strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}
