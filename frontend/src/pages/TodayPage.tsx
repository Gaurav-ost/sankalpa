import { Mic, Plus } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState';
import type { ShellOutletContext } from '../lib/shellContext';

export default function TodayPage() {
  const { notifyStub } = useOutletContext<ShellOutletContext>();

  return (
    <section className="flex flex-col gap-6">
      <h1 className="hidden text-[20px] leading-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] md:block">
        Today
      </h1>

      <EmptyState
        message="Nothing planned for today"
        action={
          <>
            <button
              type="button"
              onClick={() => {
                notifyStub('Task creation is a shell stub in this scaffold.');
              }}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]"
            >
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Add task</span>
            </button>
            <button
              type="button"
              aria-label="Voice command"
              onClick={() => {
                notifyStub('Voice capture is a shell stub in this scaffold.');
              }}
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:min-h-[36px] md:min-w-[36px]"
            >
              <Mic size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </>
        }
      />
    </section>
  );
}
