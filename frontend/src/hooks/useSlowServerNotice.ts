import { useEffect, useState } from 'react';
import { subscribeSlowRequests } from '../api/client';

export function useSlowServerNotice(): boolean {
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    return subscribeSlowRequests(setIsSlow);
  }, []);

  return isSlow;
}
