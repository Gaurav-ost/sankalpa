import { useCallback, useEffect, useState } from 'react';
import {
  STORAGE_KEYS,
  type AccentPreference,
  type ResolvedTheme,
  type ThemePreference,
} from '../lib/constants';
import { syncStatusBarTheme } from '../mobile/statusBar';

function readStoredTheme(): ThemePreference {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.theme);
    if (raw === 'dark' || raw === 'light' || raw === 'system') {
      return raw;
    }
  } catch {
    return 'dark';
  }
  return 'dark';
}

function readStoredAccent(): AccentPreference {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.accent);
    if (raw === 'teal' || raw === 'amber') {
      return raw;
    }
  } catch {
    return 'teal';
  }
  return 'teal';
}

function getSystemTheme(): ResolvedTheme {
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function applyDocumentTheme(resolved: ResolvedTheme, accent: AccentPreference): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', resolved);
  root.setAttribute('data-accent', accent);

  const canvasColor = window.getComputedStyle(root).getPropertyValue('--bg-canvas').trim();
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme && canvasColor.length > 0) {
    metaTheme.setAttribute('content', canvasColor);
  }
}

export interface ThemeState {
  readonly themePreference: ThemePreference;
  readonly resolvedTheme: ResolvedTheme;
  readonly accent: AccentPreference;
  readonly setThemePreference: (pref: ThemePreference) => void;
  readonly toggleTheme: () => void;
  readonly setAccent: (accent: AccentPreference) => void;
}

export function useTheme(): ThemeState {
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>(readStoredTheme);
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme);
  const [accent, setAccentState] = useState<AccentPreference>(readStoredAccent);

  const resolvedTheme: ResolvedTheme = themePreference === 'system' ? systemTheme : themePreference;

  useEffect(() => {
    applyDocumentTheme(resolvedTheme, accent);
    void syncStatusBarTheme(resolvedTheme);
  }, [resolvedTheme, accent]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: light)');
    const handleChange = (event: MediaQueryListEvent): void => {
      setSystemTheme(event.matches ? 'light' : 'dark');
    };
    media.addEventListener('change', handleChange);
    return () => {
      media.removeEventListener('change', handleChange);
    };
  }, []);

  const setThemePreference = useCallback((pref: ThemePreference): void => {
    setThemePreferenceState(pref);
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, pref);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const toggleTheme = useCallback((): void => {
    const next: ResolvedTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
    setThemePreference(next);
  }, [resolvedTheme, setThemePreference]);

  const setAccent = useCallback((nextAccent: AccentPreference): void => {
    setAccentState(nextAccent);
    try {
      window.localStorage.setItem(STORAGE_KEYS.accent, nextAccent);
    } catch {
      /* ignore storage errors */
    }
  }, []);

  return {
    themePreference,
    resolvedTheme,
    accent,
    setThemePreference,
    toggleTheme,
    setAccent,
  };
}
