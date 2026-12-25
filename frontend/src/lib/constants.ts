export const APP_NAME = 'SANKALPA';

export const STORAGE_KEYS = {
  theme: 'sankalpa-theme',
  accent: 'sankalpa-accent',
  focusTimer: 'sankalpa-focus-timer',
  horizonsCollapsed: 'sankalpa-today-horizons-collapsed',
  dailyFocusTargetMins: 'sankalpa-daily-focus-target-mins',
} as const;

export const DEFAULT_DAILY_FOCUS_TARGET_MINS = 240;

export const SCHEDULE_BLOCKS_CHANGED_EVENT = 'sankalpa:schedule-blocks-changed';

export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';
export type AccentPreference = 'teal' | 'amber';

export type QuickAddEntity =
  | 'task'
  | 'schedule_block'
  | 'time_session'
  | 'tracker_entry'
  | 'goal'
  | 'pipeline_item'
  | 'domain';
