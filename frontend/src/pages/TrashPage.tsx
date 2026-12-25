import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, RotateCcw, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { queryKeys } from '../api/queryKeys';
import {
  deleteTrashItem,
  fetchTrash,
  purgeExpiredTrash,
  restoreTrashItem,
  type TrashTableName,
} from '../api/trash';
import { WidgetError } from '../components/pulse/WidgetError';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../hooks/toastContext';
import { emitScheduleBlocksChanged } from '../hooks/useNotificationSync';
import { formatShortDate } from '../lib/format';
import { hapticSuccess, hapticWarning } from '../mobile/haptics';
import type { TrashItem } from '../types/api';

const TABLE_ORDER: readonly TrashTableName[] = [
  'tasks',
  'schedule_blocks',
  'goals',
  'trackers',
  'pipeline_items',
  'time_sessions',
  'domains',
];

const TABLE_LABELS: Readonly<Record<TrashTableName, string>> = {
  tasks: 'Tasks',
  schedule_blocks: 'Schedule Blocks',
  goals: 'Goals',
  trackers: 'Trackers',
  pipeline_items: 'Pipeline Items',
  time_sessions: 'Time Sessions',
  domains: 'Domains',
};

type ConfirmDialogState =
  | { readonly kind: 'delete_one'; readonly item: TrashItem }
  | { readonly kind: 'purge_expired' };

