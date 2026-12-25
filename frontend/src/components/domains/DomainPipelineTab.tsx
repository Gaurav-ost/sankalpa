import { ArrowRight, ExternalLink, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { usePipelineMutations } from '../../hooks/usePhase4BData';
import { getDaysLeftFromDate } from '../../lib/date';
import { formatDaysLeft, formatShortDate } from '../../lib/format';
import type { Domain, PipelineItem, PipelineItemType, PipelineStage } from '../../types/api';
import { PipelineItemModal } from '../modals/PipelineItemModal';
import { WidgetError } from '../pulse/WidgetError';
import { EmptyState } from '../ui/EmptyState';

type TypeFilter = 'all' | PipelineItemType;
type StageFilter = 'all' | PipelineStage;

const TYPE_LABEL: Readonly<Record<PipelineItemType, string>> = {
  job: 'Job',
  internship: 'Internship',
  exam: 'Exam',
  cert: 'Certification',
  hackathon: 'Hackathon',
};

const STAGE_OPTIONS: readonly { readonly value: PipelineStage; readonly label: string }[] = [
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value: 'test', label: 'Test' },
  { value: 'interview', label: 'Interview' },
  { value: 'offer', label: 'Offer' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'completed', label: 'Completed' },
];

const STAGE_LABEL: Readonly<Record<PipelineStage, string>> = {
  saved: 'Saved',
  applied: 'Applied',
  test: 'Test',
  interview: 'Interview',
  offer: 'Offer',
  rejected: 'Rejected',
  completed: 'Completed',
};

function getStageStyles(stage: PipelineStage): {
  readonly bg: string;
  readonly color: string;
} {
  switch (stage) {
    case 'offer':
    case 'completed':
      return { bg: 'var(--status-growing-soft)', color: 'var(--status-growing-text)' };
    case 'test':
    case 'interview':
      return { bg: 'var(--status-slipping-soft)', color: 'var(--status-slipping-text)' };
    case 'rejected':
      return { bg: 'var(--status-ignored-soft)', color: 'var(--status-ignored-text)' };
    case 'applied':
      return { bg: 'var(--accent-soft)', color: 'var(--accent-text)' };
    case 'saved':
      return { bg: 'var(--status-steady-soft)', color: 'var(--status-steady-text)' };
  }
}

interface DomainPipelineTabProps {
  readonly domain: Domain;
  readonly items: readonly PipelineItem[];
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly errorMessage?: string | undefined;
  readonly onRetry: () => void;
  readonly onEnablePipeline: () => void;
  readonly isEnablingPipeline: boolean;
  readonly todayStr: string;
}

