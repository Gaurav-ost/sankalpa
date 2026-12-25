import {
  CalendarArrowUp,
  Check,
  Mic,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFocusTimer } from '../../hooks/focusTimerContext';
import { useSwipe } from '../../hooks/useSwipe';
import { formatShortDate } from '../../lib/format';
import type { Domain, Task, TaskPriority } from '../../types/api';
import { WidgetError } from '../pulse/WidgetError';
import { EmptyStateArt } from '../ui/EmptyStateArt';
import { SparkleBurst } from '../ui/SparkleBurst';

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

function sortTodayTasks(tasks: readonly Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const doneDiff = (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0);
    if (doneDiff !== 0) return doneDiff;
    const priDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (priDiff !== 0) return priDiff;
    const dueA = a.due_date ?? '9999-12-31';
    const dueB = b.due_date ?? '9999-12-31';
    if (dueA !== dueB) return dueA.localeCompare(dueB);
    return a.created_at.localeCompare(b.created_at);
  });
}

interface TaskRowProps {
  readonly task: Task;
  readonly domain: Domain | undefined;
  readonly todayStr: string;
  readonly onToggle: (task: Task) => void;
  readonly onDefer: (task: Task) => void;
  readonly onEdit: (task: Task) => void;
  readonly onArchive: (task: Task) => void;
  readonly onStartTimer: (task: Task) => void;
  readonly onOpenActionSheet: (task: Task) => void;
}

function TaskRow({
  task,
  domain,
  todayStr,
  onToggle,
  onDefer,
  onEdit,
  onArchive,
  onStartTimer,
  onOpenActionSheet,
}: TaskRowProps) {
  const isDone = task.status === 'done';
  const isOverdue = !isDone && task.due_date !== null && task.due_date < todayStr;
  const [burstKey, setBurstKey] = useState(0);

  const handleToggleClick = (): void => {
    if (!isDone) {
      setBurstKey((prev) => prev + 1);
    }
    onToggle(task);
  };

  const swipe = useSwipe({
    enabled: true,
    onSwipeRight: () => {
      onToggle(task);
    },
    onSwipeLeft: () => {
      if (!isDone) onDefer(task);
    },
    onLongPress: () => {
      onOpenActionSheet(task);
    },
  });

  const revealBg =
    swipe.activeDirection === 'right'
      ? 'var(--status-growing-soft)'
      : swipe.activeDirection === 'left'
        ? 'var(--status-slipping-soft)'
        : 'transparent';

  return (
    <li className="relative overflow-hidden border-b border-[var(--border-hairline)] last:border-b-0">
      {/* Swipe reveal layer */}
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
        className="group relative flex min-h-[56px] touch-pan-y items-center gap-2 bg-[var(--bg-panel)] pr-3 pl-1 transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)]"
        style={{
          transform: swipe.offsetX !== 0 ? `translateX(${String(swipe.offsetX)}px)` : undefined,
          transition: swipe.isDragging
            ? 'none'
            : 'transform 150ms cubic-bezier(0.2, 0, 0, 1), background-color 120ms cubic-bezier(0.2, 0, 0, 1)',
        }}
        {...swipe.handlers}
      >
        {/* 44px round checkbox hit target */}
        <button
          type="button"
          role="checkbox"
          aria-checked={isDone}
          aria-label={isDone ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
          onClick={handleToggleClick}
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
              <Check size={12} strokeWidth={2.5} className="text-[var(--accent-on-primary)]" aria-hidden="true" />
            ) : null}
          </span>
        </button>

        <div className="min-w-0 flex-1 py-2">
          <p
            className={[
              'truncate text-[14px] leading-[20px]',
              isDone
                ? 'text-[var(--text-muted)] line-through'
                : 'text-[var(--text-primary)]',
            ].join(' ')}
          >
            {task.title}
          </p>

          <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] leading-[16px] text-[var(--text-secondary)]">
            {domain !== undefined ? (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="h-[6px] w-[6px] shrink-0 rounded-full"
                  style={{ backgroundColor: domain.color_token }}
                />
                <span className="truncate">{domain.name}</span>
              </span>
            ) : null}

            {!isDone && task.priority !== 'medium' ? (
              <span
                className="rounded-full px-2 py-0.5 text-[11px] leading-[14px] font-medium"
                style={{
                  backgroundColor:
                    task.priority === 'high'
                      ? 'var(--status-ignored-soft)'
                      : 'var(--status-steady-soft)',
                  color:
                    task.priority === 'high'
                      ? 'var(--status-ignored-text)'
                      : 'var(--status-steady-text)',
                }}
              >
                {PRIORITY_LABEL[task.priority]}
              </span>
            ) : null}

            {isOverdue && task.due_date !== null ? (
              <span
                className="tnum text-[11px] leading-[14px] font-medium"
                style={{ color: 'var(--status-ignored-text)' }}
              >
                Overdue · {formatShortDate(task.due_date)}
              </span>
            ) : null}

            {task.estimated_mins !== null ? (
              <span className="tnum text-[11px] leading-[14px] text-[var(--text-muted)]">
                {String(task.estimated_mins)}m
              </span>
            ) : null}
          </div>
        </div>

        {/* Desktop hover actions (positioned cleanly so narrow laptop columns keep full title width) */}
        <div className="pointer-events-none absolute right-2 hidden shrink-0 items-center gap-1 rounded-[6px] bg-[var(--bg-recessed)] pl-2 opacity-0 transition-opacity duration-[120ms] ease-[var(--ease-crisp)] group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 md:flex">
          {!isDone ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onStartTimer(task);
                }}
                aria-label={`Start timer for "${task.title}"`}
                title="Start timer"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-panel)] hover:text-[var(--accent-text)]"
              >
                <Play size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onDefer(task);
                }}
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
            onClick={() => {
              onEdit(task);
            }}
            aria-label={`Edit "${task.title}"`}
            title="Edit"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
          >
            <Pencil size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              onArchive(task);
            }}
            aria-label={`Archive "${task.title}"`}
            title="Move to Trash"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-panel)] hover:text-[var(--status-ignored-text)]"
          >
            <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>
    </li>
  );
}

