import { ChevronRight, Trash2 } from 'lucide-react';
import { Link, useOutletContext } from 'react-router-dom';
import type { AccentPreference, ThemePreference } from '../lib/constants';
import type { ShellOutletContext } from '../lib/shellContext';

const THEME_OPTIONS: readonly { readonly value: ThemePreference; readonly label: string }[] = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
];

const ACCENT_OPTIONS: readonly { readonly value: AccentPreference; readonly label: string }[] = [
  { value: 'teal', label: 'Forest Teal' },
  { value: 'amber', label: 'Signal Amber' },
];

export default function SettingsPage() {
  const { themePreference, accent, setThemePreference, setAccent } =
    useOutletContext<ShellOutletContext>();

  return (
    <section className="flex flex-col gap-6">
      <h1 className="hidden text-[20px] leading-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] md:block">
        Settings
      </h1>

      <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)]">
        <div className="border-b border-[var(--border-hairline)] p-4 md:p-6">
          <h2 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            Appearance
          </h2>
          <p className="mt-1 text-[13px] leading-[18px] text-[var(--text-secondary)]">
            Theme and accent preferences apply immediately across reloads.
          </p>

          <div className="mt-4 flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Theme mode">
              {THEME_OPTIONS.map((option) => {
                const selected = themePreference === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setThemePreference(option.value);
                    }}
                    className={[
                      'min-h-[44px] cursor-pointer rounded-[6px] border px-4 text-[13px] leading-[18px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]',
                      selected
                        ? 'surface-border-focus bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    ].join(' ')}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Accent color">
              {ACCENT_OPTIONS.map((option) => {
                const selected = accent === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setAccent(option.value);
                    }}
                    className={[
                      'min-h-[44px] cursor-pointer rounded-[6px] border px-4 text-[13px] leading-[18px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]',
                      selected
                        ? 'surface-border-focus bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    ].join(' ')}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <Link
          to="/settings/trash"
          className="flex min-h-[56px] items-center justify-between gap-4 px-4 py-3 text-[14px] leading-[20px] text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] md:px-6"
        >
          <span className="flex items-center gap-3 font-medium">
            <Trash2
              size={18}
              strokeWidth={1.75}
              className="text-[var(--text-secondary)]"
              aria-hidden="true"
            />
            Trash
          </span>
          <ChevronRight
            size={18}
            strokeWidth={1.75}
            className="text-[var(--text-muted)]"
            aria-hidden="true"
          />
        </Link>
      </div>
    </section>
  );
}