export function DomainPipelineTab({
  domain,
  items,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  onEnablePipeline,
  isEnablingPipeline,
  todayStr,
}: DomainPipelineTabProps) {
  const isDesktop = useIsDesktop();
  const mutations = usePipelineMutations(domain.id);

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PipelineItem | null>(null);
  const [stageSheetItem, setStageSheetItem] = useState<PipelineItem | null>(null);

  useEffect(() => {
    if (stageSheetItem === null) return;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setStageSheetItem(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [stageSheetItem]);

  const stageCounts = useMemo(() => {
    const map = new Map<PipelineStage, number>();
    for (const item of items) {
      if (typeFilter !== 'all' && item.item_type !== typeFilter) continue;
      map.set(item.stage, (map.get(item.stage) ?? 0) + 1);
    }
    return map;
  }, [items, typeFilter]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (typeFilter !== 'all' && item.item_type !== typeFilter) return false;
      if (stageFilter !== 'all' && item.stage !== stageFilter) return false;
      return true;
    });
  }, [items, typeFilter, stageFilter]);

  const totalMatchingType = useMemo(
    () => items.filter((item) => typeFilter === 'all' || item.item_type === typeFilter).length,
    [items, typeFilter],
  );

  // Gracefully allow enabling Pipeline if toggled off for this domain and empty
  if (!domain.has_pipeline && items.length === 0) {
    return (
      <EmptyState
        message="Pipeline is disabled for this domain."
        action={
          <button
            type="button"
            disabled={isEnablingPipeline}
            onClick={onEnablePipeline}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] disabled:opacity-60 md:min-h-[36px]"
          >
            <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>{isEnablingPipeline ? 'Enabling…' : 'Enable Pipeline'}</span>
          </button>
        }
      />
    );
  }

  const handleStageChange = (item: PipelineItem, nextStage: PipelineStage): void => {
    if (item.stage === nextStage) return;
    mutations.updateItem.mutate({ itemId: item.id, input: { stage: nextStage } });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Controls bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <label htmlFor="pipeline-type-filter" className="sr-only">
            Filter by type
          </label>
          <select
            id="pipeline-type-filter"
            name="pipeline_type_filter"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as TypeFilter);
            }}
            className="h-[44px] rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none md:h-9"
          >
            <option value="all">All types</option>
            <option value="job">Jobs</option>
            <option value="internship">Internships</option>
            <option value="exam">Exams</option>
            <option value="cert">Certifications</option>
            <option value="hackathon">Hackathons</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingItem(null);
            setModalOpen(true);
          }}
          className="inline-flex h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] sm:w-auto md:h-9"
        >
          <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>Add item</span>
        </button>
      </div>

      {/* Stage filter chips */}
      {items.length > 0 ? (
        <div
          className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
          role="group"
          aria-label="Filter pipeline by stage"
        >
          <button
            type="button"
            aria-pressed={stageFilter === 'all'}
            onClick={() => {
              setStageFilter('all');
            }}
            className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12px] leading-[16px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[32px]"
            style={{
              borderColor: stageFilter === 'all' ? 'var(--accent)' : 'var(--border-hairline)',
              backgroundColor: stageFilter === 'all' ? 'var(--accent-soft)' : 'var(--bg-panel)',
              color: stageFilter === 'all' ? 'var(--accent-text)' : 'var(--text-secondary)',
            }}
          >
            <span>All</span>
            <span className="tnum text-[11px] opacity-80">{String(totalMatchingType)}</span>
          </button>

          {STAGE_OPTIONS.map((opt) => {
            const count = stageCounts.get(opt.value) ?? 0;
            const active = stageFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setStageFilter(opt.value);
                }}
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12px] leading-[16px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[32px]"
                style={{
                  borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-panel)',
                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                <span>{opt.label}</span>
                {count > 0 ? (
                  <span className="tnum text-[11px] opacity-80">{String(count)}</span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Content */}
      {isError ? (
        <WidgetError message={errorMessage ?? 'Unable to load pipeline items'} onRetry={onRetry} />
      ) : isLoading && items.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-[13px] text-[var(--text-muted)]">
          Loading pipeline…
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          message="Nothing in the pipeline"
          action={
            <button
              type="button"
              onClick={() => {
                setEditingItem(null);
                setModalOpen(true);
              }}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
            >
              <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Add item</span>
            </button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          message="No matches"
          action={
            <button
              type="button"
              onClick={() => {
                setTypeFilter('all');
                setStageFilter('all');
              }}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
            >
              Clear filters
            </button>
          }
        />
      ) : isDesktop ? (
        /* Desktop (>= 768px): clean hairline table fitted cleanly at 768px, 1024px & 1440px */
        <div className="overflow-hidden rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)]">
          <table className="w-full table-fixed border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-recessed)] text-[11px] leading-[16px] font-medium tracking-[0.04em] text-[var(--text-secondary)] uppercase">
                <th scope="col" className="w-[18%] px-2.5 py-3 xl:px-4">
                  Org
                </th>
                <th scope="col" className="w-[24%] px-2.5 py-3 xl:px-4">
                  Role / Title
                </th>
                <th scope="col" className="w-[14%] px-2 py-3 xl:px-3">
                  Type
                </th>
                <th scope="col" className="w-[17%] px-2 py-3 xl:px-3">
                  Stage
                </th>
                <th scope="col" className="w-[12%] px-2 py-3 xl:px-3">
                  Due
                </th>
                <th scope="col" className="w-[15%] px-2 py-3 text-right xl:px-3">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {filtered.map((item) => {
                const badge = getStageStyles(item.stage);
                const daysLeft = getDaysLeftFromDate(item.deadline, todayStr);
                const isClosed = item.stage === 'rejected' || item.stage === 'completed';
                const isOverdue = !isClosed && daysLeft !== null && daysLeft < 0;
                const daysText = !isClosed ? formatDaysLeft(daysLeft) : null;

                return (
                  <tr
                    key={item.id}
                    className="transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)]"
                  >
                    <td
                      title={item.organization}
                      className="truncate px-2.5 py-3 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] xl:px-4 xl:text-[14px] xl:leading-[20px]"
                    >
                      {item.organization}
                    </td>

                    <td className="px-2.5 py-3 xl:px-4">
                      <div className="flex min-w-0 flex-col">
                        <span
                          title={item.title}
                          className="truncate text-[13px] leading-[18px] text-[var(--text-primary)] xl:text-[14px] xl:leading-[20px]"
                        >
                          {item.title}
                        </span>
                        {item.score_or_notes !== null && item.score_or_notes.length > 0 ? (
                          <span
                            title={item.score_or_notes}
                            className="truncate text-[11px] leading-[15px] text-[var(--text-muted)] xl:text-[12px] xl:leading-[16px]"
                          >
                            {item.score_or_notes}
                          </span>
                        ) : null}
                      </div>
                    </td>

                    <td className="px-2 py-3 xl:px-3">
                      <span className="inline-block max-w-full truncate rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] leading-[14px] font-medium text-[var(--text-secondary)]">
                        {TYPE_LABEL[item.item_type]}
                      </span>
                    </td>

                    <td className="px-2 py-3 xl:px-3">
                      <label htmlFor={`pipeline-stage-${item.id}`} className="sr-only">
                        Stage for {item.organization} {item.title}
                      </label>
                      <select
                        id={`pipeline-stage-${item.id}`}
                        name={`pipeline_stage_${item.id}`}
                        value={item.stage}
                        onChange={(e) => {
                          handleStageChange(item, e.target.value as PipelineStage);
                        }}
                        className="h-8 w-full min-w-0 cursor-pointer rounded-full border border-[var(--border-hairline)] px-2 text-[11px] leading-[14px] font-medium focus:border-[var(--border-focus)] focus:outline-none xl:px-2.5 xl:text-[12px]"
                        style={{
                          backgroundColor: badge.bg,
                          color: badge.color,
                        }}
                      >
                        {STAGE_OPTIONS.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            className="bg-[var(--bg-panel)] text-[var(--text-primary)]"
                          >
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-2 py-3 xl:px-3">
                      {item.deadline !== null ? (
                        <div className="flex min-w-0 flex-col">
                          <span
                            className="tnum truncate text-[12px] leading-[16px]"
                            style={{
                              color: isOverdue
                                ? 'var(--status-ignored-text)'
                                : 'var(--text-primary)',
                            }}
                          >
                            {formatShortDate(item.deadline)}
                          </span>
                          {daysText !== null ? (
                            <span
                              className="tnum truncate text-[11px] leading-[14px]"
                              style={{
                                color: isOverdue
                                  ? 'var(--status-ignored-text)'
                                  : 'var(--text-muted)',
                              }}
                            >
                              {daysText}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-[12px] text-[var(--text-muted)]">—</span>
                      )}
                    </td>

                    <td className="px-2 py-3 text-right xl:px-3">
                      <div className="inline-flex items-center justify-end gap-0.5 xl:gap-1">
                        {item.url !== null && item.url.length > 0 ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open link for ${item.organization}`}
                            title="Open link"
                            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)] xl:h-8 xl:w-8"
                          >
                            <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
                          </a>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItem(item);
                            setModalOpen(true);
                          }}
                          aria-label={`Edit "${item.organization} ${item.title}"`}
                          title="Edit"
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] xl:h-8 xl:w-8"
                        >
                          <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            mutations.archiveItem.mutate(item);
                          }}
                          aria-label={`Archive "${item.organization} ${item.title}"`}
                          title="Archive"
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-panel)] hover:text-[var(--status-ignored-text)] xl:h-8 xl:w-8"
                        >
                          <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* Mobile (< 768px): stacked cards — ZERO <table> in DOM (M5) */
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {filtered.map((item) => {
            const badge = getStageStyles(item.stage);
            const daysLeft = getDaysLeftFromDate(item.deadline, todayStr);
            const isClosed = item.stage === 'rejected' || item.stage === 'completed';
            const isOverdue = !isClosed && daysLeft !== null && daysLeft < 0;
            const daysText = !isClosed ? formatDaysLeft(daysLeft) : null;

            return (
              <li
                key={item.id}
                className="flex flex-col gap-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] leading-[20px] font-semibold text-[var(--text-primary)]">
                      {item.organization}
                    </p>
                    <p className="mt-0.5 text-[13px] leading-[18px] text-[var(--text-secondary)]">
                      {item.title}
                    </p>
                  </div>

                  <span
                    className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] leading-[16px] font-medium"
                    style={{ backgroundColor: badge.bg, color: badge.color }}
                  >
                    {STAGE_LABEL[item.stage]}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[12px] leading-[16px]">
                  <span className="rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] leading-[14px] font-medium text-[var(--text-secondary)]">
                    {TYPE_LABEL[item.item_type]}
                  </span>
                  {item.deadline !== null ? (
                    <span
                      className="tnum"
                      style={{
                        color: isOverdue
                          ? 'var(--status-ignored-text)'
                          : 'var(--text-secondary)',
                      }}
                    >
                      {formatShortDate(item.deadline)}
                      {daysText !== null ? ` · ${daysText}` : ''}
                    </span>
                  ) : null}
                </div>

                {item.score_or_notes !== null && item.score_or_notes.length > 0 ? (
                  <p className="text-[12px] leading-[16px] text-[var(--text-muted)]">
                    {item.score_or_notes}
                  </p>
                ) : null}

                <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStageSheetItem(item);
                    }}
                    className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-primary)]"
                  >
                    <span>Stage</span>
                    <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
                  </button>

                  <div className="flex items-center gap-1">
                    {item.url !== null && item.url.length > 0 ? (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open link for ${item.organization}`}
                        className="flex h-[44px] w-[44px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--accent-text)]"
                      >
                        <ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" />
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(item);
                        setModalOpen(true);
                      }}
                      aria-label={`Edit "${item.organization} ${item.title}"`}
                      className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)]"
                    >
                      <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        mutations.archiveItem.mutate(item);
                      }}
                      aria-label={`Archive "${item.organization} ${item.title}"`}
                      className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)]"
                      style={{ color: 'var(--status-ignored-text)' }}
                    >
                      <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Mobile Stage Bottom-Sheet Picker */}
      {stageSheetItem !== null ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Update pipeline stage"
          onClick={() => {
            setStageSheetItem(null);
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
              <p className="min-w-0 flex-1 truncate text-[14px] leading-[20px] font-semibold text-[var(--text-primary)]">
                {stageSheetItem.organization} · {stageSheetItem.title}
              </p>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setStageSheetItem(null);
                }}
                className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)]"
              >
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col divide-y divide-[var(--border-hairline)]">
              {STAGE_OPTIONS.map((opt) => {
                const selected = stageSheetItem.stage === opt.value;
                const st = getStageStyles(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      const target = stageSheetItem;
                      setStageSheetItem(null);
                      handleStageChange(target, opt.value);
                    }}
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-between px-2 text-left text-[14px] text-[var(--text-primary)]"
                  >
                    <span className={selected ? 'font-semibold' : 'font-normal'}>{opt.label}</span>
                    {selected ? (
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                        style={{ backgroundColor: st.bg, color: st.color }}
                      >
                        Current
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {modalOpen ? (
        <PipelineItemModal
          domainId={domain.id}
          item={editingItem}
          isSaving={mutations.createItem.isPending || mutations.updateItem.isPending}
          onClose={() => {
            setModalOpen(false);
            setEditingItem(null);
          }}
          onCreate={async (input) => {
            await mutations.createItem.mutateAsync(input);
          }}
          onUpdate={async (itemId, input) => {
            await mutations.updateItem.mutateAsync({ itemId, input });
          }}
        />
      ) : null}
    </div>
  );
}
