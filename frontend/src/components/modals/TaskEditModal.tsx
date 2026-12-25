import { X } from 'lucide-react';
import { useEffect, useState, type SubmitEvent } from 'react';
import type { TaskCreateInput, TaskUpdateInput } from '../../api/tasks';
import type { Domain, Goal, Task, TaskHorizon, TaskPriority, TaskStatus } from '../../types/api';

interface TaskEditModalProps {
  readonly task: Task | null;
  readonly domains: readonly Domain[];
  readonly goals?: readonly Goal[] | undefined;
  readonly defaultDomainId?: string | undefined;
  readonly showStatus?: boolean | undefined;
  readonly isSaving: boolean;
  readonly onClose: () => void;
  readonly onSave: (taskId: string, input: TaskUpdateInput) => Promise<void>;
  readonly onCreate?: ((input: TaskCreateInput) => Promise<void>) | undefined;
}

export function TaskEditModal({
  task,
  domains,
  goals,
  defaultDomainId,
  showStatus = false,
  isSaving,
  onClose,
  onSave,
  onCreate,
}: TaskEditModalProps) {
  const isEditing = task !== null;
  const [title, setTitle] = useState(task?.title ?? '');
  const [domainId, setDomainId] = useState(
    task?.domain_id ?? defaultDomainId ?? domains[0]?.id ?? '',
  );
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? 'todo');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'medium');
  const [horizon, setHorizon] = useState<TaskHorizon>(task?.horizon ?? 'today');
  const [dueDate, setDueDate] = useState(task?.due_date ?? '');
  const [goalId, setGoalId] = useState(task?.goal_id ?? '');
  const [estimatedMins, setEstimatedMins] = useState(
    task !== null && task.estimated_mins !== null ? String(task.estimated_mins) : '',
  );
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !isSaving) {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [isSaving, onClose]);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmed = title.trim();
    if (trimmed.length === 0) {
      setError('Title is required');
      return;
    }
    const parsedEst = estimatedMins.trim().length > 0 ? Number(estimatedMins) : null;
    if (parsedEst !== null && (!Number.isFinite(parsedEst) || parsedEst <= 0)) {
      setError('Estimated minutes must be positive');
      return;
    }
    setError(null);

    const common = {
      title: trimmed,
      domain_id: domainId,
      priority,
      horizon,
      due_date: dueDate.trim().length > 0 ? dueDate.trim() : null,
      estimated_mins: parsedEst !== null ? Math.round(parsedEst) : null,
      notes: notes.trim().length > 0 ? notes.trim() : null,
      ...(goals !== undefined ? { goal_id: goalId.length > 0 ? goalId : null } : {}),
      ...(showStatus ? { status } : {}),
    };

    const request = isEditing
      ? onSave(task.id, common)
      : onCreate !== undefined
        ? onCreate(common)
        : Promise.reject(new Error('Task create handler missing'));

    void request
      .then(() => {
        onClose();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to save task');
      });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-task-heading"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        className="flex h-[100dvh] max-h-[100dvh] w-full flex-col bg-[var(--bg-panel)] md:h-auto md:max-h-[90dvh] md:max-w-[520px] md:rounded-[8px] md:border md:border-[var(--border-hairline)]"
        style={{ boxShadow: 'var(--shadow-modal)' }}
        onClick={(event) => {
          event.stopPropagation();
        }}
      >
        <div
          className="flex shrink-0 items-center justify-between border-b border-[var(--border-hairline)] px-4 pb-3 md:px-6 md:pt-4"
          style={{ paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))' }}
        >
          <h2
            id="edit-task-heading"
            className="text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            {isEditing ? 'Edit task' : 'New task'}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:h-9 md:w-9"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-6">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
                Title
              </span>
              <input
                autoFocus
                name="edit_task_title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                }}
                maxLength={200}
                className="h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[14px] leading-[20px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none md:h-10"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
                  Domain
                </span>
                <select
                  name="edit_task_domain_id"
                  value={domainId}
                  onChange={(e) => {
                    setDomainId(e.target.value);
                  }}
                  className="h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none md:h-10"
                >
                  {domains.map((domain) => (
                    <option key={domain.id} value={domain.id}>
                      {domain.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
                  Priority
                </span>
                <select
                  name="edit_task_priority"
                  value={priority}
                  onChange={(e) => {
                    setPriority(e.target.value as TaskPriority);
                  }}
                  className="h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none md:h-10"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </label>
            </div>

            {showStatus || (goals !== undefined && goals.length > 0) ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {showStatus ? (
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
                      Status
                    </span>
                    <select
                      name="edit_task_status"
                      value={status}
                      onChange={(e) => {
                        setStatus(e.target.value as TaskStatus);
                      }}
                      className="h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none md:h-10"
                    >
                      <option value="todo">To do</option>
                      <option value="in_progress">In progress</option>
                      <option value="done">Done</option>
                    </select>
                  </label>
                ) : null}

                {goals !== undefined && goals.length > 0 ? (
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
                      Linked goal (optional)
                    </span>
                    <select
                      name="edit_task_goal_id"
                      value={goalId}
                      onChange={(e) => {
                        setGoalId(e.target.value);
                      }}
                      className="h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none md:h-10"
                    >
                      <option value="">None</option>
                      {goals.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
                  Horizon
                </span>
                <select
                  name="edit_task_horizon"
                  value={horizon}
                  onChange={(e) => {
                    setHorizon(e.target.value as TaskHorizon);
                  }}
                  className="h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none md:h-10"
                >
                  <option value="today">Today</option>
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                  <option value="year">Year</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
                  Due date
                </span>
                <input
                  name="edit_task_due_date"
                  type="date"
                  value={dueDate}
                  onChange={(e) => {
                    setDueDate(e.target.value);
                  }}
                  className="tnum h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none md:h-10"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
                  Est. mins
                </span>
                <input
                  name="edit_task_estimated_mins"
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={estimatedMins}
                  onChange={(e) => {
                    setEstimatedMins(e.target.value);
                  }}
                  placeholder="30"
                  className="tnum h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none md:h-10"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]">
                Notes
              </span>
              <textarea
                name="edit_task_notes"
                rows={3}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                }}
                maxLength={4000}
                className="w-full resize-y rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 py-2 text-[14px] leading-[20px] text-[var(--text-primary)] focus:border-[var(--border-focus)] focus:outline-none"
              />
            </label>

            {error !== null ? (
              <p role="alert" className="text-[12px] leading-[16px]" style={{ color: 'var(--status-ignored-text)' }}>
                {error}
              </p>
            ) : null}
          </div>

          <div
            className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--border-hairline)] px-4 pt-3 md:px-6 md:py-4"
            style={{ paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))' }}
          >
            <button
              type="button"
              onClick={onClose}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] disabled:opacity-60 md:min-h-[36px]"
            >
              {isSaving ? 'Saving…' : isEditing ? 'Save changes' : 'Add task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
