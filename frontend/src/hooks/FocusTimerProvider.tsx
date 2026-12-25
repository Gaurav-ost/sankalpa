import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type SubmitEvent,
  type ReactNode,
} from 'react';
import { queryKeys } from '../api/queryKeys';
import { createTimeSession } from '../api/sessions';
import {
  FocusTimerContext,
  type FocusTimerContextValue,
  type FocusTimerState,
  type TimerMode,
  type TimerStatus,
} from '../hooks/focusTimerContext';
import { useToast } from '../hooks/toastContext';
import { useActiveTasks, useSettings } from '../hooks/useTodayData';
import { STORAGE_KEYS } from '../lib/constants';
import { formatDurationMins, formatTimerClock } from '../lib/date';
import { hapticMedium } from '../mobile/haptics';
import type { Domain } from '../types/api';

const DEFAULT_WORK_MINS = 25;
const DEFAULT_BREAK_MINS = 5;

function createInitialState(workMins: number, breakMins: number): FocusTimerState {
  return {
    mode: 'stopwatch',
    domain_id: null,
    task_id: null,
    started_at: null,
    paused_at: null,
    paused_ms: 0,
    pomodoro_work_mins: workMins,
    pomodoro_break_mins: breakMins,
    pomodoro_phase: 'work',
    preset_title: null,
  };
}

function loadPersistedState(): FocusTimerState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.focusTimer);
    if (raw === null) return createInitialState(DEFAULT_WORK_MINS, DEFAULT_BREAK_MINS);
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return createInitialState(DEFAULT_WORK_MINS, DEFAULT_BREAK_MINS);
    }
    const obj = parsed as Record<string, unknown>;
    const mode: TimerMode = obj.mode === 'pomodoro' ? 'pomodoro' : 'stopwatch';
    const pomodoroPhase = obj.pomodoro_phase === 'break' ? 'break' : 'work';
    const workMins =
      typeof obj.pomodoro_work_mins === 'number' && obj.pomodoro_work_mins >= 5 && obj.pomodoro_work_mins <= 120
        ? obj.pomodoro_work_mins
        : DEFAULT_WORK_MINS;
    const breakMins =
      typeof obj.pomodoro_break_mins === 'number' && obj.pomodoro_break_mins >= 1 && obj.pomodoro_break_mins <= 30
        ? obj.pomodoro_break_mins
        : DEFAULT_BREAK_MINS;
    const startedAt =
      typeof obj.started_at === 'string' && !Number.isNaN(Date.parse(obj.started_at))
        ? obj.started_at
        : null;
    const pausedAt =
      startedAt !== null && typeof obj.paused_at === 'string' && !Number.isNaN(Date.parse(obj.paused_at))
        ? obj.paused_at
        : null;
    const pausedMs =
      typeof obj.paused_ms === 'number' && Number.isFinite(obj.paused_ms) && obj.paused_ms >= 0
        ? obj.paused_ms
        : 0;

    return {
      mode,
      domain_id: typeof obj.domain_id === 'string' ? obj.domain_id : null,
      task_id: typeof obj.task_id === 'string' ? obj.task_id : null,
      started_at: startedAt,
      paused_at: pausedAt,
      paused_ms: pausedMs,
      pomodoro_work_mins: workMins,
      pomodoro_break_mins: breakMins,
      pomodoro_phase: pomodoroPhase,
      preset_title: typeof obj.preset_title === 'string' ? obj.preset_title : null,
    };
  } catch {
    return createInitialState(DEFAULT_WORK_MINS, DEFAULT_BREAK_MINS);
  }
}

function computeElapsedMs(state: FocusTimerState, nowMs: number): number {
  if (state.started_at === null) return 0;
  const startMs = Date.parse(state.started_at);
  if (Number.isNaN(startMs)) return 0;
  const referenceMs =
    state.paused_at !== null && !Number.isNaN(Date.parse(state.paused_at))
      ? Date.parse(state.paused_at)
      : nowMs;
  return Math.max(0, referenceMs - startMs - state.paused_ms);
}

interface PendingStopSnapshot {
  readonly domainId: string;
  readonly taskId: string | null;
  readonly startedAt: string;
  readonly endedAt: string;
  readonly durationMins: number;
  readonly elapsedMs: number;
  readonly defaultTitle: string;
  readonly tooShort: boolean;
}

