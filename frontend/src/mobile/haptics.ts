import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { isNative } from '../lib/platform';

export function hapticLight(): void {
  if (!isNative) return;
  void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {
    /* ignore haptic failures */
  });
}

export function hapticMedium(): void {
  if (!isNative) return;
  void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {
    /* ignore haptic failures */
  });
}

export function hapticSuccess(): void {
  if (!isNative) return;
  void Haptics.notification({ type: NotificationType.Success }).catch(() => {
    /* ignore haptic failures */
  });
}

export function hapticWarning(): void {
  if (!isNative) return;
  void Haptics.notification({ type: NotificationType.Warning }).catch(() => {
    /* ignore haptic failures */
  });
}
