import { Plus } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { APP_NAME } from '../../lib/constants';
import { FOOTER_NAV_ITEMS, PRIMARY_NAV_ITEMS, type NavItem } from '../../lib/navigation';
import type { Domain } from '../../types/api';

interface SidebarProps {
  readonly domains: readonly Domain[];
  readonly overdueByDomain: ReadonlyMap<string, number>;
  readonly isDomainsLoading: boolean;
  readonly isDomainsError: boolean;
  readonly onRetryDomains: () => void;
  readonly onNewDomainStub: () => void;
}

function SidebarNavItem({ item }: { readonly item: NavItem }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.path}
      end={item.end === true}
      className={({ isActive }) =>
        [
          'relative flex h-10 items-center gap-3 rounded-[6px] px-4 text-[14px] leading-[20px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)]',
          isActive
            ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)]',
        ].join(' ')
      }
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            <span
              aria-hidden="true"
              className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[var(--accent)]"
            />
          ) : null}
          <Icon size={18} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
          <span className="truncate">{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

export function Sidebar({
  domains,
  overdueByDomain,
  isDomainsLoading,
  isDomainsError,
  onRetryDomains,
  onNewDomainStub,
}: SidebarProps) {
  return (
    <aside
      aria-label="Primary navigation"
      className="fixed inset-y-0 left-0 z-30 hidden w-[240px] flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-panel)] lg:flex"
    >
      <div className="flex h-[56px] shrink-0 items-center px-4">
        <span className="text-[15px] leading-[20px] font-semibold tracking-[0.08em] text-[var(--text-primary)]">
          {APP_NAME}
          <span className="text-[var(--accent)]">.</span>
        </span>
      </div>

      <nav className="flex flex-col gap-1 px-3 py-2" aria-label="Main">
        {PRIMARY_NAV_ITEMS.map((item) => (
          <SidebarNavItem key={item.path} item={item} />
        ))}
      </nav>

      <div className="mx-3 my-3 border-t border-[var(--border-hairline)]" />

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3">
        <p className="mb-2 px-4 text-[11px] leading-[16px] font-medium tracking-[0.06em] text-[var(--text-secondary)] uppercase">
          Domains
        </p>

        {isDomainsLoading && domains.length === 0 ? (
          <p className="px-4 py-2 text-[13px] leading-[18px] text-[var(--text-muted)]">
            Loading domains…
          </p>
        ) : isDomainsError && domains.length === 0 ? (
          <div className="flex items-center justify-between gap-2 px-4 py-2">
            <span className="text-[12px] leading-[16px] text-[var(--text-muted)]">
              Unable to load
            </span>
            <button
              type="button"
              onClick={onRetryDomains}
              className="cursor-pointer text-[12px] leading-[16px] font-medium text-[var(--accent-text)] hover:underline"
            >
              Retry
            </button>
          </div>
        ) : domains.length === 0 ? (
          <p className="px-4 py-2 text-[13px] leading-[18px] text-[var(--text-muted)]">
            No domains yet
          </p>
        ) : (
          <nav aria-label="Domains" className="flex flex-col gap-1">
            {domains.map((domain) => {
              const overdueCount = overdueByDomain.get(domain.id) ?? 0;
              return (
                <NavLink
                  key={domain.id}
                  to={`/domains/${domain.id}`}
                  className={({ isActive }) =>
                    [
                      'relative flex h-9 items-center gap-2 rounded-[6px] px-4 text-[13px] leading-[18px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)]',
                      isActive
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)]',
                    ].join(' ')
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[var(--accent)]"
                        />
                      ) : null}
                      <span
                        aria-hidden="true"
                        className="h-[6px] w-[6px] shrink-0 rounded-full"
                        style={{ backgroundColor: domain.color_token }}
                      />
                      <span className="min-w-0 flex-1 truncate">{domain.name}</span>
                      {overdueCount > 0 ? (
                        <span
                          title={`${String(overdueCount)} overdue`}
                          className="tnum shrink-0 text-[11px] leading-[16px] font-medium"
                          style={{ color: 'var(--status-ignored-text)' }}
                        >
                          {String(overdueCount)}
                        </span>
                      ) : null}
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        )}

        <button
          type="button"
          onClick={onNewDomainStub}
          className="mt-1 flex h-9 w-full cursor-pointer items-center gap-2 rounded-[6px] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)]"
        >
          <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>New domain</span>
        </button>
      </div>

      <nav
        className="flex shrink-0 flex-col gap-1 border-t border-[var(--border-hairline)] px-3 py-3"
        aria-label="System"
      >
        {FOOTER_NAV_ITEMS.map((item) => (
          <SidebarNavItem key={item.path} item={item} />
        ))}
      </nav>
    </aside>
  );
}