export function FocusTimerProvider({
  domains,
  children,
}: {
  readonly domains: readonly Domain[];
  readonly children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const settingsQuery = useSettings();
  const tasksQuery = useActiveTasks();

  const [state, setState] = useState<FocusTimerState>(loadPersistedState);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [pendingStop, setPendingStop] = useState<PendingStopSnapshot | null>(null);
  const [sessionTitle, setSessionTitle] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const keepGoingBtnRef = useRef<HTMLButtonElement | null>(null);

  const settingsWorkMins = settingsQuery.data?.pomodoro_work_mins ?? DEFAULT_WORK_MINS;
  const settingsBreakMins = settingsQuery.data?.pomodoro_break_mins ?? DEFAULT_BREAK_MINS;

  const status: TimerStatus =
    state.started_at === null ? 'idle' : state.paused_at === null ? 'running' : 'paused';

  // Keep localStorage in sync with timer state
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.focusTimer, JSON.stringify(state));
    } catch {
      /* ignore storage quota failures */
    }
  }, [state]);

  // Apply user_settings Pomodoro defaults whenever idle
  useEffect(() => {
    if (status !== 'idle') return;
    setState((prev) => {
      if (
        prev.pomodoro_work_mins === settingsWorkMins &&
        prev.pomodoro_break_mins === settingsBreakMins
      ) {
        return prev;
      }
      return {
        ...prev,
        pomodoro_work_mins: settingsWorkMins,
        pomodoro_break_mins: settingsBreakMins,
      };
    });
  }, [settingsWorkMins, settingsBreakMins, status]);

  // Default domain selection to first active domain when none selected
  useEffect(() => {
    const firstDomain = domains[0];
    if (firstDomain === undefined) return;
    setState((prev) => {
      if (prev.domain_id !== null && domains.some((d) => d.id === prev.domain_id)) {
        return prev;
      }
      return { ...prev, domain_id: firstDomain.id };
    });
  }, [domains]);

  // High-accuracy clock tick derived from started_at (survives tab throttling & reloads)
  useEffect(() => {
    if (status !== 'running') return;
    setNowMs(Date.now());
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => {
      window.clearInterval(interval);
    };
  }, [status]);

  // beforeunload guard while running (01 §6)
  useEffect(() => {
    if (status !== 'running') return;
    const handleBeforeUnload = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [status]);

  // Close stop confirmation modal on Escape and trap Tab focus inside dialog
  useEffect(() => {
    if (pendingStop === null) return;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setPendingStop(null);
        setSaveError(null);
        return;
      }
      if (event.key === 'Tab' && dialogRef.current !== null) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (first === undefined || last === undefined) return;
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === first || !dialogRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !dialogRef.current.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [pendingStop]);

  // Focus title field (save modal) or Keep going button (discard modal) on open
  useEffect(() => {
    if (pendingStop === null) return;
    if (pendingStop.tooShort) {
      keepGoingBtnRef.current?.focus();
    } else {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }
  }, [pendingStop]);

  const elapsedMs = computeElapsedMs(state, nowMs);
  const phaseDurationMins =
    state.pomodoro_phase === 'break' ? state.pomodoro_break_mins : state.pomodoro_work_mins;
  const targetMs = phaseDurationMins * 60_000;
  const remainingMs = state.mode === 'pomodoro' ? Math.max(0, targetMs - elapsedMs) : 0;
  const isPomodoroComplete = state.mode === 'pomodoro' && status !== 'idle' && remainingMs === 0;

  const setMode = useCallback((mode: TimerMode): void => {
    setState((prev) => {
      if (prev.started_at !== null) return prev;
      return { ...prev, mode, pomodoro_phase: 'work' };
    });
  }, []);

  const setDomainId = useCallback((domainId: string | null): void => {
    setState((prev) => ({
      ...prev,
      domain_id: domainId,
      task_id: null,
      preset_title: null,
    }));
  }, []);

  const setTaskId = useCallback((taskId: string | null, taskDomainId?: string | null): void => {
    setState((prev) => ({
      ...prev,
      task_id: taskId,
      domain_id: taskDomainId ?? prev.domain_id,
      preset_title: null,
    }));
  }, []);

  const start = useCallback(
    (override?: {
      readonly domainId?: string | null;
      readonly taskId?: string | null;
      readonly title?: string | null;
    }): void => {
      const nowIso = new Date().toISOString();
      hapticMedium();
      setNowMs(Date.now());
      setState((prev) => {
        const resolvedDomainId = override?.domainId ?? prev.domain_id ?? domains[0]?.id ?? null;
        return {
          ...prev,
          domain_id: resolvedDomainId,
          task_id: override?.taskId !== undefined ? override.taskId : prev.task_id,
          preset_title: override?.title !== undefined ? override.title : prev.preset_title,
          started_at: nowIso,
          paused_at: null,
          paused_ms: 0,
          pomodoro_phase: 'work',
          pomodoro_work_mins: settingsWorkMins,
          pomodoro_break_mins: settingsBreakMins,
        };
      });
    },
    [domains, settingsWorkMins, settingsBreakMins],
  );

  const pause = useCallback((): void => {
    const nowIso = new Date().toISOString();
    setNowMs(Date.now());
    setState((prev) => {
      if (prev.started_at === null || prev.paused_at !== null) return prev;
      return { ...prev, paused_at: nowIso };
    });
  }, []);

  const resume = useCallback((): void => {
    const currentMs = Date.now();
    setNowMs(currentMs);
    setState((prev) => {
      if (prev.started_at === null || prev.paused_at === null) return prev;
      const pauseStartedMs = Date.parse(prev.paused_at);
      const extraPaused = Number.isNaN(pauseStartedMs) ? 0 : Math.max(0, currentMs - pauseStartedMs);
      return {
        ...prev,
        paused_at: null,
        paused_ms: prev.paused_ms + extraPaused,
      };
    });
  }, []);

  const resetToIdle = useCallback((): void => {
    setState((prev) => ({
      ...prev,
      started_at: null,
      paused_at: null,
      paused_ms: 0,
      pomodoro_phase: 'work',
      preset_title: null,
      pomodoro_work_mins: settingsWorkMins,
      pomodoro_break_mins: settingsBreakMins,
    }));
  }, [settingsWorkMins, settingsBreakMins]);

  const discard = useCallback((): void => {
    setPendingStop(null);
    setSaveError(null);
    resetToIdle();
  }, [resetToIdle]);

  const startBreak = useCallback((): void => {
    setNowMs(Date.now());
    setState((prev) => ({
      ...prev,
      mode: 'pomodoro',
      pomodoro_phase: 'break',
      started_at: new Date().toISOString(),
      paused_at: null,
      paused_ms: 0,
      pomodoro_break_mins: settingsBreakMins,
    }));
  }, [settingsBreakMins]);

  const requestStop = useCallback((): void => {
    if (state.started_at === null) return;
    hapticMedium();
    if (state.pomodoro_phase === 'break') {
      resetToIdle();
      showToast({ message: 'Break ended', durationMs: 2_000 });
      return;
    }

    const now = Date.now();
    const activeElapsed = computeElapsedMs(state, now);
    const domainId = state.domain_id ?? domains[0]?.id ?? null;
    if (domainId === null) {
      discard();
      return;
    }

    const selectedTask = (tasksQuery.data ?? []).find((t) => t.id === state.task_id);
    const selectedDomain = domains.find((d) => d.id === domainId);
    const defaultTitle =
      state.preset_title ??
      selectedTask?.title ??
      (selectedDomain !== undefined ? `${selectedDomain.name} focus` : 'Focus session');

    const tooShort = activeElapsed < 60_000;
    const durationMins = Math.max(1, Math.floor(activeElapsed / 60_000));
    const endedAt = state.paused_at ?? new Date(now).toISOString();

    // Pause while confirming so duration doesn't drift during confirmation
    if (state.paused_at === null) {
      setState((prev) =>
        prev.started_at !== null && prev.paused_at === null
          ? { ...prev, paused_at: endedAt }
          : prev,
      );
    }

    setSaveError(null);
    setSessionTitle(defaultTitle);
    setPendingStop({
      domainId,
      taskId: state.task_id,
      startedAt: state.started_at,
      endedAt,
      durationMins,
      elapsedMs: activeElapsed,
      defaultTitle,
      tooShort,
    });
  }, [state, domains, tasksQuery.data, resetToIdle, showToast, discard]);

  const saveSessionMutation = useMutation({
    mutationFn: (payload: {
      readonly domain_id: string;
      readonly task_id: string | null;
      readonly title: string;
      readonly started_at: string;
      readonly ended_at: string;
      readonly duration_mins: number;
    }) =>
      createTimeSession({
        ...payload,
        source: 'timer',
      }),
    onSuccess: (saved) => {
      setPendingStop(null);
      setSaveError(null);
      resetToIdle();
      void queryClient.invalidateQueries({ queryKey: queryKeys.timeSessions.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({
        message: `Logged ${formatDurationMins(saved.duration_mins)} session`,
        tone: 'success',
        durationMs: 2_800,
      });
    },
    onError: (err) => {
      setSaveError(err instanceof Error ? err.message : 'Unable to save session');
    },
  });

  const handleConfirmSave = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (pendingStop === null || pendingStop.tooShort) return;
    const trimmed = sessionTitle.trim();
    if (trimmed.length === 0) {
      setSaveError('Enter a session title');
      return;
    }
    setSaveError(null);
    saveSessionMutation.mutate({
      domain_id: pendingStop.domainId,
      task_id: pendingStop.taskId,
      title: trimmed,
      started_at: pendingStop.startedAt,
      ended_at: pendingStop.endedAt,
      duration_mins: pendingStop.durationMins,
    });
  };

  const contextValue = useMemo<FocusTimerContextValue>(
    () => ({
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
      discard,
    }),
    [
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
      discard,
    ],
  );

  const pendingDomain = pendingStop !== null ? domains.find((d) => d.id === pendingStop.domainId) : undefined;

  return (
    <FocusTimerContext.Provider value={contextValue}>
      {children}

      {pendingStop !== null ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 md:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="focus-stop-dialog-title"
          onClick={() => {
            if (!saveSessionMutation.isPending) {
              setPendingStop(null);
              setSaveError(null);
            }
          }}
        >
          <div
            ref={dialogRef}
            className="w-full max-w-[440px] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6"
            style={{ boxShadow: 'var(--shadow-modal)' }}
            onClick={(event) => {
              event.stopPropagation();
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                id="focus-stop-dialog-title"
                className="text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
              >
                {pendingStop.tooShort ? 'Discard short timer?' : 'Log focus session'}
              </h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setPendingStop(null);
                  setSaveError(null);
                }}
                className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:min-h-[36px] md:min-w-[36px]"
              >
                <X size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            {pendingStop.tooShort ? (
              <div className="mt-4 flex flex-col gap-4">
                <p className="text-[14px] leading-[20px] text-[var(--text-secondary)]">
                  Elapsed time is{' '}
                  <span className="tnum text-[var(--text-primary)]">
                    {formatTimerClock(pendingStop.elapsedMs / 1_000)}
                  </span>
                  . Sessions under 1 minute are not saved.
                </p>

                <div className="flex items-center justify-end gap-2">
                  <button
                    ref={keepGoingBtnRef}
                    type="button"
                    onClick={() => {
                      setPendingStop(null);
                      resume();
                    }}
                    className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]"
                  >
                    Keep going
                  </button>
                  <button
                    type="button"
                    onClick={discard}
                    className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] px-4 text-[13px] leading-[18px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]"
                    style={{
                      backgroundColor: 'var(--status-ignored-soft)',
                      color: 'var(--status-ignored-text)',
                    }}
                  >
                    Discard
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmSave} className="mt-4 flex flex-col gap-4">
                <div className="flex flex-wrap items-center gap-3 text-[13px] leading-[18px] text-[var(--text-secondary)]">
                  {pendingDomain !== undefined ? (
                    <span className="inline-flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="h-[6px] w-[6px] rounded-full"
                        style={{ backgroundColor: pendingDomain.color_token }}
                      />
                      <span>{pendingDomain.name}</span>
                    </span>
                  ) : null}
                  <span className="tnum rounded-full bg-[var(--bg-recessed)] px-2.5 py-0.5 text-[12px] leading-[16px] font-medium text-[var(--text-primary)]">
                    {formatDurationMins(pendingStop.durationMins)}
                  </span>
                </div>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
                    Session title
                  </span>
                  <input
                    ref={titleInputRef}
                    name="session_title"
                    type="text"
                    value={sessionTitle}
                    onChange={(event) => {
                      setSessionTitle(event.target.value);
                    }}
                    maxLength={120}
                    placeholder={pendingStop.defaultTitle}
                    className="h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none md:h-10"
                  />
                </label>

                {saveError !== null ? (
                  <p role="alert" className="text-[12px] leading-[16px]" style={{ color: 'var(--status-ignored-text)' }}>
                    {saveError}
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={saveSessionMutation.isPending}
                    onClick={discard}
                    className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] px-3 text-[13px] leading-[18px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] md:min-h-[36px]"
                    style={{ color: 'var(--status-ignored-text)' }}
                  >
                    Discard
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saveSessionMutation.isPending}
                      onClick={() => {
                        setPendingStop(null);
                        setSaveError(null);
                      }}
                      className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={saveSessionMutation.isPending}
                      className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] disabled:opacity-60 md:min-h-[36px]"
                    >
                      {saveSessionMutation.isPending ? 'Saving…' : 'Save session'}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </FocusTimerContext.Provider>
  );
}
