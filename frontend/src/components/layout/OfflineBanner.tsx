import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { subscribeServerReachability } from '../../api/client';

export function OfflineBanner() {
  const [browserOffline, setBrowserOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [serverUnreachable, setServerUnreachable] = useState(false);

  useEffect(() => {
    const handleOnline = (): void => {
      setBrowserOffline(false);
    };
    const handleOffline = (): void => {
      setBrowserOffline(true);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const unsubReachability = subscribeServerReachability(setServerUnreachable);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubReachability();
    };
  }, []);

  if (!browserOffline && !serverUnreachable) return null;

  const message = browserOffline
    ? 'You are offline — changes will not sync until reconnected.'
    : 'Server unreachable — retrying when connection returns.';

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-2 border-b border-[var(--border-hairline)] px-4 py-2 text-[12px] leading-[16px] font-medium"
      style={{
        backgroundColor: 'var(--status-slipping-soft)',
        color: 'var(--status-slipping-text)',
      }}
    >
      <WifiOff size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
      <span>{message}</span>
    </div>
  );
}
