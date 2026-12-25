import { MoreVertical, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DomainModal } from '../components/modals/DomainModal';
import { WidgetError } from '../components/pulse/WidgetError';
import { EmptyState } from '../components/ui/EmptyState';
import { useDomainMutations } from '../hooks/useDomainData';
import { useDomains, usePulse } from '../hooks/usePulseData';
import { useSwipe } from '../hooks/useSwipe';
import {
  formatHours,
  formatStatusPill,
  getStatusStyles,
} from '../lib/format';
import type { Domain, DomainHealth } from '../types/api';

function formatHubSummary(health: DomainHealth | undefined): string {
  if (health === undefined) return '—';
  const taskLabel = `${String(health.open_tasks)} ${
    health.open_tasks === 1 ? 'open task' : 'open tasks'
  }`;
  return `${formatHours(health.focus_mins_w0)} this week · ${taskLabel}`;
}

interface DomainHubRowProps {
  readonly domain: Domain;
  readonly health: DomainHealth | undefined;
  readonly menuOpen: boolean;
  readonly onToggleMenu: () => void;
  readonly onCloseMenu: () => void;
  readonly onEdit: () => void;
  readonly onArchive: () => void;
  readonly onOpenSheet: () => void;
}

function DomainHubRow({
  domain,
  health,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onEdit,
  onArchive,
  onOpenSheet,
}: DomainHubRowProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const pill = health !== undefined ? getStatusStyles(health.status) : null;
  const pillText =
    health !== undefined ? formatStatusPill(health.status, health.days_inactive) : null;
  const summary = formatHubSummary(health);

  const longPress = useSwipe({
    enabled: true,
    onLongPress: () => {
      onOpenSheet();
    },
  });

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (event: MouseEvent): void => {
      if (menuRef.current !== null && !menuRef.current.contains(event.target as Node)) {
        onCloseMenu();
      }
    };
    const handleEsc = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onCloseMenu();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen, onCloseMenu]);

  return (
    <li
      className="relative flex min-h-[64px] items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 transition-colors duration-[120ms] ease-[var(--ease-crisp)] first:rounded-t-[8px] last:rounded-b-[8px] last:border-b-0 hover:bg-[var(--bg-recessed)] md:min-h-[56px]"
      {...longPress.handlers}
    >
      <Link
        to={`/domains/${domain.id}`}
        className="flex min-h-[64px] min-w-0 flex-1 flex-col justify-center gap-1 py-2 md:min-h-[56px] md:flex-row md:items-center md:justify-between md:gap-3"
      >
        <div className="flex min-w-0 items-center justify-between gap-2 md:flex-1 md:gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="h-[6px] w-[6px] shrink-0 rounded-full"
              style={{ backgroundColor: domain.color_token }}
            />
            <span className="truncate text-[14px] leading-[20px] font-medium text-[var(--text-primary)]">
              {domain.name}
            </span>
          </div>

          {pill !== null && pillText !== null ? (
            <span
              className="tnum shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] leading-[16px] font-medium md:hidden"
              style={{
                backgroundColor: pill.softVar,
                color: pill.colorVar,
              }}
            >
              {pillText}
            </span>
          ) : null}
        </div>

        <span className="tnum pl-4 text-[12px] leading-[16px] text-[var(--text-secondary)] md:ml-auto md:truncate md:pl-0 md:text-right">
          {summary}
        </span>

        {pill !== null && pillText !== null ? (
          <span
            className="tnum hidden shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] leading-[16px] font-medium md:inline-flex"
            style={{
              backgroundColor: pill.softVar,
              color: pill.colorVar,
            }}
          >
            {pillText}
          </span>
        ) : null}
      </Link>

      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          aria-label={`Actions for ${domain.name}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={onToggleMenu}
          className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] md:h-9 md:w-9"
        >
          <MoreVertical size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>

        {menuOpen ? (
          <div
            role="menu"
            className="absolute right-0 top-[calc(100%+4px)] z-30 min-w-[160px] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] py-1"
            style={{ boxShadow: 'var(--shadow-modal)' }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCloseMenu();
                onEdit();
              }}
              className="flex min-h-[44px] w-full cursor-pointer items-center gap-2 px-3 text-left text-[13px] leading-[18px] text-[var(--text-primary)] hover:bg-[var(--bg-recessed)] md:min-h-[36px]"
            >
              <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCloseMenu();
                onArchive();
              }}
              className="flex min-h-[44px] w-full cursor-pointer items-center gap-2 px-3 text-left text-[13px] leading-[18px] hover:bg-[var(--bg-recessed)] md:min-h-[36px]"
              style={{ color: 'var(--status-ignored-text)' }}
            >
              <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Archive</span>
            </button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

export default function DomainsPage() {
  const domainsQuery = useDomains(false);
  const pulseQuery = usePulse({});
  const mutations = useDomainMutations();

  const [filterText, setFilterText] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [sheetDomain, setSheetDomain] = useState<Domain | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDomain, setEditingDomain] = useState<Domain | null>(null);

  const domains = useMemo(() => domainsQuery.data ?? [], [domainsQuery.data]);
  const healthMap = useMemo(() => {
    const map = new Map<string, DomainHealth>();
    for (const row of pulseQuery.data?.domain_health ?? []) {
      map.set(row.domain_id, row);
    }
    return map;
  }, [pulseQuery.data?.domain_health]);

  const filteredDomains = useMemo(() => {
    const needle = filterText.trim().toLowerCase();
    if (needle.length === 0) return domains;
    return domains.filter(
      (domain) =>
        domain.name.toLowerCase().includes(needle) ||
        domain.slug.toLowerCase().includes(needle),
    );
  }, [domains, filterText]);

  useEffect(() => {
    if (sheetDomain === null) return;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setSheetDomain(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [sheetDomain]);

  const openCreateModal = (): void => {
    setEditingDomain(null);
    setModalOpen(true);
  };

  const openEditModal = (domain: Domain): void => {
    setEditingDomain(domain);
    setModalOpen(true);
  };

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-4">
        <h1 className="hidden text-[20px] leading-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] md:block">
          Domains
        </h1>

        <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-2">
          {/* Mobile: full-width secondary button under header (03 §3) */}
          <button
            type="button"
            onClick={openCreateModal}
            className="hover-surface-border-focus inline-flex h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:hidden"
          >
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>New domain</span>
          </button>

          <label className="relative flex w-full items-center md:w-[240px]">
            <Search
              size={15}
              strokeWidth={1.75}
              aria-hidden="true"
              className="pointer-events-none absolute left-3 text-[var(--text-muted)]"
            />
            <input
              id="domains-filter"
              name="domains_filter"
              type="search"
              value={filterText}
              onChange={(e) => {
                setFilterText(e.target.value);
              }}
              placeholder="Filter domains…"
              aria-label="Filter domains"
              className="h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] pr-3 pl-9 text-[13px] leading-[18px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none md:h-9"
            />
          </label>

          {/* Desktop: primary CTA button */}
          <button
            type="button"
            onClick={openCreateModal}
            className="hidden h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] md:inline-flex"
          >
            <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>New domain</span>
          </button>
        </div>
      </div>

      {domainsQuery.isError ? (
        <WidgetError
          message={domainsQuery.error.message || 'Unable to load domains'}
          onRetry={() => {
            void domainsQuery.refetch();
          }}
        />
      ) : domainsQuery.isLoading && domains.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-[13px] leading-[18px] text-[var(--text-muted)]">
          Loading domains…
        </div>
      ) : domains.length === 0 ? (
        <EmptyState
          message="Create your first domain to start tracking."
          action={
            <button
              type="button"
              onClick={openCreateModal}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]"
            >
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>New domain</span>
            </button>
          }
        />
      ) : filteredDomains.length === 0 ? (
        <EmptyState
          message="No matches"
          action={
            <button
              type="button"
              onClick={() => {
                setFilterText('');
              }}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[36px]"
            >
              Clear filter
            </button>
          }
        />
      ) : (
        <ul
          aria-label="Active domains"
          className="m-0 list-none rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-0"
        >
          {filteredDomains.map((domain) => (
            <DomainHubRow
              key={domain.id}
              domain={domain}
              health={healthMap.get(domain.id)}
              menuOpen={openMenuId === domain.id}
              onToggleMenu={() => {
                setOpenMenuId((prev) => (prev === domain.id ? null : domain.id));
              }}
              onCloseMenu={() => {
                setOpenMenuId((prev) => (prev === domain.id ? null : prev));
              }}
              onEdit={() => {
                openEditModal(domain);
              }}
              onArchive={() => {
                mutations.archiveDomain.mutate(domain);
              }}
              onOpenSheet={() => {
                setSheetDomain(domain);
              }}
            />
          ))}
        </ul>
      )}

      {/* Mobile Long-Press Action Sheet */}
      {sheetDomain !== null ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Domain actions"
          onClick={() => {
            setSheetDomain(null);
          }}
        >
          <div
            className="w-full rounded-t-[8px] border-t border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 pt-4"
            style={{
              paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
              boxShadow: 'var(--shadow-modal)',
            }}
            onClick={(event) => {
              event.stopPropagation();
            }}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-[6px] w-[6px] shrink-0 rounded-full"
                  style={{ backgroundColor: sheetDomain.color_token }}
                />
                <p className="truncate text-[14px] leading-[20px] font-semibold text-[var(--text-primary)]">
                  {sheetDomain.name}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setSheetDomain(null);
                }}
                className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)]"
              >
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col">
              <button
                type="button"
                onClick={() => {
                  const target = sheetDomain;
                  setSheetDomain(null);
                  openEditModal(target);
                }}
                className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 border-b border-[var(--border-hairline)] px-2 text-left text-[14px] leading-[20px] text-[var(--text-primary)]"
              >
                <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Edit domain</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = sheetDomain;
                  setSheetDomain(null);
                  mutations.archiveDomain.mutate(target);
                }}
                className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 px-2 text-left text-[14px] leading-[20px]"
                style={{ color: 'var(--status-ignored-text)' }}
              >
                <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Archive domain</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {modalOpen ? (
        <DomainModal
          domain={editingDomain}
          existingDomains={domains}
          isSaving={mutations.createDomain.isPending || mutations.updateDomain.isPending}
          onClose={() => {
            setModalOpen(false);
            setEditingDomain(null);
          }}
          onCreate={async (input) => {
            await mutations.createDomain.mutateAsync(input);
          }}
          onUpdate={async (domainId, input) => {
            await mutations.updateDomain.mutateAsync({ domainId, input });
          }}
        />
      ) : null}
    </section>
  );
}
