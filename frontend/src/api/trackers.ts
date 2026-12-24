import type { Tracker, TrackerEntry } from '../types/api';
import { apiGet, apiPost } from './client';

export interface TrackerEntryCreateInput {
  readonly value_num: number;
  readonly note?: string | null | undefined;
  readonly logged_at?: string | undefined;
}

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

export function createTrackerEntry(
  trackerId: string,
  input: TrackerEntryCreateInput,
): Promise<TrackerEntry> {
  return apiPost<TrackerEntry>(
    `/api/trackers/${encodeURIComponent(trackerId)}/entries`,
    input,
  );
}
