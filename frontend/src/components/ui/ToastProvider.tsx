import { X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ToastContext,
  type ShowToastOptions,
  type ToastTone,
} from '../../hooks/toastContext';

interface ActiveToast extends ShowToastOptions {
  readonly id: number;
  readonly tone: ToastTone;
}

function getToneAccent(tone: ToastTone): string | null {
  switch (tone) {
    case 'success':
      return 'var(--status-growing)';
    case 'warning':
      return 'var(--status-slipping)';
    case 'error':
      return 'var(--status-ignored)';
    case 'default':
      return null;
  }
}

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const timerRef = useRef<number | null>(null);
  const counterRef = useRef(0);

  const clearTimer = useCallback((): void => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback((): void => {
    clearTimer();
    setToast(null);
  }, [clearTimer]);

  const showToast = useCallback(
    (options: ShowToastOptions): void => {
      clearTimer();
      counterRef.current += 1;
      const id = counterRef.current;
      const durationMs = options.durationMs ?? (options.action !== undefined ? 5_000 : 2_800);

      setToast({
        ...options,
        id,
        tone: options.tone ?? 'default',
      });

      timerRef.current = window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
        timerRef.current = null;
      }, durationMs);
    },
    [clearTimer],
  );

  useEffect(() => clearTimer, [clearTimer]);

  const contextValue = useMemo(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast],
  );

  const toneAccent = toast !== null ? getToneAccent(toast.tone) : null;

  return (
    <ToastContext.Provider value={contextValue}>
      {children}

      {toast !== null ? (
        <div
          role={toast.tone === 'error' ? 'alert' : 'status'}
          aria-live={toast.tone === 'error' ? 'assertive' : 'polite'}
          className="sankalpa-toast-pos fixed left-4 right-4 z-50 flex items-center justify-between gap-3 rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-3 text-[13px] leading-[18px] text-[var(--text-primary)] md:left-auto md:right-6 md:min-w-[280px] md:max-w-[380px]"
          style={{
            boxShadow: 'var(--shadow-toast)',
            borderLeftWidth: toneAccent !== null ? '3px' : '1px',
            borderLeftColor: toneAccent ?? 'var(--border-hairline)',
          }}
        >
          <span className="min-w-0 flex-1 break-words">{toast.message}</span>

          <div className="flex shrink-0 items-center gap-1">
            {toast.action !== undefined ? (
              <button
                type="button"
                onClick={() => {
                  const action = toast.action;
                  dismissToast();
                  if (action !== undefined) {
                    void Promise.resolve(action.onClick());
                  }
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] px-3 text-[13px] leading-[18px] font-medium text-[var(--accent-text)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-soft)] md:min-h-[32px]"
              >
                {toast.action.label}
              </button>
            ) : null}

            <button
              type="button"
              onClick={dismissToast}
              aria-label="Dismiss notification"
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:min-h-[32px] md:min-w-[32px]"
            >
              <X size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </ToastContext.Provider>
  );
}
