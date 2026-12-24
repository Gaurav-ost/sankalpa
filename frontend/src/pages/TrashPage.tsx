import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState';

export default function TrashPage() {
  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          to="/settings"
          className="inline-flex min-h-[44px] w-fit items-center gap-1.5 rounded-[6px] text-[13px] leading-[18px] font-medium text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:text-[var(--text-primary)] md:min-h-[32px]"
        >
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>Settings</span>
        </Link>
        <h1 className="hidden text-[20px] leading-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] md:block">
          Trash
        </h1>
      </div>

      <EmptyState message="Trash is empty" />
    </section>
  );
}
