import { useEffect, useState } from 'react';

const DESKTOP_MEDIA = '(min-width: 768px)';

export function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia(DESKTOP_MEDIA).matches;
  });

  useEffect(() => {
    const mql = window.matchMedia(DESKTOP_MEDIA);
    const handleChange = (event: MediaQueryListEvent): void => {
      setIsDesktop(event.matches);
    };
    setIsDesktop(mql.matches);
    mql.addEventListener('change', handleChange);
    return () => {
      mql.removeEventListener('change', handleChange);
    };
  }, []);

  return isDesktop;
}
