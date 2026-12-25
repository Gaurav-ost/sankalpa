import {
  ArrowUpDown,
  CalendarArrowUp,
  Check,
  Mic,
  MoreVertical,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type SubmitEvent } from 'react';
import { useAiCommand } from '../../hooks/aiCommandContext';
import { useFocusTimer } from '../../hooks/focusTimerContext';
import { useDomainTaskMutations, useDomainTasks } from '../../hooks/useDomainData';
import { useSwipe } from '../../hooks/useSwipe';
import { formatShortDate } from '../../lib/format';
import type { Domain, Goal, Task, TaskPriority, TaskStatus } from '../../types/api';
import { TaskEditModal } from '../modals/TaskEditModal';
import { WidgetError } from '../pulse/WidgetError';
import { EmptyState } from '../ui/EmptyState';
import { SparkleBurst } from '../ui/SparkleBurst';

type StatusFilter = 'all' | TaskStatus;
type SortMode = 'priority' | 'due_date';

const PRIORITY_RANK: Readonly<Record<TaskPriority, number>> = {
  high: 0,
  medium: 1,
  low: 2,
};

const PRIORITY_LABEL: Readonly<Record<TaskPriority, string>> = {
  high: 'High',
  medium: 'Med',
  low: 'Low',
};

const STATUS_LABEL: Readonly<Record<TaskStatus, string>> = {
  todo: 'To do',
  in_progress: 'In progress',
  done: 'Done',
};

function sortTasks(tasks: readonly Task[], sortMode: SortMode, showAll: boolean): Task[] {
  return [...tasks].sort((a, b) => {
    if (showAll) {
      const doneDiff = (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0);
      if (doneDiff !== 0) return doneDiff;
    }

    if (sortMode === 'due_date') {
      const dueA = a.due_date ?? '9999-12-31';
      const dueB = b.due_date ?? '9999-12-31';
      if (dueA !== dueB) return dueA.localeCompare(dueB);
      const priDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (priDiff !== 0) return priDiff;
    } else {
      const priDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (priDiff !== 0) return priDiff;
      const dueA = a.due_date ?? '9999-12-31';
      const dueB = b.due_date ?? '9999-12-31';
      if (dueA !== dueB) return dueA.localeCompare(dueB);
    }

    return a.created_at.localeCompare(b.created_at);
  });
}

interface DomainTaskRowProps {
  readonly task: Task;
  readonly linkedGoalTitle: string | undefined;
  readonly todayStr: string;
  readonly menuOpen: boolean;
  readonly onToggleMenu: () => void;
  readonly onCloseMenu: () => void;
  readonly onToggleComplete: () => void;
  readonly onCycleStatus: () => void;
  readonly onDefer: () => void;
  readonly onEdit: () => void;
  readonly onArchive: () => void;
  readonly onStartTimer: () => void;
  readonly onOpenSheet: () => void;
}

