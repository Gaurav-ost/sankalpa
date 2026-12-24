import type { Tracker } from '../types/api';
import { apiGet } from './client';

export function fetchDomainTrackers(
  domainId: string,
  archived = false,
  signal?: AbortSignal,
): Promise<Tracker[]> {
  return apiGet<Tracker[]>(
    `/api/domains/${encodeURIComponent(domainId)}/trackers?archived=${String(archived)}`,
    { signal },
  );
}
