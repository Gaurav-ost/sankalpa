import { App as CapApp } from '@capacitor/app';
import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { isAndroid } from '../lib/platform';

const ROOT_ROUTES = new Set(['/', '/pulse', '/today', '/domains', '/schedule']);

export function useAndroidBackButton(): void {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!isAndroid) return;

    let active = true;
    let handle: { remove: () => Promise<void> } | null = null;

    const register = async (): Promise<void> => {
      try {
        const listener = await CapApp.addListener('backButton', ({ canGoBack }) => {
          // 1. Close topmost open modal/drawer/dialog via Escape first
          if (document.querySelector('[role="dialog"]') !== null) {
            window.dispatchEvent(
              new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
            );
            return;
          }

          // 2. Navigate back inside the SPA history stack
          const stateIdx =
            typeof window.history.state === 'object' &&
            window.history.state !== null &&
            'idx' in window.history.state &&
            typeof (window.history.state as { idx?: unknown }).idx === 'number'
              ? (window.history.state as { idx: number }).idx
              : 0;

          if (stateIdx > 0 || (canGoBack && !ROOT_ROUTES.has(pathnameRef.current))) {
            void navigate(-1);
            return;
          }

          // 3. Return to Pulse if on Settings/Trash with empty history, else exit
          if (!ROOT_ROUTES.has(pathnameRef.current)) {
            void navigate('/pulse', { replace: true });
            return;
          }

          void CapApp.exitApp();
        });

        if (active) {
          handle = listener;
        } else {
          void listener.remove();
        }
      } catch {
        /* ignore listener registration errors */
      }
    };

    void register();

    return () => {
      active = false;
      if (handle !== null) {
        void handle.remove();
      }
    };
  }, [navigate]);
}
