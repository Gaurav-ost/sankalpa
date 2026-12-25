import { Mic } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { hapticLight, hapticMedium } from '../../mobile/haptics';

interface FloatingMicButtonProps {
  readonly cooldownRemainingSecs: number;
  readonly onTapVoice: () => void;
  readonly onLongPressText: () => void;
}

const LONG_PRESS_MS = 500;
const MOVE_CANCEL_PX = 12;
const CLICK_DEDUPE_MS = 450;

export function FloatingMicButton({
  cooldownRemainingSecs,
  onTapVoice,
  onLongPressText,
}: FloatingMicButtonProps) {
  const timerRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const startPosRef = useRef<{ readonly x: number; readonly y: number } | null>(null);
  const longPressedRef = useRef(false);
  const cancelledRef = useRef(false);
  const handledByPointerUntilRef = useRef(0);

  const clearTimer = useCallback((): void => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const fireTap = useCallback((): void => {
    hapticLight();
    if (cooldownRemainingSecs > 0) {
      onLongPressText();
      return;
    }
    onTapVoice();
  }, [cooldownRemainingSecs, onLongPressText, onTapVoice]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    clearTimer();
    activePointerIdRef.current = event.pointerId;
    startPosRef.current = { x: event.clientX, y: event.clientY };
    longPressedRef.current = false;
    cancelledRef.current = false;

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      if (cancelledRef.current || activePointerIdRef.current === null) return;
      longPressedRef.current = true;
      handledByPointerUntilRef.current = Date.now() + CLICK_DEDUPE_MS;
      hapticMedium();
      onLongPressText();
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (activePointerIdRef.current !== event.pointerId || startPosRef.current === null) return;
    const dx = event.clientX - startPosRef.current.x;
    const dy = event.clientY - startPosRef.current.y;
    if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
      cancelledRef.current = true;
      clearTimer();
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (activePointerIdRef.current !== event.pointerId) return;
    clearTimer();
    const shouldTap = !longPressedRef.current && !cancelledRef.current;
    activePointerIdRef.current = null;
    startPosRef.current = null;
    handledByPointerUntilRef.current = Date.now() + CLICK_DEDUPE_MS;
    if (shouldTap) {
      fireTap();
    }
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== event.pointerId) {
      return;
    }
    clearTimer();
    cancelledRef.current = true;
    activePointerIdRef.current = null;
    startPosRef.current = null;
  };

  const handlePointerLeave = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    // Only cancel mouse holds when cursor leaves; touch pointerleave can fire spuriously on Android WebView
    if (event.pointerType !== 'mouse') return;
    if (activePointerIdRef.current !== event.pointerId) return;
    clearTimer();
    cancelledRef.current = true;
    activePointerIdRef.current = null;
    startPosRef.current = null;
  };

  const handleClick = (): void => {
    // Deduplicate synthetic click fired after pointerup / long-press while preserving keyboard & direct .click()
    if (Date.now() < handledByPointerUntilRef.current) {
      handledByPointerUntilRef.current = 0;
      longPressedRef.current = false;
      return;
    }
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    fireTap();
  };

  return (
    <button
      type="button"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerLeave}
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
      className="tactile-press fixed z-30 flex h-[48px] w-[48px] cursor-pointer touch-none select-none items-center justify-center rounded-full bg-[var(--accent-button)] text-[var(--accent-on-primary)] hover:bg-[var(--accent-button-hover)] disabled:opacity-50 md:hidden"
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
