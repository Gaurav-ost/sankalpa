import { RotateCcw } from 'lucide-react';

interface WidgetErrorProps {
  readonly message: string;
  readonly onRetry: () => void;
}

export function WidgetError({ message, onRetry }: WidgetErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 sm:flex-row sm:items-center md:p-6"
    >
      <p className="text-[13px] leading-[18px] text-[var(--text-secondary)]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="hover-surface-border-focus inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)]"
      >
        <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
        <span>Retry</span>
      </button>
    </div>
  );
}
