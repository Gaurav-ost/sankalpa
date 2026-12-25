import { Mic } from 'lucide-react';
import { useCallback, useEffect, useRef } from 'react';

interface FloatingMicButtonProps {
  readonly cooldownRemainingSecs: number;
  readonly onTapVoice: () => void;
  readonly onLongPressText: () => void;
}

const LONG_PRESS_MS = 500;

export function FloatingMicButton({
  cooldownRemainingSecs,
  onTapVoice,
  onLongPressText,
}: FloatingMicButtonProps) {
  const timerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);

  const clearTimer = useCallback((): void => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const handlePointerDown = (): void => {
    longPressedRef.current = false;
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      onLongPressText();
    }, LONG_PRESS_MS);
  };

  const handlePointerEnd = (): void => {
    clearTimer();
  };

  const handleClick = (): void => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    if (cooldownRemainingSecs > 0) {
      onLongPressText();
      return;
    }
    onTapVoice();
  };

  return (
    <button
      type="button"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onPointerLeave={handlePointerEnd}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
      onClick={handleClick}
      aria-label={
        cooldownRemainingSecs > 0
          ? `Voice command cooling down (${String(cooldownRemainingSecs)} seconds)`
          : 'Voice command (hold for text)'
      }
      title="Tap for voice, hold for text"
      className="fixed z-30 flex h-[48px] w-[48px] cursor-pointer touch-manipulation items-center justify-center rounded-full bg-[var(--accent-button)] text-[var(--accent-on-primary)] transition-colors duration-[120ms] ease-[var(--ease-crisp)] hover:bg-[var(--accent-button-hover)] disabled:opacity-50 md:hidden"
      style={{
        right: '16px',
        bottom: 'calc(16px + env(safe-area-inset-bottom, 0px) + 56px)',
        boxShadow: 'var(--shadow-toast)',
        opacity: cooldownRemainingSecs > 0 ? 0.55 : 1,
      }}
    >
      <Mic size={20} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}
