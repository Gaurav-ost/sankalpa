import { createContext, useContext } from 'react';

export type TimerMode = 'stopwatch' | 'pomodoro';
export type TimerStatus = 'idle' | 'running' | 'paused';
export type PomodoroPhase = 'work' | 'break';

export interface FocusTimerState {
  readonly mode: TimerMode;
  readonly domain_id: string | null;
  readonly task_id: string | null;
  readonly started_at: string | null;
  readonly paused_at: string | null;
  readonly paused_ms: number;
  readonly pomodoro_work_mins: number;
  readonly pomodoro_break_mins: number;
  readonly pomodoro_phase: PomodoroPhase;
  readonly preset_title: string | null;
}

export interface FocusTimerContextValue {
  readonly state: FocusTimerState;
  readonly status: TimerStatus;
  readonly elapsedMs: number;
  readonly remainingMs: number;
  readonly isPomodoroComplete: boolean;
  readonly setMode: (mode: TimerMode) => void;
  readonly setDomainId: (domainId: string | null) => void;
  readonly setTaskId: (taskId: string | null, taskDomainId?: string | null) => void;
  readonly start: (override?: {
    readonly domainId?: string | null;
    readonly taskId?: string | null;
    readonly title?: string | null;
  }) => void;
  readonly pause: () => void;
  readonly resume: () => void;
  readonly requestStop: () => void;
  readonly startBreak: () => void;
  readonly discard: () => void;
}

export const FocusTimerContext = createContext<FocusTimerContextValue | null>(null);

export function useFocusTimer(): FocusTimerContextValue {
  const ctx = useContext(FocusTimerContext);
  if (ctx === null) {
    throw new Error('useFocusTimer must be used within FocusTimerProvider');
  }
  return ctx;
}
