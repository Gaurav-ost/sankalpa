import type { ReactNode } from 'react';
import { EmptyStateArt, type EmptyArtVariant } from './EmptyStateArt';

interface EmptyStateProps {
  readonly message: string;
  readonly art?: EmptyArtVariant | undefined;
  readonly action?: ReactNode | undefined;
}

export function EmptyState({ message, art, action }: EmptyStateProps) {
  return (
    <div className="editorial-card flex flex-col items-start justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6">
      {art !== undefined ? (
        <div className="mb-3">
          <EmptyStateArt variant={art} />
        </div>
      ) : null}
      <p className="text-[14px] leading-[20px] text-[var(--text-secondary)]">{message}</p>
      {action !== undefined ? <div className="mt-4 flex items-center gap-2">{action}</div> : null}
    </div>
  );
}