export default function TrashPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);

  const trashQuery = useQuery({
    queryKey: queryKeys.trash,
    queryFn: ({ signal }) => fetchTrash(signal),
    staleTime: 15_000,
  });

  useEffect(() => {
    if (confirmState === null) return;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setConfirmState(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [confirmState]);

  const invalidateEntityCache = async (tableName: TrashTableName): Promise<void> => {
    const tasks: Promise<void>[] = [
      queryClient.invalidateQueries({ queryKey: queryKeys.trash }),
      queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all }),
    ];
    switch (tableName) {
      case 'tasks':
        tasks.push(queryClient.invalidateQueries({ queryKey: queryKeys.tasks.all }));
        break;
      case 'schedule_blocks':
        tasks.push(queryClient.invalidateQueries({ queryKey: queryKeys.scheduleBlocks.all }));
        emitScheduleBlocksChanged();
        break;
      case 'goals':
        tasks.push(queryClient.invalidateQueries({ queryKey: queryKeys.goals.all }));
        break;
      case 'trackers':
        tasks.push(queryClient.invalidateQueries({ queryKey: queryKeys.trackers.all }));
        break;
      case 'pipeline_items':
        tasks.push(queryClient.invalidateQueries({ queryKey: queryKeys.pipelineItems.all }));
        break;
      case 'time_sessions':
        tasks.push(queryClient.invalidateQueries({ queryKey: queryKeys.timeSessions.all }));
        break;
      case 'domains':
        tasks.push(queryClient.invalidateQueries({ queryKey: queryKeys.domains.all }));
        break;
    }
    await Promise.all(tasks);
  };

  const restoreMutation = useMutation({
    mutationFn: (item: TrashItem) => restoreTrashItem(item.table_name, item.id),
    onSuccess: async (_res, item) => {
      hapticSuccess();
      await invalidateEntityCache(item.table_name);
      showToast({
        message: `Restored "${item.title}"`,
        tone: 'success',
        durationMs: 2_600,
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to restore item',
        tone: 'error',
      });
    },
  });

  const deleteForeverMutation = useMutation({
    mutationFn: (item: TrashItem) => deleteTrashItem(item.table_name, item.id),
    onSuccess: async (_res, item) => {
      hapticWarning();
      setConfirmState(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.trash });
      await queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({
        message: `Permanently deleted "${item.title}"`,
        tone: 'warning',
        durationMs: 2_800,
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to delete item',
        tone: 'error',
      });
    },
  });

  const purgeMutation = useMutation({
    mutationFn: () => purgeExpiredTrash(),
    onSuccess: async (res) => {
      hapticWarning();
      setConfirmState(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.trash });
      await queryClient.invalidateQueries({ queryKey: queryKeys.pulse.all });
      showToast({
        message:
          res.total_deleted === 0
            ? 'No expired items to remove'
            : `Permanently removed ${String(res.total_deleted)} expired ${res.total_deleted === 1 ? 'item' : 'items'}`,
        tone: res.total_deleted > 0 ? 'warning' : 'default',
        durationMs: 3_000,
      });
    },
    onError: (err) => {
      showToast({
        message: err instanceof Error ? err.message : 'Unable to purge expired trash',
        tone: 'error',
      });
    },
  });

  const items = useMemo(() => trashQuery.data ?? [], [trashQuery.data]);
  const expiredCount = useMemo(
    () => items.filter((item) => item.days_left <= 0).length,
    [items],
  );

  const grouped = useMemo(() => {
    const map = new Map<TrashTableName, TrashItem[]>();
    for (const item of items) {
      const existing = map.get(item.table_name);
      if (existing !== undefined) {
        existing.push(item);
      } else {
        map.set(item.table_name, [item]);
      }
    }
    return TABLE_ORDER.filter((tableName) => (map.get(tableName)?.length ?? 0) > 0).map(
      (tableName) => ({
        tableName,
        label: TABLE_LABELS[tableName],
        rows: map.get(tableName) ?? [],
      }),
    );
  }, [items]);

  const isBusy = deleteForeverMutation.isPending || purgeMutation.isPending;

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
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
          <p className="text-[13px] leading-[18px] text-[var(--text-secondary)]">
            Archived items remain recoverable for 7 days before automatic permanent removal.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setConfirmState({ kind: 'purge_expired' });
          }}
          className="tactile-press hover-surface-border-focus inline-flex min-h-[44px] w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] sm:w-auto md:min-h-[36px]"
        >
          <Trash2 size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>
            Empty expired trash
            {expiredCount > 0 ? ` (${String(expiredCount)})` : ''}
          </span>
        </button>
      </div>

      {trashQuery.isError ? (
        <WidgetError
          message={trashQuery.error.message || 'Unable to load Trash'}
          onRetry={() => {
            void trashQuery.refetch();
          }}
        />
      ) : trashQuery.isLoading && items.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-[13px] text-[var(--text-muted)]">
          Loading Trash…
        </div>
      ) : grouped.length === 0 ? (
        <EmptyState message="Trash is empty" />
      ) : (
        <div className="flex flex-col gap-6">
          {grouped.map((group) => (
            <section key={group.tableName} className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[13px] leading-[18px] font-semibold tracking-[-0.01em] text-[var(--text-secondary)]">
                  {group.label}
                </h2>
                <span className="tnum text-[12px] leading-[16px] text-[var(--text-muted)]">
                  {String(group.rows.length)}
                </span>
              </div>

              <ul className="editorial-card m-0 list-none divide-y divide-[var(--border-hairline)] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-0">
                {group.rows.map((item) => {
                  const urgent = item.days_left <= 1;
                  const archivedDate = item.archived_at.slice(0, 10);
                  const isRestoringThis =
                    restoreMutation.isPending && restoreMutation.variables.id === item.id;

                  return (
                    <li
                      key={`${item.table_name}-${item.id}`}
                      className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between md:px-6"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] leading-[20px] font-medium text-[var(--text-primary)]">
                          {item.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <span
                            className="tnum inline-flex items-center rounded-full px-2 py-0.5 text-[11px] leading-[16px] font-medium"
                            style={{
                              backgroundColor: urgent
                                ? 'var(--status-ignored-soft)'
                                : 'var(--bg-recessed)',
                              color: urgent
                                ? 'var(--status-ignored-text)'
                                : 'var(--text-secondary)',
                            }}
                          >
                            {item.days_left <= 0
                              ? '0d left'
                              : `${String(item.days_left)}d left`}
                          </span>
                          <span className="tnum text-[12px] leading-[16px] text-[var(--text-muted)]">
                            Archived {formatShortDate(archivedDate)}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={isRestoringThis}
                          onClick={() => {
                            restoreMutation.mutate(item);
                          }}
                          className="tactile-press hover-surface-border-focus inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] disabled:opacity-60 sm:flex-none md:min-h-[34px]"
                        >
                          <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
                          <span>{isRestoringThis ? 'Restoring…' : 'Restore'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setConfirmState({ kind: 'delete_one', item });
                          }}
                          className="tactile-press inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[6px] px-3 text-[13px] leading-[18px] font-medium hover:bg-[var(--status-ignored-soft)] sm:flex-none md:min-h-[34px]"
                          style={{ color: 'var(--status-ignored-text)' }}
                        >
                          <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                          <span>Delete forever</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmState !== null ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 md:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="trash-confirm-heading"
          onClick={() => {
            if (!isBusy) setConfirmState(null);
          }}
        >
          <div
            className="w-full max-w-[440px] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6"
            style={{ boxShadow: 'var(--shadow-modal)' }}
            onClick={(event) => {
              event.stopPropagation();
            }}
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                id="trash-confirm-heading"
                className="text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
              >
                {confirmState.kind === 'delete_one'
                  ? 'Delete permanently?'
                  : 'Empty expired trash?'}
              </h2>
              <button
                type="button"
                disabled={isBusy}
                aria-label="Close"
                onClick={() => {
                  setConfirmState(null);
                }}
                className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:h-9 md:w-9"
              >
                <X size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-[13px] leading-[20px] text-[var(--text-secondary)]">
              {confirmState.kind === 'delete_one'
                ? `"${confirmState.item.title}" will be permanently removed from the database. This action cannot be undone.`
                : 'All items archived more than 7 days ago will be permanently removed. Items with days remaining will stay safe in Trash.'}
            </p>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setConfirmState(null);
                }}
                className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  if (confirmState.kind === 'delete_one') {
                    deleteForeverMutation.mutate(confirmState.item);
                  } else {
                    purgeMutation.mutate();
                  }
                }}
                className="tactile-press inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] px-4 text-[13px] leading-[18px] font-medium disabled:opacity-60 md:min-h-[36px]"
                style={{
                  backgroundColor: 'var(--status-ignored-soft)',
                  color: 'var(--status-ignored-text)',
                }}
              >
                {isBusy
                  ? 'Deleting…'
                  : confirmState.kind === 'delete_one'
                    ? 'Delete forever'
                    : 'Empty expired'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
