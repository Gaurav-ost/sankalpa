import { X } from 'lucide-react';
import { useEffect, useState, type SubmitEvent } from 'react';
import type { PipelineItemCreateInput, PipelineItemUpdateInput } from '../../api/pipeline';
import type { PipelineItem, PipelineItemType, PipelineStage } from '../../types/api';

const INPUT_CLS =
  'h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none md:h-10';
const LABEL_CLS = 'text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]';

const TYPE_OPTIONS: readonly { readonly value: PipelineItemType; readonly label: string }[] = [
  { value: 'job', label: 'Job' },
  { value: 'internship', label: 'Internship' },
  { value: 'exam', label: 'Exam' },
  { value: 'cert', label: 'Certification' },
  { value: 'hackathon', label: 'Hackathon' },
];

const STAGE_OPTIONS: readonly { readonly value: PipelineStage; readonly label: string }[] = [
  { value: 'saved', label: 'Saved' },
  { value: 'applied', label: 'Applied' },
  { value: 'test', label: 'Test' },
  { value: 'interview', label: 'Interview' },
  { value: 'offer', label: 'Offer' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'completed', label: 'Completed' },
];

interface PipelineItemModalProps {
  readonly domainId: string;
  readonly item: PipelineItem | null;
  readonly isSaving: boolean;
  readonly onClose: () => void;
  readonly onCreate: (input: PipelineItemCreateInput) => Promise<void>;
  readonly onUpdate: (itemId: string, input: PipelineItemUpdateInput) => Promise<void>;
}

export function PipelineItemModal({
  domainId,
  item,
  isSaving,
  onClose,
  onCreate,
  onUpdate,
}: PipelineItemModalProps) {
  const isEditing = item !== null;
  const [itemType, setItemType] = useState<PipelineItemType>(item?.item_type ?? 'job');
  const [organization, setOrganization] = useState(item?.organization ?? '');
  const [title, setTitle] = useState(item?.title ?? '');
  const [stage, setStage] = useState<PipelineStage>(item?.stage ?? 'saved');
  const [deadline, setDeadline] = useState(item?.deadline ?? '');
  const [url, setUrl] = useState(item?.url ?? '');
  const [notes, setNotes] = useState(item?.score_or_notes ?? '');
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
    const trimmedOrg = organization.trim();
    const trimmedTitle = title.trim();
    if (trimmedOrg.length === 0) {
      setError('Organization is required');
      return;
    }
    if (trimmedTitle.length === 0) {
      setError('Role or title is required');
      return;
    }
    const trimmedUrl = url.trim();
    if (trimmedUrl.length > 0 && !/^https?:\/\//i.test(trimmedUrl)) {
      setError('URL must start with http:// or https://');
      return;
    }

    const trimmedDeadline = deadline.trim();
    const trimmedNotes = notes.trim();
    setError(null);

    const request = isEditing
      ? onUpdate(item.id, {
          item_type: itemType,
          organization: trimmedOrg,
          title: trimmedTitle,
          stage,
          deadline: trimmedDeadline.length > 0 ? trimmedDeadline : null,
          url: trimmedUrl.length > 0 ? trimmedUrl : null,
          score_or_notes: trimmedNotes.length > 0 ? trimmedNotes : null,
        })
      : onCreate({
          domain_id: domainId,
          item_type: itemType,
          organization: trimmedOrg,
          title: trimmedTitle,
          stage,
          deadline: trimmedDeadline.length > 0 ? trimmedDeadline : null,
          url: trimmedUrl.length > 0 ? trimmedUrl : null,
          score_or_notes: trimmedNotes.length > 0 ? trimmedNotes : null,
        });

    void request
      .then(() => {
        onClose();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to save pipeline item');
      });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pipeline-modal-heading"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        className="flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-[var(--bg-panel)] md:h-auto md:max-h-[90dvh] md:max-w-[540px] md:rounded-[8px] md:border md:border-[var(--border-hairline)]"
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
            id="pipeline-modal-heading"
            className="text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            {isEditing ? 'Edit pipeline item' : 'Add pipeline item'}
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
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5" htmlFor="pipeline-org">
                <span className={LABEL_CLS}>Organization</span>
                <input
                  autoFocus
                  id="pipeline-org"
                  name="organization"
                  type="text"
                  maxLength={120}
                  value={organization}
                  onChange={(e) => {
                    setOrganization(e.target.value);
                  }}
                  placeholder="Google, TCS, AWS"
                  className={INPUT_CLS}
                />
              </label>

              <label className="flex flex-col gap-1.5" htmlFor="pipeline-type">
                <span className={LABEL_CLS}>Type</span>
                <select
                  id="pipeline-type"
                  name="item_type"
                  value={itemType}
                  onChange={(e) => {
                    setItemType(e.target.value as PipelineItemType);
                  }}
                  className={INPUT_CLS}
                >
                  {TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1.5" htmlFor="pipeline-title">
              <span className={LABEL_CLS}>Role / Title</span>
              <input
                id="pipeline-title"
                name="title"
                type="text"
                maxLength={200}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                }}
                placeholder="SDE Intern — Summer"
                className={INPUT_CLS}
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5" htmlFor="pipeline-stage">
                <span className={LABEL_CLS}>Stage</span>
                <select
                  id="pipeline-stage"
                  name="stage"
                  value={stage}
                  onChange={(e) => {
                    setStage(e.target.value as PipelineStage);
                  }}
                  className={INPUT_CLS}
                >
                  {STAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5" htmlFor="pipeline-deadline">
                <span className={LABEL_CLS}>Deadline (optional)</span>
                <input
                  id="pipeline-deadline"
                  name="deadline"
                  type="date"
                  value={deadline}
                  onChange={(e) => {
                    setDeadline(e.target.value);
                  }}
                  className={`${INPUT_CLS} tnum`}
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5" htmlFor="pipeline-url">
              <span className={LABEL_CLS}>Application / Listing URL (optional)</span>
              <input
                id="pipeline-url"
                name="url"
                type="url"
                maxLength={2000}
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                }}
                placeholder="https://..."
                className={INPUT_CLS}
              />
            </label>

            <label className="flex flex-col gap-1.5" htmlFor="pipeline-notes">
              <span className={LABEL_CLS}>Score / Notes (optional)</span>
              <textarea
                id="pipeline-notes"
                name="score_or_notes"
                rows={3}
                maxLength={2000}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                }}
                placeholder="OA score, referral contact, prep checklist…"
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
              {isSaving ? 'Saving…' : isEditing ? 'Save changes' : 'Add item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
