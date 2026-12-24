import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState';

export default function PulsePage() {
  return (
    <section className="flex flex-col gap-6">
      <h1 className="hidden text-[20px] leading-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] md:block">
        Pulse
      </h1>

      <EmptyState
        message="Your Pulse fills in as you log time, tasks, and check-ins."
        action={
          <Link
            to="/today"
            className="hover-surface-border-focus inline-flex min-h-[44px] items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]"
          >
            Open Today
          </Link>
        }
      />
    </section>
  );
}
