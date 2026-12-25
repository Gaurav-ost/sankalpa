import { X } from 'lucide-react';
import { useEffect, useState, type SubmitEvent } from 'react';
import type { DomainCreateInput, DomainUpdateInput } from '../../api/domains';
import { DOMAIN_COLOR_SWATCHES, DOMAIN_ICON_OPTIONS } from '../../lib/domainIcons';
import type { Domain } from '../../types/api';

const INPUT_CLS =
  'h-[44px] w-full rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none md:h-10';
const LABEL_CLS = 'text-[12px] leading-[16px] font-medium text-[var(--text-secondary)]';

interface DomainModalProps {
  readonly domain: Domain | null;
  readonly existingDomains: readonly Domain[];
  readonly isSaving: boolean;
  readonly onClose: () => void;
  readonly onCreate: (input: DomainCreateInput) => Promise<void>;
  readonly onUpdate: (domainId: string, input: DomainUpdateInput) => Promise<void>;
}

function pickInitialColor(existingDomains: readonly Domain[]): string {
  const used = new Set(existingDomains.map((d) => d.color_token.toLowerCase()));
  return (
    DOMAIN_COLOR_SWATCHES.find((s) => !used.has(s.hex.toLowerCase()))?.hex ??
    DOMAIN_COLOR_SWATCHES[existingDomains.length % DOMAIN_COLOR_SWATCHES.length]?.hex ??
    '#6B8FA3'
  );
}

export function DomainModal({
  domain,
  existingDomains,
  isSaving,
  onClose,
  onCreate,
  onUpdate,
}: DomainModalProps) {
  const isEditing = domain !== null;
  const [name, setName] = useState(domain?.name ?? '');
  const [icon, setIcon] = useState(domain?.icon ?? 'book-open');
  const [colorToken, setColorToken] = useState(
    domain?.color_token ?? pickInitialColor(existingDomains),
  );
  const [hasPipeline, setHasPipeline] = useState(domain?.has_pipeline ?? false);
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
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      setError('Domain name is required');
      return;
    }
    setError(null);

    const request = isEditing
      ? onUpdate(domain.id, {
          name: trimmed,
          icon,
          color_token: colorToken,
          has_pipeline: hasPipeline,
        })
      : onCreate({
          name: trimmed,
          icon,
          color_token: colorToken,
          has_pipeline: hasPipeline,
        });

    void request
      .then(() => {
        onClose();
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to save domain');
      });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="domain-modal-heading"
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
            id="domain-modal-heading"
            className="text-[16px] leading-[22px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
          >
            {isEditing ? 'Edit domain' : 'New domain'}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            disabled={isSaving}
            className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:h-9 md:w-9"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-6">
            <label className="flex flex-col gap-1.5">
              <span className={LABEL_CLS}>Name</span>
              <input
                autoFocus
                name="domain_name"
                type="text"
                maxLength={60}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                }}
                placeholder="Reading"
                className={INPUT_CLS}
              />
            </label>

            <div className="flex flex-col gap-2">
              <span className={LABEL_CLS}>Color</span>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-8" role="radiogroup" aria-label="Domain color">
                {DOMAIN_COLOR_SWATCHES.map((swatch) => {
                  const selected = colorToken.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={swatch.label}
                      title={swatch.label}
                      onClick={() => {
                        setColorToken(swatch.hex);
                      }}
                      className="flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[6px] border transition-colors duration-[120ms] ease-[var(--ease-crisp)]"
                      style={{
                        borderColor: selected ? 'var(--text-primary)' : 'var(--border-hairline)',
                        backgroundColor: selected ? 'var(--bg-recessed)' : 'transparent',
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 rounded-full"
                        style={{ backgroundColor: swatch.hex }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className={LABEL_CLS}>Icon</span>
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-8" role="radiogroup" aria-label="Domain icon">
                {DOMAIN_ICON_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const selected = icon === option.name;
                  return (
                    <button
                      key={option.name}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={option.label}
                      title={option.label}
                      onClick={() => {
                        setIcon(option.name);
                      }}
                      className="flex h-[44px] w-full cursor-pointer items-center justify-center rounded-[6px] border transition-colors duration-[120ms] ease-[var(--ease-crisp)]"
                      style={{
                        borderColor: selected ? 'var(--accent)' : 'var(--border-hairline)',
                        backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-recessed)',
                        color: selected ? 'var(--accent-text)' : 'var(--text-secondary)',
                      }}
                    >
                      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 py-2">
              <div className="flex flex-col">
                <span className="text-[13px] leading-[18px] font-medium text-[var(--text-primary)]">
                  Enable Pipeline tab
                </span>
                <span className="text-[12px] leading-[16px] text-[var(--text-secondary)]">
                  Show opportunity stages for jobs, certs, or exams
                </span>
              </div>
              <input
                type="checkbox"
                name="domain_has_pipeline"
                checked={hasPipeline}
                onChange={(e) => {
                  setHasPipeline(e.target.checked);
                }}
                className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--accent)]"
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
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] disabled:opacity-60 md:min-h-[36px]"
            >
              {isSaving ? 'Saving…' : isEditing ? 'Save changes' : 'Create domain'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
