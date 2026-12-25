import { ArrowUpDown, Plus, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  formatDomainSummary,
  formatShortDate,
  formatStatusPill,
  getStatusStyles,
  sortDomainsAttentionFirst,
} from '../../lib/format';
import type { DomainHealth } from '../../types/api';
import { EmptyState } from '../ui/EmptyState';

interface DomainHealthGridProps {
  readonly domains: readonly DomainHealth[];
  readonly attentionFirst: boolean;
  readonly blindSpotFilterActive: boolean;
  readonly onToggleAttentionFirst: () => void;
  readonly onClearBlindSpotFilter: () => void;
  readonly onNewDomainStub: () => void;
}

function DomainSparkBar({ domain }: { readonly domain: DomainHealth }) {
  const days = domain.spark_7d;
  const maxEffort = days.reduce((max, item) => Math.max(max, item.effort_mins), 0);

  return (
    <div
      className="flex h-[36px] w-[112px] shrink-0 items-end gap-1"
      role="img"
      aria-label={`7-day activity for ${domain.name}`}
    >
      {days.map((day, index) => {
        const isToday = index === days.length - 1;
        const isActive = day.effort_mins > 0 && maxEffort > 0;
        const heightPct = isActive ? Math.max(10, Math.round((day.effort_mins / maxEffort) * 100)) : 0;
        const tooltip = `${formatShortDate(day.day)} · ${String(day.effort_mins)}m effort`;

        return (
          <div
            key={day.day}
            title={tooltip}
            className="spark-bar-grow min-h-[3px] flex-1 rounded-t-[2px]"
            style={{
              height: isActive ? `${String(heightPct)}%` : '3px',
              backgroundColor: isActive ? domain.color_token : 'var(--bg-recessed)',
              opacity: isActive ? (isToday ? 1 : 0.85) : 1,
              animationDelay: `${String(index * 35)}ms`,
            }}
          />
        );
      })}
    </div>
  );
}

export function DomainHealthGrid({
  domains,
  attentionFirst,
  blindSpotFilterActive,
  onToggleAttentionFirst,
  onClearBlindSpotFilter,
  onNewDomainStub,
}: DomainHealthGridProps) {
  const filtered = blindSpotFilterActive
    ? domains.filter((domain) => domain.status === 'ignored')
    : domains;
  const visible = attentionFirst ? sortDomainsAttentionFirst(filtered) : [...filtered];

  return (
    <section aria-labelledby="pulse-domain-health-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2
            id="pulse-domain-health-heading"
            className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            Domain Health
          </h2>
          {blindSpotFilterActive ? (
            <button
              type="button"
              onClick={onClearBlindSpotFilter}
              aria-label="Blind spots only, clear filter"
              className="inline-flex min-h-[44px] cursor-pointer items-center"
            >
              <span
                className="inline-flex h-[28px] items-center gap-1 rounded-full px-3 text-[12px] leading-[16px] font-medium"
                style={{
                  backgroundColor: 'var(--status-ignored-soft)',
                  color: 'var(--status-ignored-text)',
                }}
              >
                <span>Blind spots only</span>
                <X size={12} strokeWidth={2} aria-hidden="true" />
              </span>
            </button>
          ) : null}
        </div>

        {domains.length > 1 ? (
          <button
            type="button"
            onClick={onToggleAttentionFirst}
            aria-pressed={attentionFirst}
            className="inline-flex min-h-[44px] cursor-pointer items-center"
          >
            <span
              className="hover-surface-border-focus inline-flex h-[32px] items-center gap-1.5 rounded-[6px] border px-3 text-[12px] leading-[16px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)]"
              style={{
                borderColor: attentionFirst ? 'var(--accent)' : 'var(--border-hairline)',
                backgroundColor: attentionFirst ? 'var(--accent-soft)' : 'var(--bg-panel)',
                color: attentionFirst ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              <ArrowUpDown size={13} strokeWidth={1.75} aria-hidden="true" />
              <span>Attention First</span>
            </span>
          </button>
        ) : null}
      </div>

      {domains.length === 0 ? (
        <EmptyState
          art="domains"
          message="Create your first domain to start tracking."
          action={
            <button
              type="button"
              onClick={onNewDomainStub}
              className="tactile-press hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)]"
            >
              <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>New domain</span>
            </button>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          art="search"
          message="No matches"
          action={
            <button
              type="button"
              onClick={onClearBlindSpotFilter}
              className="tactile-press hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)]"
            >
              Show all domains
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[repeat(auto-fill,minmax(300px,1fr))] md:gap-4">
          {visible.map((domain, index) => {
            const pill = getStatusStyles(domain.status);
            const pillText = formatStatusPill(domain.status, domain.days_inactive);
            const summary = formatDomainSummary(domain);

            return (
              <Link
                key={domain.domain_id}
                to={`/domains/${domain.domain_id}`}
                className="editorial-card editorial-card-lift stagger-enter flex min-h-[44px] flex-col rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6"
                style={{ animationDelay: `${String(Math.min(index, 6) * 40)}ms` }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-[6px] w-[6px] shrink-0 rounded-full"
                      style={{ backgroundColor: domain.color_token }}
                    />
                    <span className="truncate text-[14px] leading-[20px] font-medium text-[var(--text-primary)]">
                      {domain.name}
                    </span>
                  </div>

                  <span
                    className="tnum shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] leading-[16px] font-medium"
                    style={{
                      backgroundColor: pill.softVar,
                      color: pill.colorVar,
                    }}
                  >
                    {pillText}
                  </span>
                </div>

                <div className="mt-3 flex items-end justify-between gap-4">
                  <DomainSparkBar domain={domain} />
                  <p
                    title={summary}
                    className="min-w-0 flex-1 truncate text-right text-[12px] leading-[16px] text-[var(--text-secondary)]"
                  >
                    {summary}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
