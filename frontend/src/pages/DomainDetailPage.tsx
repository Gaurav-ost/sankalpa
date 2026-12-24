import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState } from '../components/ui/EmptyState';

export default function DomainDetailPage() {
  const { id } = useParams();
  const domainLabel = id !== undefined && id.length > 0 ? decodeURIComponent(id) : 'Domain';

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          to="/domains"
          className="inline-flex min-h-[44px] w-fit items-center gap-1.5 rounded-[6px] text-[13px] leading-[18px] font-medium text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:text-[var(--text-primary)] md:min-h-[32px]"
        >
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>Domains</span>
        </Link>
        <h1 className="truncate text-[20px] leading-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
          {domainLabel}
        </h1>
      </div>

      <div className="flex flex-col gap-4">
        <h2 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
          Trackers
        </h2>
        <EmptyState message="No trackers yet" />
      </div>

      <div className="flex flex-col gap-4">
        <h2 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
          Pipeline
        </h2>
        <EmptyState message="Nothing in the pipeline" />
      </div>
    </section>
  );
}
