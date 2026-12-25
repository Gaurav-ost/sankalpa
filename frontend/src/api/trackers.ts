import type { MetricType, TargetPeriod, Tracker, TrackerEntry } from '../types/api';
import { apiGet, apiPatch, apiPost } from './client';

export interface TrackerCreateInput {
  readonly name: string;
  readonly metric_type: MetricType;
  readonly unit?: string | null | undefined;
  readonly target_value?: number | null | undefined;
  readonly target_period: TargetPeriod;
}

export interface TrackerUpdateInput {
  readonly domain_id?: string | undefined;
  readonly name?: string | undefined;
  readonly metric_type?: MetricType | undefined;
  readonly unit?: string | null | undefined;
  readonly target_value?: number | null | undefined;
  readonly target_period?: TargetPeriod | undefined;
}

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

export function createTracker(domainId: string, input: TrackerCreateInput): Promise<Tracker> {
  return apiPost<Tracker>(
    `/api/domains/${encodeURIComponent(domainId)}/trackers`,
    input,
  );
}

export function updateTracker(trackerId: string, input: TrackerUpdateInput): Promise<Tracker> {
  return apiPatch<Tracker>(`/api/trackers/${encodeURIComponent(trackerId)}`, input);
}

export function archiveTracker(trackerId: string): Promise<Tracker> {
  return apiPost<Tracker>(`/api/trackers/${encodeURIComponent(trackerId)}/archive`);
}

export function restoreTracker(trackerId: string): Promise<Tracker> {
  return apiPost<Tracker>(`/api/trackers/${encodeURIComponent(trackerId)}/restore`);
}

export function fetchTrackerEntries(
  trackerId: string,
  limit = 60,
  signal?: AbortSignal,
): Promise<TrackerEntry[]> {
  return apiGet<TrackerEntry[]>(
    `/api/trackers/${encodeURIComponent(trackerId)}/entries?limit=${String(limit)}`,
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
