import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react';

const SWIPE_THRESHOLD_PX = 64;
const MAX_OFFSET_PX = 104;
const DIRECTION_LOCK_PX = 8;
const LONG_PRESS_MS = 500;

export interface UseSwipeOptions {
  readonly enabled: boolean;
  readonly onSwipeRight?: (() => void) | undefined;
  readonly onSwipeLeft?: (() => void) | undefined;
  readonly onLongPress?: (() => void) | undefined;
}

export interface UseSwipeReturn {
  readonly offsetX: number;
  readonly isDragging: boolean;
  readonly activeDirection: 'right' | 'left' | null;
  readonly thresholdReached: boolean;
  readonly handlers: {
    readonly onTouchStart: (event: TouchEvent<HTMLElement>) => void;
    readonly onTouchMove: (event: TouchEvent<HTMLElement>) => void;
    readonly onTouchEnd: () => void;
    readonly onTouchCancel: () => void;
  };
}

function triggerLightHaptic(): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    navigator.vibrate(10);
  }
}

export function useSwipe({
  enabled,
  onSwipeRight,
  onSwipeLeft,
  onLongPress,
}: UseSwipeOptions): UseSwipeReturn {
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const lockRef = useRef<'none' | 'horizontal' | 'vertical'>('none');
  const currentOffsetRef = useRef(0);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

  const clearLongPress = useCallback((): void => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearLongPress, [clearLongPress]);

  const onTouchStart = useCallback(
    (event: TouchEvent<HTMLElement>): void => {
      if (!enabled) return;
      const touch = event.touches[0];
      if (touch === undefined) return;
      startXRef.current = touch.clientX;
      startYRef.current = touch.clientY;
      lockRef.current = 'none';
      currentOffsetRef.current = 0;
      longPressFiredRef.current = false;

      if (onLongPress !== undefined) {
        clearLongPress();
        longPressTimerRef.current = window.setTimeout(() => {
          longPressFiredRef.current = true;
          triggerLightHaptic();
          onLongPress();
        }, LONG_PRESS_MS);
      }
    },
    [enabled, onLongPress, clearLongPress],
  );

  const onTouchMove = useCallback(
    (event: TouchEvent<HTMLElement>): void => {
      if (!enabled) return;
      const touch = event.touches[0];
      if (touch === undefined) return;

      const dx = touch.clientX - startXRef.current;
      const dy = touch.clientY - startYRef.current;

      if (Math.abs(dx) > DIRECTION_LOCK_PX || Math.abs(dy) > DIRECTION_LOCK_PX) {
        clearLongPress();
      }

      if (longPressFiredRef.current) return;
      if (onSwipeRight === undefined && onSwipeLeft === undefined) return;

      if (lockRef.current === 'none') {
        if (Math.abs(dx) < DIRECTION_LOCK_PX && Math.abs(dy) < DIRECTION_LOCK_PX) {
          return;
        }
        lockRef.current = Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical';
      }

      if (lockRef.current !== 'horizontal') return;

      const clamped = Math.max(-MAX_OFFSET_PX, Math.min(MAX_OFFSET_PX, dx));
      currentOffsetRef.current = clamped;
      setIsDragging(true);
      setOffsetX(clamped);
    },
    [enabled, clearLongPress, onSwipeRight, onSwipeLeft],
  );

  const finishGesture = useCallback((): void => {
    clearLongPress();
    const finalOffset = currentOffsetRef.current;
    const wasHorizontal = lockRef.current === 'horizontal';
    lockRef.current = 'none';
    currentOffsetRef.current = 0;
    setIsDragging(false);
    setOffsetX(0);

    if (!enabled || longPressFiredRef.current || !wasHorizontal) return;

    if (finalOffset >= SWIPE_THRESHOLD_PX && onSwipeRight !== undefined) {
      triggerLightHaptic();
      onSwipeRight();
    } else if (finalOffset <= -SWIPE_THRESHOLD_PX && onSwipeLeft !== undefined) {
      triggerLightHaptic();
      onSwipeLeft();
    }
  }, [enabled, clearLongPress, onSwipeRight, onSwipeLeft]);

  const activeDirection: 'right' | 'left' | null =
    offsetX > 4 ? 'right' : offsetX < -4 ? 'left' : null;
  const thresholdReached = Math.abs(offsetX) >= SWIPE_THRESHOLD_PX;

  return {
    offsetX,
    isDragging,
    activeDirection,
    thresholdReached,
    handlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd: finishGesture,
      onTouchCancel: finishGesture,
    },
  };
}
