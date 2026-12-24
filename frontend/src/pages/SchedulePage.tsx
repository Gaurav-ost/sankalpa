import { Plus } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState';
import type { ShellOutletContext } from '../lib/shellContext';

export default function SchedulePage() {
  const { notifyStub } = useOutletContext<ShellOutletContext>();

  return (
    <section className="flex flex-col gap-6">
      <h1 className="hidden text-[20px] leading-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] md:block">
        Schedule
      </h1>

      <div className="flex flex-col gap-4">
        <h2 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
          Weekly timetable
        </h2>
        <EmptyState
          message="No blocks scheduled"
          action={
            <button
              type="button"
              onClick={() => {
                notifyStub('Schedule block creation is a shell stub in this scaffold.');
              }}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]"
            >
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Add block</span>
            </button>
          }
        />
      </div>

      <div className="flex flex-col gap-4">
        <h2 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
          Upcoming
        </h2>
        <EmptyState message="Nothing scheduled ahead" />
      </div>
    </section>
  );
}
