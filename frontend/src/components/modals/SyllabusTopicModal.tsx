import { X } from 'lucide-react';
import { useEffect, useState, type SubmitEvent } from 'react';
import type { TaskCreateInput, TaskUpdateInput } from '../../api/tasks';
import {
  SYLLABUS_STAGES,
  buildSyllabusTaskPayload,
  getSyllabusStage,
  stripSyllabusTags,
  type SyllabusStage,
} from '../../lib/syllabus';
import type { Task, TaskPriority } from '../../types/api';

const INPUT_CLS =
  'h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none md:h-10';
const LABEL_CLS = 'text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]';

interface SyllabusTopicModalProps {
  readonly domainId: string;
  readonly task: Task | null;
  readonly initialStage: SyllabusStage;
  readonly isSaving: boolean;
  readonly onClose: () => void;
  readonly onCreate: (input: TaskCreateInput) => Promise<void>;
  readonly onUpdate: (taskId: string, input: TaskUpdateInput) => Promise<void>;
}

export function SyllabusTopicModal({
  domainId,
  task,
  initialStage,
  isSaving,
  onClose,
  onCreate,
  onUpdate,
}: SyllabusTopicModalProps) {
  const isEditing = task !== null;
  const [title, setTitle] = useState(task?.title ?? '');
  const [stage, setStage] = useState<SyllabusStage>(
    task !== null ? getSyllabusStage(task) : initialStage,
  );
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'medium');
  const [dueDate, setDueDate] = useState(task?.due_date ?? '');
  const [notes, setNotes] = useState(task !== null ? stripSyllabusTags(task.notes) : '');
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
    const trimmedTitle = title.trim();
    if (trimmedTitle.length === 0) {
      setError('Topic title is required');
      return;
    }

    const mapped = buildSyllabusTaskPayload(trimmedTitle, stage, notes);
    const trimmedDate = dueDate.trim();
    setError(null);

    const request = isEditing
      ? onUpdate(task.id, {
          title: trimmedTitle,
          status: mapped.status,
          priority,
          due_date: trimmedDate.length > 0 ? trimmedDate : null,
          notes: mapped.notes,
        })
      : onCreate({
          domain_id: domainId,
          title: trimmedTitle,
          status: mapped.status,
          priority,
          horizon: 'month',
          due_date: trimmedDate.length > 0 ? trimmedDate : null,
          notes: mapped.notes,
        });

    void request
      .then(() => {
        onClose();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to save topic');
      });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="syllabus-modal-heading"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        className="flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-[var(--bg-panel)] md:h-auto md:max-h-[90dvh] md:max-w-[520px] md:rounded-[8px] md:border md:border-[var(--border-hairline)]"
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
            id="syllabus-modal-heading"
            className="text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            {isEditing ? 'Edit syllabus topic' : 'Add syllabus topic'}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            disabled={isSaving}
            className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:h-9 md:w-9"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-6">
            <label className="flex flex-col gap-1.5" htmlFor="syllabus-title">
              <span className={LABEL_CLS}>Topic</span>
              <input
                autoFocus
                id="syllabus-title"
                name="title"
                type="text"
                maxLength={200}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                }}
                placeholder="Unit 2: Eigenvalues & SVD"
                className={INPUT_CLS}
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5" htmlFor="syllabus-stage">
                <span className={LABEL_CLS}>Stage</span>
                <select
                  id="syllabus-stage"
                  name="stage"
                  value={stage}
                  onChange={(e) => {
                    setStage(e.target.value as SyllabusStage);
                  }}
                  className={INPUT_CLS}
                >
                  {SYLLABUS_STAGES.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5" htmlFor="syllabus-priority">
                <span className={LABEL_CLS}>Priority</span>
                <select
                  id="syllabus-priority"
                  name="priority"
                  value={priority}
                  onChange={(e) => {
                    setPriority(e.target.value as TaskPriority);
                  }}
                  className={INPUT_CLS}
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1.5" htmlFor="syllabus-due-date">
              <span className={LABEL_CLS}>Target date (optional)</span>
              <input
                id="syllabus-due-date"
                name="due_date"
                type="date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                }}
                className={`${INPUT_CLS} tnum`}
              />
            </label>

            <label className="flex flex-col gap-1.5" htmlFor="syllabus-notes">
              <span className={LABEL_CLS}>Notes (optional)</span>
              <textarea
                id="syllabus-notes"
                name="notes"
                rows={3}
                maxLength={3900}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                }}
                placeholder="Key chapters, weak areas, PYQ years…"
                className="w-full resize-y rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 py-2 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none"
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
              disabled={isSaving}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-4 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] md:min-h-[36px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] disabled:opacity-60 md:min-h-[36px]"
            >
              {isSaving ? 'Saving…' : isEditing ? 'Save changes' : 'Add topic'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
