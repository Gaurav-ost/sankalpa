export const APP_NAME = 'SANKALPA';

export const STORAGE_KEYS = {
  theme: 'sankalpa-theme',
  accent: 'sankalpa-accent',
} as const;

export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';
export type AccentPreference = 'teal' | 'amber';
