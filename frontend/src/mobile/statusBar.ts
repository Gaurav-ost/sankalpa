import { StatusBar, Style } from '@capacitor/status-bar';
import type { ResolvedTheme } from '../lib/constants';
import { isNative } from '../lib/platform';

const DARK_BG = '#0D0E10';
const LIGHT_BG = '#F7F6F3';

export async function syncStatusBarTheme(resolvedTheme: ResolvedTheme): Promise<void> {
  if (!isNative) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    if (resolvedTheme === 'dark') {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: DARK_BG });
    } else {
      await StatusBar.setStyle({ style: Style.Light });
      await StatusBar.setBackgroundColor({ color: LIGHT_BG });
    }
  } catch {
    /* ignore status bar failures on unsupported WebViews */
  }
}
