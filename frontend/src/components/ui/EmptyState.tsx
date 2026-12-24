import type { ReactNode } from 'react';

interface EmptyStateProps {
  readonly message: string;
  readonly action?: ReactNode | undefined;
}

export function EmptyState({ message, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-start justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6">
      <p className="text-[14px] leading-[20px] text-[var(--text-secondary)]">{message}</p>
      {action !== undefined ? <div className="mt-4 flex items-center gap-2">{action}</div> : null}
    </div>
  );
}
