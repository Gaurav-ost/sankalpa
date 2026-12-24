import { Pause, Play, Square } from 'lucide-react';
import { useFocusTimer } from '../../hooks/focusTimerContext';
import { formatTimerClock } from '../../lib/date';
import type { Domain, Task } from '../../types/api';

interface FocusTimerCardProps {
  readonly domains: readonly Domain[];
  readonly tasks: readonly Task[];
}

export function FocusTimerCard({ domains, tasks }: FocusTimerCardProps) {
  const {
    state,
    status,
    elapsedMs,
    remainingMs,
    isPomodoroComplete,
    setMode,
    setDomainId,
    setTaskId,
    start,
    pause,
    resume,
    requestStop,
    startBreak,
  } = useFocusTimer();

  const isIdle = status === 'idle';
  const isRunning = status === 'running';
  const activeDomainId = state.domain_id ?? domains[0]?.id ?? '';
  const activeDomain = domains.find((d) => d.id === activeDomainId);

  const taskOptions = tasks.filter(
    (t) => t.status !== 'done' && (activeDomainId === '' || t.domain_id === activeDomainId),
  );

  const displaySeconds =
    state.mode === 'pomodoro'
      ? (isIdle ? state.pomodoro_work_mins * 60 : remainingMs / 1_000)
      : elapsedMs / 1_000;

  const phaseLabel =
    state.mode === 'pomodoro'
      ? state.pomodoro_phase === 'break'
        ? `Break · ${String(state.pomodoro_break_mins)}m`
        : isPomodoroComplete
          ? 'Work block done'
          : `Focus · ${String(state.pomodoro_work_mins)}m`
      : isRunning
        ? 'Running'
        : status === 'paused'
          ? 'Paused'
          : 'Ready';

  return (
    <section
      aria-labelledby="focus-timer-heading"
      className="flex flex-col gap-4 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2
            id="focus-timer-heading"
            className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            Focus Timer
          </h2>
          {isRunning ? (
            <span
              aria-hidden="true"
              className="rec-dot-pulse h-[6px] w-[6px] shrink-0 rounded-full bg-[var(--accent)]"
            />
          ) : null}
        </div>

        <span className="tnum shrink-0 text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
          {phaseLabel}
        </span>
      </div>

      <div
        role="tablist"
        aria-label="Timer mode"
        className="grid grid-cols-2 gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-1"
      >
        {(['stopwatch', 'pomodoro'] as const).map((mode) => {
          const active = state.mode === mode;
          return (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={active}
              disabled={!isIdle}
              onClick={() => {
                setMode(mode);
              }}
              className={[
                'min-h-[44px] cursor-pointer rounded-[6px] px-3 text-[12px] leading-[16px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] disabled:cursor-default md:min-h-[32px]',
                active
                  ? 'bg-[var(--bg-panel)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              ].join(' ')}
            >
              {mode === 'stopwatch' ? 'Stopwatch' : 'Pomodoro'}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col items-center py-2">
        <p
          aria-live="off"
          className="tnum text-[32px] leading-[40px] font-medium tracking-[-0.02em]"
          style={{
            color: isRunning ? 'var(--accent-text)' : 'var(--text-primary)',
          }}
        >
          {formatTimerClock(displaySeconds)}
        </p>
        {state.preset_title !== null && !isIdle ? (
          <p className="mt-1 max-w-full truncate text-[12px] leading-[16px] text-[var(--text-secondary)]">
            {state.preset_title}
          </p>
        ) : activeDomain !== undefined && !isIdle ? (
          <p className="mt-1 flex items-center gap-1.5 text-[12px] leading-[16px] text-[var(--text-secondary)]">
            <span
              aria-hidden="true"
              className="h-[6px] w-[6px] rounded-full"
              style={{ backgroundColor: activeDomain.color_token }}
            />
            <span>{activeDomain.name}</span>
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
            Domain
          </span>
          <select
            name="timer_domain_id"
            value={activeDomainId}
            disabled={!isIdle || domains.length === 0}
            onChange={(event) => {
              const value = event.target.value;
              setDomainId(value.length > 0 ? value : null);
            }}
            className="h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none disabled:opacity-70 md:h-9"
          >
            {domains.length === 0 ? <option value="">No domains</option> : null}
            {domains.map((domain) => (
              <option key={domain.id} value={domain.id}>
                {domain.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
            Task (optional)
          </span>
          <select
            name="timer_task_id"
            value={state.task_id ?? ''}
            disabled={!isIdle}
            onChange={(event) => {
              const value = event.target.value;
              if (value.length === 0) {
                setTaskId(null);
                return;
              }
              const matched = tasks.find((t) => t.id === value);
              setTaskId(value, matched?.domain_id ?? null);
            }}
            className="h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none disabled:opacity-70 md:h-9"
          >
            <option value="">No specific task</option>
            {taskOptions.map((task) => (
              <option key={task.id} value={task.id}>
                {task.title}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {isIdle ? (
          <button
            type="button"
            disabled={domains.length === 0}
            onClick={() => {
              start();
            }}
            className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] disabled:opacity-50 md:min-h-[36px]"
          >
            <Play size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Start</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={isRunning ? pause : resume}
              className="hover-surface-border-focus inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]"
            >
              {isRunning ? (
                <>
                  <Pause size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play size={15} strokeWidth={1.75} aria-hidden="true" />
                  <span>Resume</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={requestStop}
              className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] md:min-h-[36px]"
            >
              <Square size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Stop</span>
            </button>
          </>
        )}

        {isPomodoroComplete && state.pomodoro_phase === 'work' ? (
          <button
            type="button"
            onClick={startBreak}
            className="hover-surface-border-focus inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--accent-soft)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-text)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]"
          >
            Start {String(state.pomodoro_break_mins)}m break
          </button>
        ) : null}
      </div>
    </section>
  );
}
