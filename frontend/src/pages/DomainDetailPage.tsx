import { ArrowLeft, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { DomainHorizonsTab } from '../components/domains/DomainHorizonsTab';
import { DomainPipelineTab } from '../components/domains/DomainPipelineTab';
import { DomainSyllabusTab } from '../components/domains/DomainSyllabusTab';
import { DomainTasksTab } from '../components/domains/DomainTasksTab';
import { DomainTrackersTab } from '../components/domains/DomainTrackersTab';
import { DomainModal } from '../components/modals/DomainModal';
import { WidgetError } from '../components/pulse/WidgetError';
import { EmptyState } from '../components/ui/EmptyState';
import {
  useDomain,
  useDomainGoals,
  useDomainMutations,
  useDomainPipelineItems,
} from '../hooks/useDomainData';
import { useDomains, usePulse } from '../hooks/usePulseData';
import { useSettings } from '../hooks/useTodayData';
import { getTodayStr } from '../lib/date';
import { formatStatusPill, getStatusStyles } from '../lib/format';

type DomainTab = 'tasks' | 'trackers' | 'horizons' | 'syllabus' | 'pipeline';

const VALID_TABS = new Set<DomainTab>(['tasks', 'trackers', 'horizons', 'syllabus', 'pipeline']);

function parseTab(raw: string | null): DomainTab {
  if (raw !== null && VALID_TABS.has(raw as DomainTab)) {
    return raw as DomainTab;
  }
  return 'tasks';
}

export default function DomainDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const domainQuery = useDomain(id);
  const domainsQuery = useDomains(false);
  const pulseQuery = usePulse({});
  const settingsQuery = useSettings();
  const goalsQuery = useDomainGoals(id);
  const pipelineQuery = useDomainPipelineItems(id);
  const mutations = useDomainMutations();

  const [editOpen, setEditOpen] = useState(false);

  const timeZone = settingsQuery.data?.timezone ?? 'Asia/Kolkata';
  const todayStr = getTodayStr(timeZone);
  const domain = domainQuery.data;
  const allDomains = domainsQuery.data ?? [];
  const goals = goalsQuery.data ?? [];

  const health = useMemo(
    () =>
      domain !== undefined
        ? pulseQuery.data?.domain_health.find((row) => row.domain_id === domain.id)
        : undefined,
    [domain, pulseQuery.data?.domain_health],
  );

  const showPipelineTab =
    domain !== undefined &&
    (domain.has_pipeline || (pipelineQuery.data?.length ?? 0) > 0);

  const requestedTab = parseTab(searchParams.get('tab'));
  const activeTab: DomainTab = requestedTab;

  const setActiveTab = (tab: DomainTab): void => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  if (id === undefined || id.length === 0) {
    return (
      <section className="flex flex-col gap-6">
        <EmptyState
          message="Domain not found."
          action={
            <Link
              to="/domains"
              className="hover-surface-border-focus inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
            >
              <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Back to Domains</span>
            </Link>
          }
        />
      </section>
    );
  }

  if (domainQuery.isError) {
    return (
      <section className="flex flex-col gap-4">
        <Link
          to="/domains"
          className="inline-flex min-h-[44px] w-fit items-center gap-1.5 rounded-[6px] text-[13px] leading-[18px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] md:min-h-[32px]"
        >
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>Domains</span>
        </Link>
        <WidgetError
          message={domainQuery.error.message || 'Unable to load domain'}
          onRetry={() => {
            void domainQuery.refetch();
          }}
        />
      </section>
    );
  }

  if (domain === undefined) {
    return (
      <section className="flex flex-col gap-4">
        <Link
          to="/domains"
          className="inline-flex min-h-[44px] w-fit items-center gap-1.5 rounded-[6px] text-[13px] leading-[18px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] md:min-h-[32px]"
        >
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>Domains</span>
        </Link>
        <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-[13px] text-[var(--text-muted)]">
          Loading domain…
        </div>
      </section>
    );
  }

  const isArchived = domain.archived_at !== null;
  const pill = !isArchived && health !== undefined ? getStatusStyles(health.status) : null;
  const pillText =
    !isArchived && health !== undefined
      ? formatStatusPill(health.status, health.days_inactive)
      : null;

  const tabs: readonly { readonly id: DomainTab; readonly label: string }[] = [
    { id: 'tasks', label: 'Tasks' },
    { id: 'trackers', label: 'Trackers' },
    { id: 'horizons', label: 'Horizons' },
    { id: 'syllabus', label: 'Syllabus' },
    ...(showPipelineTab ? [{ id: 'pipeline' as const, label: 'Pipeline' }] : []),
  ];

  const handleArchive = (): void => {
    mutations.archiveDomain.mutate(domain, {
      onSuccess: () => {
        void navigate('/domains');
      },
    });
  };

  return (
    <section className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <Link
          to="/domains"
          className="inline-flex min-h-[44px] w-fit items-center gap-1.5 rounded-[6px] text-[13px] leading-[18px] font-medium text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:text-[var(--text-primary)] md:min-h-[32px]"
        >
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>Domains</span>
        </Link>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="h-[6px] w-[6px] shrink-0 rounded-full"
              style={{ backgroundColor: domain.color_token }}
            />
            {/* Single visible h1 per breakpoint: MobileHeader owns h1 on <768px */}
            <h1 className="hidden truncate text-[20px] leading-[28px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] md:block">
              {domain.name}
            </h1>
            <h2 className="truncate text-[17px] leading-[24px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] md:hidden">
              {domain.name}
            </h2>

            {isArchived ? (
              <span
                className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] leading-[16px] font-medium"
                style={{
                  backgroundColor: 'var(--status-steady-soft)',
                  color: 'var(--status-steady-text)',
                }}
              >
                Archived
              </span>
            ) : pill !== null && pillText !== null ? (
              <span
                className="tnum shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] leading-[16px] font-medium"
                style={{
                  backgroundColor: pill.softVar,
                  color: pill.colorVar,
                }}
              >
                {pillText}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditOpen(true);
              }}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] md:min-h-[36px]"
            >
              <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Edit</span>
            </button>

            {isArchived ? (
              <button
                type="button"
                disabled={mutations.restoreDomain.isPending}
                onClick={() => {
                  mutations.restoreDomain.mutate(domain.id);
                }}
                className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--accent-soft)] px-3 text-[13px] leading-[18px] font-medium text-[var(--accent-text)] disabled:opacity-50 md:min-h-[36px]"
              >
                <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Restore</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={mutations.archiveDomain.isPending}
                onClick={handleArchive}
                className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 text-[13px] leading-[18px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] disabled:opacity-50 md:min-h-[36px]"
                style={{ color: 'var(--status-ignored-text)' }}
              >
                <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Archive</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Sub-tabs */}
      <div className="sticky top-[calc(60px+env(safe-area-inset-top,0px))] z-10 -mx-4 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 md:top-[56px] md:mx-0 md:px-0">
        <div
          role="tablist"
          aria-label="Domain sections"
          className="no-scrollbar flex items-center gap-0 overflow-x-auto md:gap-1"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                }}
                className={[
                  'relative inline-flex min-h-[44px] shrink-0 cursor-pointer items-center whitespace-nowrap px-2 text-[13px] leading-[18px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:px-3',
                  active
                    ? 'text-[var(--accent-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                ].join(' ')}
              >
                <span>{tab.label}</span>
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute right-2 bottom-0 left-2 h-[2px] rounded-full bg-[var(--accent)]"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active tab panel */}
      <div role="tabpanel" className="pt-2">
        {activeTab === 'tasks' ? (
          <DomainTasksTab
            domain={domain}
            domains={allDomains}
            goals={goals}
            todayStr={todayStr}
          />
        ) : activeTab === 'trackers' ? (
          <DomainTrackersTab
            domain={domain}
            todayStr={todayStr}
            timeZone={timeZone}
          />
        ) : activeTab === 'horizons' ? (
          <DomainHorizonsTab
            domain={domain}
            goals={goals}
            isLoading={goalsQuery.isLoading}
            isError={goalsQuery.isError}
            errorMessage={goalsQuery.error?.message}
            onRetry={() => {
              void goalsQuery.refetch();
            }}
            todayStr={todayStr}
          />
        ) : activeTab === 'syllabus' ? (
          <DomainSyllabusTab domain={domain} todayStr={todayStr} />
        ) : (
          <DomainPipelineTab
            domain={domain}
            items={pipelineQuery.data ?? []}
            isLoading={pipelineQuery.isLoading}
            isError={pipelineQuery.isError}
            errorMessage={pipelineQuery.error?.message}
            onRetry={() => {
              void pipelineQuery.refetch();
            }}
            onEnablePipeline={() => {
              mutations.updateDomain.mutate({
                domainId: domain.id,
                input: { has_pipeline: true },
              });
            }}
            isEnablingPipeline={mutations.updateDomain.isPending}
            todayStr={todayStr}
          />
        )}
      </div>

      {editOpen ? (
        <DomainModal
          domain={domain}
          existingDomains={allDomains}
          isSaving={mutations.updateDomain.isPending}
          onClose={() => {
            setEditOpen(false);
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
