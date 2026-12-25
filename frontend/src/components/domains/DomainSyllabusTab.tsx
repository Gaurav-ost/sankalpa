import { ArrowRight, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useDomainTaskMutations, useDomainTasks } from '../../hooks/useDomainData';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { formatPercent, formatShortDate } from '../../lib/format';
import {
  SYLLABUS_STAGES,
  buildSyllabusTaskPayload,
  getSyllabusStage,
  getSyllabusStageStyles,
  isSyllabusTask,
  stripSyllabusTags,
  type SyllabusStage,
} from '../../lib/syllabus';
import type { Domain, Task } from '../../types/api';
import { SyllabusTopicModal } from '../modals/SyllabusTopicModal';
import { WidgetError } from '../pulse/WidgetError';
import { EmptyState } from '../ui/EmptyState';

type StageFilter = 'all' | SyllabusStage;

interface DomainSyllabusTabProps {
  readonly domain: Domain;
  readonly todayStr: string;
}

export function DomainSyllabusTab({ domain, todayStr }: DomainSyllabusTabProps) {
  const isDesktop = useIsDesktop();
  const tasksQuery = useDomainTasks(domain.id);
  const mutations = useDomainTaskMutations(domain.id, todayStr);

  const [mobileFilter, setMobileFilter] = useState<StageFilter>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [initialStage, setInitialStage] = useState<SyllabusStage>('not_started');
  const [moveSheetTask, setMoveSheetTask] = useState<Task | null>(null);

  useEffect(() => {
    if (moveSheetTask === null) return;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setMoveSheetTask(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [moveSheetTask]);

  const topics = useMemo(() => {
    const all = tasksQuery.data ?? [];
    return all.filter(isSyllabusTask);
  }, [tasksQuery.data]);

  const grouped = useMemo(() => {
    const map: Record<SyllabusStage, Task[]> = {
      not_started: [],
      studying: [],
      revised: [],
      exam_ready: [],
    };
    for (const topic of topics) {
      map[getSyllabusStage(topic)].push(topic);
    }
    return map;
  }, [topics]);

  const doneCount = grouped.revised.length + grouped.exam_ready.length;
  const pct = topics.length > 0 ? Math.round((doneCount / topics.length) * 100) : 0;

  const handleMoveStage = (task: Task, nextStage: SyllabusStage): void => {
    if (getSyllabusStage(task) === nextStage) return;
    const mapped = buildSyllabusTaskPayload(task.title, nextStage, task.notes ?? '');
    mutations.editTask.mutate({
      taskId: task.id,
      input: {
        status: mapped.status,
        notes: mapped.notes,
      },
    });
  };

  const openAddTopic = (stage: SyllabusStage): void => {
    setEditingTask(null);
    setInitialStage(stage);
    setModalOpen(true);
  };

  const openEditTopic = (task: Task): void => {
    setEditingTask(task);
    setInitialStage(getSyllabusStage(task));
    setModalOpen(true);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Progress Header */}
      <div className="flex flex-col gap-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-4 md:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h3 className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
              Syllabus progress
            </h3>
            <p className="tnum mt-0.5 text-[12px] leading-[16px] text-[var(--text-secondary)]">
              {String(doneCount)} of {String(topics.length)}{' '}
              {topics.length === 1 ? 'topic' : 'topics'} · {formatPercent(pct)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              openAddTopic('not_started');
            }}
            className="inline-flex h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] sm:w-auto md:h-9"
          >
            <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Add topic</span>
          </button>
        </div>

        <div
          className="h-[6px] w-full overflow-hidden rounded-full bg-[var(--bg-recessed)]"
          role="progressbar"
          aria-label="Syllabus completion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div
            className="h-full rounded-full transition-[width] duration-[150ms] ease-[var(--ease-crisp)]"
            style={{
              width: `${String(pct)}%`,
              backgroundColor: domain.color_token,
            }}
          />
        </div>
      </div>

      {tasksQuery.isError ? (
        <WidgetError
          message={tasksQuery.error.message || 'Unable to load syllabus topics'}
          onRetry={() => {
            void tasksQuery.refetch();
          }}
        />
      ) : tasksQuery.isLoading && topics.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-[13px] text-[var(--text-muted)]">
          Loading syllabus…
        </div>
      ) : topics.length === 0 ? (
        <EmptyState
          message="No syllabus topics yet"
          action={
            <button
              type="button"
              onClick={() => {
                openAddTopic('not_started');
              }}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
            >
              <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Add topic</span>
            </button>
          }
        />
      ) : isDesktop ? (
        /* Desktop (>= 768px): 2-col at 768–1279px (never cramped at 1024px!), 4-col at >=1280px */
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {SYLLABUS_STAGES.map((stage) => {
            const stageItems = grouped[stage.id];
            const st = getSyllabusStageStyles(stage.id);

            return (
              <div key={stage.id} className="flex min-w-0 flex-col gap-2">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="truncate rounded-full px-2 py-0.5 text-[11px] leading-[14px] font-medium"
                      style={{ backgroundColor: st.bg, color: st.color }}
                    >
                      {stage.label}
                    </span>
                    <span className="tnum text-[12px] text-[var(--text-muted)]">
                      {String(stageItems.length)}
                    </span>
                  </div>

                  <button
                    type="button"
                    aria-label={`Add topic to ${stage.label}`}
                    onClick={() => {
                      openAddTopic(stage.id);
                    }}
                    className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)]"
                  >
                    <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>

                {stageItems.length === 0 ? (
                  <p className="py-3 text-[12px] text-[var(--text-muted)]">No topics</p>
                ) : (
                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    {stageItems.map((task) => {
                      const cleanNote = stripSyllabusTags(task.notes);
                      return (
                        <li
                          key={task.id}
                          className="flex flex-col gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3"
                        >
                          <p className="text-[13px] leading-[18px] font-medium text-[var(--text-primary)]">
                            {task.title}
                          </p>

                          {cleanNote.length > 0 ? (
                            <p className="line-clamp-2 text-[12px] leading-[16px] text-[var(--text-secondary)]">
                              {cleanNote}
                            </p>
                          ) : null}

                          {task.due_date !== null ? (
                            <span className="tnum text-[11px] leading-[14px] text-[var(--text-muted)]">
                              {formatShortDate(task.due_date)}
                            </span>
                          ) : null}

                          <div className="flex flex-col gap-1.5 border-t border-[var(--border-hairline)] pt-2">
                            <label htmlFor={`syllabus-move-${task.id}`} className="sr-only">
                              Stage for {task.title}
                            </label>
                            <select
                              id={`syllabus-move-${task.id}`}
                              name={`syllabus_stage_${task.id}`}
                              value={stage.id}
                              onChange={(e) => {
                                handleMoveStage(task, e.target.value as SyllabusStage);
                              }}
                              className="h-8 w-full cursor-pointer rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-2 text-[12px] leading-[16px] font-medium text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none"
                            >
                              {SYLLABUS_STAGES.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>

                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  openEditTopic(task);
                                }}
                                aria-label={`Edit "${task.title}"`}
                                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)]"
                              >
                                <Pencil size={13} strokeWidth={1.75} aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  mutations.archiveTask.mutate(task);
                                }}
                                aria-label={`Archive "${task.title}"`}
                                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--status-ignored-text)]"
                              >
                                <Trash2 size={13} strokeWidth={1.75} aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Mobile (< 768px): ZERO <table> — stage filter chips + stacked sections with Move -> bottom sheet */
        <div className="flex flex-col gap-4">
          <div
            className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
            role="group"
            aria-label="Filter syllabus by stage"
          >
            <button
              type="button"
              aria-pressed={mobileFilter === 'all'}
              onClick={() => {
                setMobileFilter('all');
              }}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12px] leading-[16px] font-medium"
              style={{
                borderColor: mobileFilter === 'all' ? 'var(--accent)' : 'var(--border-hairline)',
                backgroundColor: mobileFilter === 'all' ? 'var(--accent-soft)' : 'var(--bg-panel)',
                color: mobileFilter === 'all' ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              <span>All</span>
              <span className="tnum text-[11px] opacity-80">{String(topics.length)}</span>
            </button>

            {SYLLABUS_STAGES.map((stage) => {
              const active = mobileFilter === stage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setMobileFilter(stage.id);
                  }}
                  className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12px] leading-[16px] font-medium"
                  style={{
                    borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-panel)',
                    color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  <span>{stage.label}</span>
                  <span className="tnum text-[11px] opacity-80">
                    {String(grouped[stage.id].length)}
                  </span>
                </button>
              );
            })}
          </div>

          {SYLLABUS_STAGES.filter((s) => mobileFilter === 'all' || mobileFilter === s.id).map(
            (stage) => {
              const stageItems = grouped[stage.id];
              if (mobileFilter === 'all' && stageItems.length === 0) return null;
              const st = getSyllabusStageStyles(stage.id);

              return (
                <section
                  key={stage.id}
                  className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)]"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[12px] leading-[16px] font-medium"
                      style={{ backgroundColor: st.bg, color: st.color }}
                    >
                      {stage.label}
                    </span>
                    <span className="tnum text-[12px] text-[var(--text-muted)]">
                      {String(stageItems.length)}
                    </span>
                  </div>

                  {stageItems.length === 0 ? (
                    <p className="px-4 py-4 text-[13px] text-[var(--text-muted)]">
                      No topics in {stage.label}
                    </p>
                  ) : (
                    <ul className="m-0 list-none divide-y divide-[var(--border-hairline)] p-0">
                      {stageItems.map((task) => {
                        const cleanNote = stripSyllabusTags(task.notes);
                        return (
                          <li key={task.id} className="flex flex-col gap-2 px-4 py-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <p className="text-[14px] leading-[20px] font-medium text-[var(--text-primary)]">
                                  {task.title}
                                </p>
                                {cleanNote.length > 0 ? (
                                  <p className="mt-0.5 text-[12px] leading-[16px] text-[var(--text-secondary)]">
                                    {cleanNote}
                                  </p>
                                ) : null}
                                {task.due_date !== null ? (
                                  <span className="tnum mt-1 inline-block text-[11px] text-[var(--text-muted)]">
                                    {formatShortDate(task.due_date)}
                                  </span>
                                ) : null}
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setMoveSheetTask(task);
                                }}
                                className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-primary)]"
                              >
                                <span>Move</span>
                                <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
                              </button>

                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    openEditTopic(task);
                                  }}
                                  aria-label={`Edit "${task.title}"`}
                                  className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)]"
                                >
                                  <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    mutations.archiveTask.mutate(task);
                                  }}
                                  aria-label={`Archive "${task.title}"`}
                                  className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] hover:bg-[var(--bg-recessed)]"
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
                </section>
              );
            },
          )}
        </div>
      )}

      {/* Mobile Move Stage Bottom-Sheet Picker */}
      {moveSheetTask !== null ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Move syllabus topic"
          onClick={() => {
            setMoveSheetTask(null);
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
                {moveSheetTask.title}
              </p>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setMoveSheetTask(null);
                }}
                className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)]"
              >
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col divide-y divide-[var(--border-hairline)]">
              {SYLLABUS_STAGES.map((stage) => {
                const current = getSyllabusStage(moveSheetTask) === stage.id;
                const st = getSyllabusStageStyles(stage.id);
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => {
                      const target = moveSheetTask;
                      setMoveSheetTask(null);
                      handleMoveStage(target, stage.id);
                    }}
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-between px-2 text-left text-[14px] text-[var(--text-primary)]"
                  >
                    <span className={current ? 'font-semibold' : 'font-normal'}>{stage.label}</span>
                    {current ? (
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
        <SyllabusTopicModal
          domainId={domain.id}
          task={editingTask}
          initialStage={initialStage}
          isSaving={mutations.createTask.isPending || mutations.editTask.isPending}
          onClose={() => {
            setModalOpen(false);
            setEditingTask(null);
          }}
          onCreate={async (input) => {
            await mutations.createTask.mutateAsync(input);
          }}
          onUpdate={async (taskId, input) => {
            await mutations.editTask.mutateAsync({ taskId, input });
          }}
        />
      ) : null}
    </div>
  );
}
