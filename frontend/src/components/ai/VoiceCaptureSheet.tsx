import { AlertCircle, Mic, RotateCcw, Square, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type { CommandInputMode } from '../../hooks/aiCommandContext';
import {
  MAX_RECORDING_SECS,
  useVoiceRecorder,
  type RecordedAudio,
} from '../../hooks/useVoiceRecorder';
import { formatTimerClock } from '../../lib/date';

interface VoiceCaptureSheetProps {
  readonly open: boolean;
  readonly initialMode: CommandInputMode;
  readonly contextHint?: string | undefined;
  readonly isParsing: boolean;
  readonly isSlowParse: boolean;
  readonly parseError: string | null;
  readonly emptyResultTranscript: string | null;
  readonly emptyResultWarnings: readonly string[];
  readonly cooldownRemainingSecs: number;
  readonly onClose: () => void;
  readonly onSubmitText: (text: string) => void;
  readonly onSubmitAudio: (audio: RecordedAudio) => void;
  readonly onClearFeedback: () => void;
}

export function VoiceCaptureSheet({
  open,
  initialMode,
  contextHint,
  isParsing,
  isSlowParse,
  parseError,
  emptyResultTranscript,
  emptyResultWarnings,
  cooldownRemainingSecs,
  onClose,
  onSubmitText,
  onSubmitAudio,
  onClearFeedback,
}: VoiceCaptureSheetProps) {
  const [mode, setMode] = useState<CommandInputMode>(initialMode);
  const [textValue, setTextValue] = useState('');
  const [pendingAudio, setPendingAudio] = useState<RecordedAudio | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const prevOpenRef = useRef(false);

  const handleAutoStop = useCallback(
    (audio: RecordedAudio): void => {
      setPendingAudio(audio);
      onSubmitAudio(audio);
    },
    [onSubmitAudio],
  );

  const recorder = useVoiceRecorder({ onAutoStop: handleAutoStop });
  const { start: startRecorder, cancel: cancelRecorder, clearRecording } = recorder;
  const startRecorderRef = useRef(startRecorder);
  const cancelRecorderRef = useRef(cancelRecorder);
  const cooldownRef = useRef(cooldownRemainingSecs);

  useEffect(() => {
    startRecorderRef.current = startRecorder;
    cancelRecorderRef.current = cancelRecorder;
    cooldownRef.current = cooldownRemainingSecs;
  }, [startRecorder, cancelRecorder, cooldownRemainingSecs]);

  // Reset mode & auto-focus / auto-start ONLY on closed -> open transition
  // (never when recorder.status changes during cancel/tab-switch)
  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;

    if (!open) {
      if (wasOpen) {
        cancelRecorderRef.current();
        setPendingAudio(null);
      }
      return;
    }

    if (!wasOpen) {
      setMode(initialMode);
      if (initialMode === 'voice' && cooldownRef.current <= 0) {
        void startRecorderRef.current();
      } else if (initialMode === 'text') {
        window.setTimeout(() => {
          textareaRef.current?.focus();
        }, 40);
      }
    }
  }, [open, initialMode]);

  // Focus textarea when switching to text mode
  useEffect(() => {
    if (open && mode === 'text') {
      window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 40);
    }
  }, [open, mode]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelRecorder();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, cancelRecorder, onClose]);

  if (!open) return null;

  const isCooldown = cooldownRemainingSecs > 0;
  const isRecording = recorder.status === 'recording';
  const isRequesting = recorder.status === 'requesting';
  const activeAudio = pendingAudio ?? recorder.recordedAudio;

  const handleSwitchMode = (nextMode: CommandInputMode): void => {
    if (nextMode === mode) return;
    onClearFeedback();
    if (nextMode === 'text') {
      if (isRecording || isRequesting) {
        cancelRecorder();
      }
    } else {
      setPendingAudio(null);
      clearRecording();
    }
    setMode(nextMode);
  };

  const handleStopAndReview = async (): Promise<void> => {
    if (isParsing) return;
    onClearFeedback();
    const audio = await recorder.stop();
    if (audio !== null) {
      setPendingAudio(audio);
      onSubmitAudio(audio);
    }
  };

  const handleRetryAudio = (): void => {
    if (activeAudio === null || isParsing || isCooldown) return;
    onClearFeedback();
    onSubmitAudio(activeAudio);
  };

  const handleStartFreshRecording = (): void => {
    if (isParsing || isCooldown) return;
    onClearFeedback();
    setPendingAudio(null);
    void startRecorder();
  };

  const handleSubmitTextClick = (): void => {
    const trimmed = textValue.trim();
    if (trimmed.length === 0 || isParsing || isCooldown) return;
    onClearFeedback();
    onSubmitText(trimmed);
  };

  const handleTextareaKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>): void => {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      handleSubmitTextClick();
    }
  };

  const handleClose = (): void => {
    cancelRecorder();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-command-title"
      onClick={handleClose}
    >
      <div
        className="flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-[8px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] md:w-[520px] md:max-w-full md:rounded-[8px]"
        style={{ boxShadow: 'var(--shadow-modal)' }}
        onClick={(event) => {
          event.stopPropagation();
        }}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            {isRecording ? (
              <span
                aria-hidden="true"
                className="rec-dot-pulse h-[6px] w-[6px] shrink-0 rounded-full bg-[var(--accent)]"
              />
            ) : (
              <Mic size={16} strokeWidth={1.75} className="shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
            )}
            <h2
              id="voice-command-title"
              className="truncate text-[14px] leading-[20px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]"
            >
              {mode === 'voice' ? 'Voice command' : 'Text command'}
            </h2>
            {contextHint !== undefined ? (
              <span className="hidden truncate rounded-full bg-[var(--bg-recessed)] px-2 py-0.5 text-[11px] leading-[16px] font-medium text-[var(--text-secondary)] sm:inline">
                {contextHint}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close command sheet"
            className="flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:h-9 md:w-9"
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Mode toggle */}
        <div className="shrink-0 px-4 pt-3">
          <div
            role="tablist"
            aria-label="Command input mode"
            className="grid grid-cols-2 gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'voice'}
              onClick={() => {
                handleSwitchMode('voice');
              }}
              className={[
                'min-h-[44px] cursor-pointer rounded-[6px] text-[13px] leading-[18px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[34px]',
                mode === 'voice'
                  ? 'bg-[var(--bg-panel)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              ].join(' ')}
            >
              Voice
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'text'}
              onClick={() => {
                handleSwitchMode('text');
              }}
              className={[
                'min-h-[44px] cursor-pointer rounded-[6px] text-[13px] leading-[18px] font-medium transition-colors duration-[120ms] ease-[var(--ease-crisp)] md:min-h-[34px]',
                mode === 'text'
                  ? 'bg-[var(--bg-panel)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              ].join(' ')}
            >
              Type or paste
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          {isCooldown ? (
            <div
              role="status"
              className="mb-4 flex items-center gap-2 rounded-[6px] border border-[var(--border-hairline)] px-3 py-2 text-[13px] leading-[18px]"
              style={{
                backgroundColor: 'var(--status-slipping-soft)',
                color: 'var(--status-slipping-text)',
              }}
            >
              <AlertCircle size={15} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
              <span className="tnum">
                AI quota cooling down — try in {String(cooldownRemainingSecs)}s
              </span>
            </div>
          ) : null}

          {mode === 'voice' ? (
            <div className="flex flex-col items-center gap-4 py-3">
              {/* 5 crisp 4px waveform bars (no glow, no shadow) */}
              <div
                aria-hidden="true"
                className="flex h-[48px] items-center justify-center gap-2"
              >
                {recorder.levels.map((lvl, idx) => {
                  const pct = isRecording ? Math.round(lvl * 100) : 26;
                  return (
                    <span
                      key={idx}
                      className="w-[4px] rounded-full transition-all duration-[120ms] ease-[var(--ease-crisp)]"
                      style={{
                        height: `${String(Math.max(18, pct))}%`,
                        backgroundColor: isRecording ? 'var(--accent)' : 'var(--border-focus)',
                      }}
                    />
                  );
                })}
              </div>

              <p className="tnum text-[24px] leading-[32px] font-medium tracking-[-0.02em] text-[var(--text-primary)]">
                {formatTimerClock(Math.floor(activeAudio !== null && !isRecording ? activeAudio.durationSecs : recorder.elapsedSecs))}{' '}
                <span className="text-[14px] text-[var(--text-muted)]">
                  / {formatTimerClock(MAX_RECORDING_SECS)}
                </span>
              </p>

              <p className="text-center text-[13px] leading-[18px] text-[var(--text-secondary)]">
                {isParsing
                  ? isSlowParse
                    ? 'Waking up the AI…'
                    : 'Understanding command…'
                  : isRecording
                    ? 'Listening — speak in English, Hindi, Hinglish, or Marathi.'
                    : isRequesting
                      ? 'Requesting microphone access…'
                      : activeAudio !== null
                        ? 'Recording saved. Review or retry below.'
                        : 'Tap Record to capture a single or bulk command.'}
              </p>

              {recorder.errorMessage !== null ? (
                <div
                  role="alert"
                  className="flex w-full items-start gap-2 rounded-[6px] border border-[var(--border-hairline)] p-3 text-[13px] leading-[18px]"
                  style={{
                    backgroundColor: 'var(--status-ignored-soft)',
                    color: 'var(--status-ignored-text)',
                  }}
                >
                  <AlertCircle size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <p className="m-0">{recorder.errorMessage}</p>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <label
                htmlFor="ai-command-textarea"
                className="text-[13px] leading-[18px] font-medium text-[var(--text-secondary)]"
              >
                Type or paste one or many commands
              </label>
              <textarea
                ref={textareaRef}
                id="ai-command-textarea"
                name="ai_command_text"
                rows={5}
                value={textValue}
                onChange={(event) => {
                  setTextValue(event.target.value);
                  if (parseError !== null || emptyResultTranscript !== null) {
                    onClearFeedback();
                  }
                }}
                onKeyDown={handleTextareaKeyDown}
                placeholder="Add finish CNN notes to Academics today high priority, move Chem lab to Thursday 2 PM, remove Wipro mock 2"
                className="w-full resize-none rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-3 text-[14px] leading-[20px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-focus)] focus:outline-none"
              />
              <p className="text-[12px] leading-[16px] text-[var(--text-muted)]">
                Supports bulk timetables, syllabus lists, Hinglish, and mixed add/edit/remove.
                Press Ctrl/Cmd+Enter to review.
              </p>

              {isParsing ? (
                <p
                  role="status"
                  className="pt-1 text-[13px] leading-[18px] text-[var(--accent-text)]"
                >
                  {isSlowParse ? 'Waking up the AI…' : 'Understanding command…'}
                </p>
              ) : null}
            </div>
          )}

          {parseError !== null ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-[6px] border border-[var(--border-hairline)] p-3 text-[13px] leading-[18px]"
              style={{
                backgroundColor: 'var(--status-ignored-soft)',
                color: 'var(--status-ignored-text)',
              }}
            >
              <AlertCircle size={15} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 break-words">{parseError}</span>
            </div>
          ) : null}

          {emptyResultTranscript !== null ? (
            <div
              role="status"
              className="mt-4 flex flex-col gap-1 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] p-3 text-[13px] leading-[18px] text-[var(--text-secondary)]"
            >
              <p className="m-0 font-medium text-[var(--text-primary)]">
                No actionable changes found
              </p>
              {emptyResultTranscript.length > 0 ? (
                <p className="m-0 text-[12px] text-[var(--text-muted)]">
                  Heard: &ldquo;{emptyResultTranscript}&rdquo;
                </p>
              ) : null}
              {emptyResultWarnings.map((w, i) => (
                <p key={i} className="m-0 text-[12px]" style={{ color: 'var(--status-slipping-text)' }}>
                  {w}
                </p>
              ))}
            </div>
          ) : null}
        </div>

        {/* Sticky footer with safe-area bottom */}
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 pt-3"
          style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:min-h-[36px]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                handleSwitchMode(mode === 'voice' ? 'text' : 'voice');
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-recessed)] hover:text-[var(--text-primary)] md:min-h-[36px]"
            >
              {mode === 'voice' ? 'Switch to text' : 'Switch to voice'}
            </button>
          </div>

          {mode === 'voice' ? (
            isRecording ? (
              <button
                type="button"
                disabled={isParsing}
                onClick={() => {
                  void handleStopAndReview();
                }}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] disabled:opacity-50 md:min-h-[36px]"
              >
                <Square size={13} strokeWidth={2} aria-hidden="true" />
                <span>Stop &amp; review</span>
              </button>
            ) : activeAudio !== null && !isParsing ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isCooldown}
                  onClick={handleStartFreshRecording}
                  className="hover-surface-border-focus inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-recessed)] px-3 text-[13px] leading-[18px] font-medium text-[var(--text-primary)] disabled:opacity-50 md:min-h-[36px]"
                >
                  <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>Re-record</span>
                </button>
                <button
                  type="button"
                  disabled={isCooldown}
                  onClick={handleRetryAudio}
                  className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] disabled:opacity-50 md:min-h-[36px]"
                >
                  Retry
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isParsing || isRequesting || isCooldown}
                onClick={handleStartFreshRecording}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] disabled:opacity-50 md:min-h-[36px]"
              >
                <Mic size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>{isParsing ? 'Reviewing…' : 'Start recording'}</span>
              </button>
            )
          ) : (
            <button
              type="button"
              disabled={textValue.trim().length === 0 || isParsing || isCooldown}
              onClick={handleSubmitTextClick}
              className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[6px] bg-[var(--accent-button)] px-4 text-[13px] leading-[18px] font-medium text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] disabled:opacity-50 md:min-h-[36px]"
            >
              <span>{isParsing ? 'Reviewing…' : 'Review changes'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
