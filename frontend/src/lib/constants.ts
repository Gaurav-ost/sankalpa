export const APP_NAME = 'SANKALPA';

export const STORAGE_KEYS = {
  theme: 'sankalpa-theme',
  accent: 'sankalpa-accent',
  focusTimer: 'sankalpa-focus-timer',
  horizonsCollapsed: 'sankalpa-today-horizons-collapsed',
} as const;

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
