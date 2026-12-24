import { Plus, Settings } from 'lucide-react';
import { Link } from 'react-router-dom';

interface MobileHeaderProps {
  readonly title: string;
  readonly onOpenQuickAdd: () => void;
}

export function MobileHeader({ title, onOpenQuickAdd }: MobileHeaderProps) {
  return (
    <header
      className="sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] md:hidden"
      style={{ paddingTop: 'calc(8px + env(safe-area-inset-top, 0px))' }}
    >
      <div className="flex h-[52px] items-center justify-between gap-2 px-4">
        <h1 className="truncate text-[17px] leading-[24px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          {title}
        </h1>

        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={onOpenQuickAdd}
            aria-label="Add item"
            className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)]"
          >
            <Plus size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>

          <Link
            to="/settings"
            aria-label="Settings"
            className="flex h-[44px] w-[44px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)]"
          >
            <Settings size={18} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </header>
  );
}