function DomainTaskRow({
  task,
  linkedGoalTitle,
  todayStr,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onToggleComplete,
  onCycleStatus,
  onDefer,
  onEdit,
  onArchive,
  onStartTimer,
  onOpenSheet,
}: DomainTaskRowProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const isDone = task.status === 'done';
  const isOverdue = !isDone && task.due_date !== null && task.due_date < todayStr;
  const [burstKey, setBurstKey] = useState(0);

  const handleToggleComplete = (): void => {
    if (!isDone) {
      setBurstKey((prev) => prev + 1);
    }
    onToggleComplete();
  };

  const swipe = useSwipe({
    enabled: true,
    onSwipeRight: onToggleComplete,
    onSwipeLeft: () => {
      if (!isDone) onDefer();
    },
    onLongPress: onOpenSheet,
  });

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (event: MouseEvent): void => {
      if (menuRef.current !== null && !menuRef.current.contains(event.target as Node)) {
        onCloseMenu();
      }
    };
    const handleEsc = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onCloseMenu();
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen, onCloseMenu]);

  const revealBg =
    swipe.activeDirection === 'right'
      ? 'var(--status-growing-soft)'
      : swipe.activeDirection === 'left'
        ? 'var(--status-slipping-soft)'
        : 'transparent';

  return (
    <li className="relative border-b border-[var(--border-hairline)] last:border-b-0">
      {swipe.activeDirection !== null ? (
        <div
          aria-hidden="true"
          className={[
            'pointer-events-none absolute inset-0 flex items-center px-4 text-[12px] leading-[16px] font-medium',
            swipe.activeDirection === 'right' ? 'justify-start' : 'justify-end',
          ].join(' ')}
          style={{
            backgroundColor: revealBg,
            color:
              swipe.activeDirection === 'right'
                ? 'var(--status-growing-text)'
                : 'var(--status-slipping-text)',
          }}
        >
          {swipe.activeDirection === 'right' ? (
            <span className="inline-flex items-center gap-1.5">
              <Check size={15} strokeWidth={2} aria-hidden="true" />
              <span>{isDone ? 'Reopen' : 'Complete'}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <span>Defer +1d</span>
              <CalendarArrowUp size={15} strokeWidth={1.75} aria-hidden="true" />
            </span>
          )}
        </div>
      ) : null}

      <div
        className="group relative flex min-h-[60px] touch-pan-y items-center gap-2 bg-[var(--bg-panel)] pr-2 pl-1 transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)]"
        style={{
          transform: swipe.offsetX !== 0 ? `translateX(${String(swipe.offsetX)}px)` : undefined,
          transition: swipe.isDragging
            ? 'none'
            : 'transform 150ms cubic-bezier(0.2, 0, 0, 1), background-color 120ms cubic-bezier(0.2, 0, 0, 1)',
        }}
        {...swipe.handlers}
      >
        <button
          type="button"
          role="checkbox"
          aria-checked={isDone}
          aria-label={isDone ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
          onClick={handleToggleComplete}
          className="tactile-press relative flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full"
        >
          <SparkleBurst burstKey={burstKey} size={44} />
          <span
            className="flex h-[20px] w-[20px] items-center justify-center rounded-full border transition-colors duration-[120ms] ease-[var(--ease-crisp)]"
            style={{
              backgroundColor: isDone ? 'var(--accent)' : 'transparent',
              borderColor: isDone
                ? 'var(--accent)'
                : task.priority === 'high'
                  ? 'var(--status-ignored)'
                  : 'var(--border-focus)',
            }}
          >
            {isDone ? (
              <Check
                size={12}
                strokeWidth={2.5}
                className="text-[var(--accent-on-primary)]"
                aria-hidden="true"
              />
            ) : null}
          </span>
        </button>

        <div className="min-w-0 flex-1 py-2">
          <p
            className={[
              'truncate text-[14px] leading-[20px]',
              isDone ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]',
            ].join(' ')}
          >
            {task.title}
          </p>

          <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] leading-[16px] text-[var(--text-secondary)]">
            {!isDone ? (
              <>
                <span
                  className="inline-flex rounded-full px-2 py-0.5 text-[11px] leading-[14px] font-medium md:hidden"
                  style={{
                    backgroundColor:
                      task.status === 'in_progress' ? 'var(--accent-soft)' : 'var(--bg-recessed)',
                    color:
                      task.status === 'in_progress' ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  {STATUS_LABEL[task.status]}
                </span>
                <button
                  type="button"
                  onClick={onCycleStatus}
                  title={task.status === 'in_progress' ? 'Mark to do' : 'Mark in progress'}
                  className="hidden cursor-pointer rounded-full px-2 py-0.5 text-[11px] leading-[14px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:inline-flex"
                  style={{
                    backgroundColor:
                      task.status === 'in_progress' ? 'var(--accent-soft)' : 'var(--bg-recessed)',
                    color:
                      task.status === 'in_progress' ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  {STATUS_LABEL[task.status]}
                </button>
              </>
            ) : null}

            <span
              className="rounded-full px-2 py-0.5 text-[11px] leading-[14px] font-medium"
              style={{
                backgroundColor:
                  task.priority === 'high' && !isDone
                    ? 'var(--status-ignored-soft)'
                    : 'var(--status-steady-soft)',
                color:
                  task.priority === 'high' && !isDone
                    ? 'var(--status-ignored-text)'
                    : 'var(--status-steady-text)',
              }}
            >
              {PRIORITY_LABEL[task.priority]}
            </span>

            {task.due_date !== null ? (
              <span
                className="tnum text-[11px] leading-[14px]"
                style={{
                  color: isOverdue ? 'var(--status-ignored-text)' : 'var(--text-secondary)',
                }}
              >
                {isOverdue
                  ? `Overdue · ${formatShortDate(task.due_date)}`
                  : formatShortDate(task.due_date)}
              </span>
            ) : null}

            {task.estimated_mins !== null ? (
              <span className="tnum text-[11px] leading-[14px] text-[var(--text-muted)]">
                {String(task.estimated_mins)}m
              </span>
            ) : null}

            {linkedGoalTitle !== undefined ? (
              <span className="max-w-[160px] truncate text-[11px] leading-[14px] text-[var(--text-muted)]">
                {linkedGoalTitle}
              </span>
            ) : null}
          </div>
        </div>

        {/* Desktop quick actions */}
        <div className="hidden shrink-0 items-center gap-1 md:flex">
          {!isDone ? (
            <>
              <button
                type="button"
                onClick={onStartTimer}
                aria-label={`Start timer for "${task.title}"`}
                title="Start timer"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)]"
              >
                <Play size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onDefer}
                aria-label={`Defer "${task.title}" by 1 day`}
                title="Defer +1 day"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-panel)] hover:text-[var(--status-slipping-text)]"
              >
                <CalendarArrowUp size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </>
          ) : null}
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit "${task.title}"`}
            title="Edit"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
          >
            <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onArchive}
            aria-label={`Archive "${task.title}"`}
            title="Move to Trash"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-panel)] hover:text-[var(--status-ignored-text)]"
          >
            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Mobile kebab trigger */}
        <div ref={menuRef} className="relative shrink-0 md:hidden">
          <button
            type="button"
            aria-label={`Actions for "${task.title}"`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={onToggleMenu}
            className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)]"
          >
            <MoreVertical size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>

          {menuOpen ? (
            <div
              role="menu"
              className="absolute right-0 top-[calc(100%+4px)] z-30 min-w-[168px] rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] py-1"
              style={{ boxShadow: 'var(--shadow-modal)' }}
            >
              {!isDone ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCloseMenu();
                      onStartTimer();
                    }}
                    className="flex min-h-[44px] w-full cursor-pointer items-center gap-2 px-3 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-recessed)]"
                  >
                    <Play size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Start timer</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCloseMenu();
                      onDefer();
                    }}
                    className="flex min-h-[44px] w-full cursor-pointer items-center gap-2 px-3 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-recessed)]"
                  >
                    <CalendarArrowUp size={14} strokeWidth={1.75} aria-hidden="true" />
                    <span>Defer +1d</span>
                  </button>
                </>
              ) : null}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCloseMenu();
                  onEdit();
                }}
                className="flex min-h-[44px] w-full cursor-pointer items-center gap-2 px-3 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-recessed)]"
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
                className="flex min-h-[44px] w-full cursor-pointer items-center gap-2 px-3 text-left text-[13px] hover:bg-[var(--bg-recessed)]"
                style={{ color: 'var(--status-ignored-text)' }}
              >
                <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>Archive</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

interface DomainTasksTabProps {
  readonly domain: Domain;
  readonly domains: readonly Domain[];
  readonly goals: readonly Goal[];
  readonly todayStr: string;
}

export function DomainTasksTab({ domain, domains, goals, todayStr }: DomainTasksTabProps) {
  const { start: startTimer } = useFocusTimer();
  const { openCommand, cooldownRemainingSecs } = useAiCommand();
  const tasksQuery = useDomainTasks(domain.id);
  const mutations = useDomainTaskMutations(domain.id, todayStr);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('priority');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickPriority, setQuickPriority] = useState<TaskPriority>('medium');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [sheetTask, setSheetTask] = useState<Task | null>(null);

  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data]);
  const goalTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of goals) {
      map.set(g.id, g.title);
    }
    return map;
  }, [goals]);

  const counts = useMemo(() => {
    let todo = 0;
    let inProgress = 0;
    let done = 0;
    for (const t of tasks) {
      if (t.status === 'todo') todo += 1;
      else if (t.status === 'in_progress') inProgress += 1;
      else done += 1;
    }
    return { all: tasks.length, todo, in_progress: inProgress, done };
  }, [tasks]);

  const visibleTasks = useMemo(() => {
    const filtered =
      statusFilter === 'all' ? tasks : tasks.filter((t) => t.status === statusFilter);
    return sortTasks(filtered, sortMode, statusFilter === 'all');
  }, [tasks, statusFilter, sortMode]);

  useEffect(() => {
    if (sheetTask === null) return;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setSheetTask(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [sheetTask]);

  const handleQuickAdd = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmed = quickTitle.trim();
    if (trimmed.length === 0) return;

    mutations.createTask.mutate(
      {
        domain_id: domain.id,
        title: trimmed,
        priority: quickPriority,
        horizon: 'week',
        due_date: todayStr,
      },
      {
        onSuccess: () => {
          setQuickTitle('');
        },
      },
    );
  };

  const handleCycleStatus = (task: Task): void => {
    const nextStatus: TaskStatus = task.status === 'in_progress' ? 'todo' : 'in_progress';
    mutations.editTask.mutate({ taskId: task.id, input: { status: nextStatus } });
  };

  const filterChips: readonly { readonly id: StatusFilter; readonly label: string; readonly count: number }[] = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'todo', label: 'To do', count: counts.todo },
    { id: 'in_progress', label: 'In progress', count: counts.in_progress },
    { id: 'done', label: 'Done', count: counts.done },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Inline quick-add + Full task button */}
      <form
        onSubmit={handleQuickAdd}
        className="flex flex-col gap-2 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3 sm:flex-row sm:items-center"
      >
        <input
          type="text"
          name="domain_quick_task_title"
          value={quickTitle}
          onChange={(e) => {
            setQuickTitle(e.target.value);
          }}
          maxLength={200}
          placeholder={`Add task to ${domain.name}…`}
          aria-label={`Add task to ${domain.name}`}
          className="h-[44px] w-full min-w-0 shrink-0 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none sm:flex-1 sm:shrink md:h-9"
        />

        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <select
            id="domain-quick-task-priority"
            name="domain_quick_task_priority"
            aria-label="Priority"
            value={quickPriority}
            onChange={(e) => {
              setQuickPriority(e.target.value as TaskPriority);
            }}
            className="h-[44px] rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none md:h-9"
          >
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <button
            type="submit"
            disabled={quickTitle.trim().length === 0 || mutations.createTask.isPending}
            className="inline-flex h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] disabled:opacity-50 md:h-9"
          >
            <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>Add</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingTask(null);
              setModalOpen(true);
            }}
            className="hover-surface-border-focus inline-flex h-[44px] shrink-0 cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:h-9"
          >
            Details
          </button>

          <button
            type="button"
            disabled={cooldownRemainingSecs > 0}
            onClick={() => {
              openCommand({ mode: 'voice', contextHint: domain.name });
            }}
            aria-label={`Voice command for ${domain.name}`}
            title={`Voice command (${domain.name})`}
            className="inline-flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] disabled:opacity-50 md:h-9 md:w-9"
          >
            <Mic size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </form>

      {/* Filter chips + Sort toggle */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0"
          role="group"
          aria-label="Filter tasks by status"
        >
          {filterChips.map((chip) => {
            const active = statusFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setStatusFilter(chip.id);
                }}
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[12px] leading-[16px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[32px]"
                style={{
                  borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-panel)',
                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                <span>{chip.label}</span>
                <span className="tnum text-[11px] opacity-80">{String(chip.count)}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            setSortMode((prev) => (prev === 'priority' ? 'due_date' : 'priority'));
          }}
          className="hover-surface-border-focus inline-flex min-h-[44px] w-fit shrink-0 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 text-[12px] leading-[16px] font-medium text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:text-[var(--text-primary)] md:min-h-[32px]"
        >
          <ArrowUpDown size={13} strokeWidth={1.75} aria-hidden="true" />
          <span>{sortMode === 'priority' ? 'Sort: Priority' : 'Sort: Due date'}</span>
        </button>
      </div>

      {/* Tasks list */}
      {tasksQuery.isError ? (
        <WidgetError
          message={tasksQuery.error.message || 'Unable to load tasks'}
          onRetry={() => {
            void tasksQuery.refetch();
          }}
        />
      ) : tasksQuery.isLoading && tasks.length === 0 ? (
        <div className="rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-6 text-[13px] leading-[18px] text-[var(--text-muted)]">
          Loading tasks…
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState
          art="tasks"
          message="No tasks yet"
          action={
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setModalOpen(true);
              }}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
            >
              <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Add task</span>
            </button>
          }
        />
      ) : visibleTasks.length === 0 ? (
        <EmptyState
          art="search"
          message="No matches"
          action={
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
              }}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
            >
              Show all tasks
            </button>
          }
        />
      ) : (
        <ul className="m-0 list-none rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-0">
          {visibleTasks.map((task) => (
            <DomainTaskRow
              key={task.id}
              task={task}
              linkedGoalTitle={task.goal_id !== null ? goalTitleMap.get(task.goal_id) : undefined}
              todayStr={todayStr}
              menuOpen={openMenuId === task.id}
              onToggleMenu={() => {
                setOpenMenuId((prev) => (prev === task.id ? null : task.id));
              }}
              onCloseMenu={() => {
                setOpenMenuId((prev) => (prev === task.id ? null : prev));
              }}
              onToggleComplete={() => {
                mutations.toggleTask.mutate(task);
              }}
              onCycleStatus={() => {
                handleCycleStatus(task);
              }}
              onDefer={() => {
                mutations.deferTask.mutate(task);
              }}
              onEdit={() => {
                setEditingTask(task);
                setModalOpen(true);
              }}
              onArchive={() => {
                mutations.archiveTask.mutate(task);
              }}
              onStartTimer={() => {
                startTimer({
                  domainId: task.domain_id,
                  taskId: task.id,
                  title: task.title,
                });
              }}
              onOpenSheet={() => {
                setSheetTask(task);
              }}
            />
          ))}
        </ul>
      )}

      {/* Mobile Long-Press Sheet */}
      {sheetTask !== null ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Task actions"
          onClick={() => {
            setSheetTask(null);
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
                {sheetTask.title}
              </p>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  setSheetTask(null);
                }}
                className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)]"
              >
                <X size={18} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-col">
              {sheetTask.status !== 'done' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = sheetTask;
                      setSheetTask(null);
                      startTimer({
                        domainId: target.domain_id,
                        taskId: target.id,
                        title: target.title,
                      });
                    }}
                    className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 border-b border-[var(--border-hairline)] px-2 text-left text-[14px] text-[var(--text-primary)]"
                  >
                    <Play size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>Start focus timer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = sheetTask;
                      setSheetTask(null);
                      handleCycleStatus(target);
                    }}
                    className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 border-b border-[var(--border-hairline)] px-2 text-left text-[14px] text-[var(--text-primary)]"
                  >
                    <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {sheetTask.status === 'in_progress' ? 'Mark as To do' : 'Mark In progress'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = sheetTask;
                      setSheetTask(null);
                      mutations.deferTask.mutate(target);
                    }}
                    className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 border-b border-[var(--border-hairline)] px-2 text-left text-[14px] text-[var(--text-primary)]"
                  >
                    <CalendarArrowUp size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>Defer to tomorrow</span>
                  </button>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  const target = sheetTask;
                  setSheetTask(null);
                  setEditingTask(target);
                  setModalOpen(true);
                }}
                className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 border-b border-[var(--border-hairline)] px-2 text-left text-[14px] text-[var(--text-primary)]"
              >
                <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Edit task</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = sheetTask;
                  setSheetTask(null);
                  mutations.archiveTask.mutate(target);
                }}
                className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 px-2 text-left text-[14px]"
                style={{ color: 'var(--status-ignored-text)' }}
              >
                <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Move to Trash</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {modalOpen ? (
        <TaskEditModal
          task={editingTask}
          domains={domains}
          goals={goals}
          defaultDomainId={domain.id}
          showStatus
          isSaving={mutations.editTask.isPending || mutations.createTask.isPending}
          onClose={() => {
            setModalOpen(false);
            setEditingTask(null);
          }}
          onSave={async (taskId, input) => {
            await mutations.editTask.mutateAsync({ taskId, input });
          }}
          onCreate={async (input) => {
            await mutations.createTask.mutateAsync(input);
          }}
        />
      ) : null}
    </div>
  );
}
