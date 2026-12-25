import { Pause, Play, Square } from 'lucide-react';
import { useFocusTimer } from '../../hooks/focusTimerContext';
import { formatTimerClock } from '../../lib/date';
import type { Domain, Task } from '../../types/api';

interface FocusTimerCardProps {
  readonly domains: readonly Domain[];
  readonly tasks: readonly Task[];
}

const DIAL_SIZE = 188;
const DIAL_CENTER = DIAL_SIZE / 2;
const TICK_OUTER_R = 88;
const TICK_MINOR_INNER_R = 82;
const TICK_MAJOR_INNER_R = 77;
const ARC_R = 70;
const ARC_CIRCUMFERENCE = 2 * Math.PI * ARC_R;

const TICK_INDICES = Array.from({ length: 60 }, (_, idx) => idx);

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

  // Sweep progress cleanly for both Pomodoro (total phase) and Stopwatch (60-second dial cycle)
  const pomodoroTotalMs =
    (state.pomodoro_phase === 'break' ? state.pomodoro_break_mins : state.pomodoro_work_mins) *
    60_000;
  const dialProgress =
    state.mode === 'pomodoro'
      ? isIdle
        ? 0
        : Math.max(0, Math.min(1, 1 - remainingMs / Math.max(1, pomodoroTotalMs)))
      : isIdle
        ? 0
        : ((elapsedMs % 60_000) / 60_000);
  const dashOffset = ARC_CIRCUMFERENCE * (1 - dialProgress);
  const activeTickIndex = isIdle ? -1 : Math.floor(dialProgress * 60) % 60;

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

  const subCaption =
    state.preset_title !== null && !isIdle
      ? state.preset_title
      : activeDomain !== undefined && !isIdle
        ? activeDomain.name
        : state.mode === 'pomodoro'
          ? `${String(state.pomodoro_work_mins)}m session`
          : 'Stopwatch';

  return (
    <section
      aria-labelledby="focus-timer-heading"
      className="editorial-card stagger-enter stagger-1 flex flex-col gap-4 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6"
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
                'tactile-press min-h-[44px] cursor-pointer rounded-[6px] px-3 text-[12px] leading-[16px] font-medium disabled:cursor-default md:min-h-[32px]',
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

      {/* Tactile Radial Tick-Mark Focus Dial */}
      <div className="flex flex-col items-center justify-center py-1">
        <div
          className="relative flex items-center justify-center"
          style={{ width: `${String(DIAL_SIZE)}px`, height: `${String(DIAL_SIZE)}px` }}
        >
          <svg
            width={DIAL_SIZE}
            height={DIAL_SIZE}
            viewBox={`0 0 ${String(DIAL_SIZE)} ${String(DIAL_SIZE)}`}
            aria-hidden="true"
            className="absolute inset-0"
          >
            {/* 60 radial tick marks */}
            {TICK_INDICES.map((idx) => {
              const angleRad = ((idx / 60) * 360 - 90) * (Math.PI / 180);
              const isMajor = idx % 5 === 0;
              const innerR = isMajor ? TICK_MAJOR_INNER_R : TICK_MINOR_INNER_R;
              const x1 = DIAL_CENTER + Math.cos(angleRad) * innerR;
              const y1 = DIAL_CENTER + Math.sin(angleRad) * innerR;
              const x2 = DIAL_CENTER + Math.cos(angleRad) * TICK_OUTER_R;
              const y2 = DIAL_CENTER + Math.sin(angleRad) * TICK_OUTER_R;
              const isLit = !isIdle && idx <= activeTickIndex;

              return (
                <line
                  key={idx}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isLit ? 'var(--accent)' : 'var(--text-muted)'}
                  strokeOpacity={isLit ? (isMajor ? 0.95 : 0.72) : isMajor ? 0.48 : 0.24}
                  strokeWidth={isMajor ? 1.6 : 1}
                  strokeLinecap="round"
                />
              );
            })}

            {/* Recessed inner track ring */}
            <circle
              cx={DIAL_CENTER}
              cy={DIAL_CENTER}
              r={ARC_R}
              fill="none"
              stroke="var(--border-hairline)"
              strokeWidth="2.5"
            />

            {/* Animated progress arc */}
            <circle
              cx={DIAL_CENTER}
              cy={DIAL_CENTER}
              r={ARC_R}
              fill="none"
              stroke={isRunning ? 'var(--accent)' : status === 'paused' ? 'var(--status-slipping)' : 'var(--accent)'}
              strokeOpacity={isIdle ? 0.22 : 1}
              strokeWidth="2.75"
              strokeLinecap="round"
              strokeDasharray={ARC_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${String(DIAL_CENTER)} ${String(DIAL_CENTER)})`}
              className="focus-dial-arc"
            />
          </svg>

          <div className="relative z-10 flex max-w-[122px] flex-col items-center text-center">
            <p
              aria-live="off"
              className="tnum text-[28px] leading-[34px] font-medium tracking-[-0.02em]"
              style={{
                color: isRunning ? 'var(--accent-text)' : 'var(--text-primary)',
              }}
            >
              {formatTimerClock(displaySeconds)}
            </p>
            <p className="mt-1 flex max-w-full items-center justify-center gap-1.5 text-[11px] leading-[15px] text-[var(--text-secondary)]">
              {activeDomain !== undefined && !isIdle && state.preset_title === null ? (
                <span
                  aria-hidden="true"
                  className="h-[6px] w-[6px] shrink-0 rounded-full"
                  style={{ backgroundColor: activeDomain.color_token }}
                />
              ) : null}
              <span className="truncate">{subCaption}</span>
            </p>
          </div>
        </div>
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
            className="tactile-press inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] disabled:opacity-50 md:min-h-[36px]"
          >
            <Play size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Start</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={isRunning ? pause : resume}
              className="tactile-press hover-surface-border-focus inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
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
              className="tactile-press inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] md:min-h-[36px]"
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
            className="tactile-press hover-surface-border-focus inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--accent-soft)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-text)] md:min-h-[36px]"
          >
            Start {String(state.pomodoro_break_mins)}m break
          </button>
        ) : null}
      </div>
    </section>
  );
}
