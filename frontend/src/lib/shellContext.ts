import type { OpenAiCommandOptions } from '../hooks/aiCommandContext';
import type {
  AccentPreference,
  QuickAddEntity,
  ResolvedTheme,
  ThemePreference,
} from './constants';

export interface ShellOutletContext {
  readonly themePreference: ThemePreference;
  readonly resolvedTheme: ResolvedTheme;
  readonly accent: AccentPreference;
  readonly setThemePreference: (pref: ThemePreference) => void;
  readonly toggleTheme: () => void;
  readonly setAccent: (accent: AccentPreference) => void;
  readonly openQuickAdd: (initialEntity?: QuickAddEntity) => void;
  readonly openAiCommand: (options?: OpenAiCommandOptions) => void;
  readonly notifyStub: (message: string) => void;
}