interface TodayTasksListProps {
  readonly tasks: readonly Task[];
  readonly domains: readonly Domain[];
  readonly todayStr: string;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly errorMessage?: string | undefined;
  readonly onRetry: () => void;
  readonly onToggle: (task: Task) => void;
  readonly onDefer: (task: Task) => void;
  readonly onEdit: (task: Task) => void;
  readonly onArchive: (task: Task) => void;
  readonly onAddTask: () => void;
  readonly onMicStub: () => void;
}

export function TodayTasksList({
  tasks,
  domains,
  todayStr,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  onToggle,
  onDefer,
  onEdit,
  onArchive,
  onAddTask,
  onMicStub,
}: TodayTasksListProps) {
  const { start: startTimer } = useFocusTimer();
  const [sheetTask, setSheetTask] = useState<Task | null>(null);

  useEffect(() => {
    if (sheetTask === null) return;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setSheetTask(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [sheetTask]);

  const domainMap = new Map<string, Domain>();
  for (const domain of domains) {
    domainMap.set(domain.id, domain);
  }

  const sorted = sortTodayTasks(tasks);
  const openCount = sorted.filter((t) => t.status !== 'done').length;

  const handleStartTimer = (task: Task): void => {
    startTimer({
      domainId: task.domain_id,
      taskId: task.id,
      title: task.title,
    });
  };

  return (
    <section
      aria-labelledby="today-tasks-heading"
      className="editorial-card stagger-enter stagger-2 flex flex-col rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <h2
            id="today-tasks-heading"
            className="text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            Today&apos;s Tasks
          </h2>
          {openCount > 0 ? (
            <span className="tnum rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] leading-[16px] font-medium text-[var(--text-secondary)]">
              {String(openCount)}
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onAddTask}
            className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[12px] leading-[16px] font-medium text-[var(--text-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[32px]"
          >
            <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Add</span>
          </button>

          <button
            type="button"
            onClick={onMicStub}
            aria-label="Voice command"
            title="Voice command"
            className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:min-h-[32px] md:min-w-[32px]"
          >
            <Mic size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      {isError ? (
        <div className="p-4">
          <WidgetError message={errorMessage ?? 'Unable to load tasks'} onRetry={onRetry} />
        </div>
      ) : isLoading && sorted.length === 0 ? (
        <div className="px-4 py-6 text-[13px] leading-[18px] text-[var(--text-muted)]">
          Loading tasks…
        </div>
      ) : sorted.length === 0 ? (
        <div className="flex flex-col items-start gap-3 p-4 md:p-6">
          <EmptyStateArt variant="tasks" />
          <p className="text-[14px] leading-[20px] text-[var(--text-secondary)]">
            Nothing planned for today
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onAddTask}
              className="tactile-press hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
            >
              <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>Add task</span>
            </button>
            <button
              type="button"
              onClick={onMicStub}
              aria-label="Add task by voice"
              className="tactile-press inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:min-h-[36px] md:min-w-[36px]"
            >
              <Mic size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <ul className="m-0 list-none p-0">
          {sorted.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              domain={domainMap.get(task.domain_id)}
              todayStr={todayStr}
              onToggle={onToggle}
              onDefer={onDefer}
              onEdit={onEdit}
              onArchive={onArchive}
              onStartTimer={handleStartTimer}
              onOpenActionSheet={setSheetTask}
            />
          ))}
        </ul>
      )}

      {/* Mobile Long-Press Context Action Sheet */}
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
                      handleStartTimer(target);
                    }}
                    className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 border-b border-[var(--border-hairline)] px-2 text-left text-[14px] leading-[20px] text-[var(--text-primary)]"
                  >
                    <Play size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>Start focus timer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = sheetTask;
                      setSheetTask(null);
                      onDefer(target);
                    }}
                    className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 border-b border-[var(--border-hairline)] px-2 text-left text-[14px] leading-[20px] text-[var(--text-primary)]"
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
                  onEdit(target);
                }}
                className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 border-b border-[var(--border-hairline)] px-2 text-left text-[14px] leading-[20px] text-[var(--text-primary)]"
              >
                <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Edit task</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const target = sheetTask;
                  setSheetTask(null);
                  onArchive(target);
                }}
                className="flex min-h-[48px] w-full cursor-pointer items-center gap-3 px-2 text-left text-[14px] leading-[20px]"
                style={{ color: 'var(--status-ignored-text)' }}
              >
                <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>Move to Trash</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
