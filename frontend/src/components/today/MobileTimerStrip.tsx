import { Pause, Play, Square } from 'lucide-react';
import { useFocusTimer } from '../../hooks/focusTimerContext';
import { formatTimerClock } from '../../lib/date';
import type { Domain } from '../../types/api';

interface MobileTimerStripProps {
  readonly domains: readonly Domain[];
}

export function MobileTimerStrip({ domains }: MobileTimerStripProps) {
  const { state, status, elapsedMs, remainingMs, pause, resume, requestStop } = useFocusTimer();

  if (status === 'idle') return null;

  const isRunning = status === 'running';
  const domain = domains.find((d) => d.id === state.domain_id);
  const seconds = state.mode === 'pomodoro' ? remainingMs / 1_000 : elapsedMs / 1_000;

  return (
    <div
      aria-label="Running focus timer"
      className="sticky z-10 -mx-4 flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-1 md:hidden"
      style={{ top: 'calc(60px + env(safe-area-inset-top, 0px))' }}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden="true"
          className={[
            'h-[6px] w-[6px] shrink-0 rounded-full',
            isRunning ? 'rec-dot-pulse' : '',
          ].join(' ')}
          style={{ backgroundColor: isRunning ? 'var(--accent)' : 'var(--text-muted)' }}
        />
        <span className="tnum shrink-0 text-[16px] leading-[22px] font-medium text-[var(--text-primary)]">
          {formatTimerClock(seconds)}
        </span>
        {domain !== undefined ? (
          <span className="truncate text-[12px] leading-[16px] text-[var(--text-secondary)]">
            {state.pomodoro_phase === 'break' ? 'Break' : domain.name}
          </span>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={isRunning ? pause : resume}
          aria-label={isRunning ? 'Pause timer' : 'Resume timer'}
          className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)]"
        >
          {isRunning ? (
            <Pause size={18} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Play size={18} strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={requestStop}
          aria-label="Stop timer"
          className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--accent-text)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-soft)]"
        >
          <Square size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
