import type { SessionSource, TimeSession } from '../types/api';
import { apiGet, apiPost } from './client';

export interface TimeSessionFilters {
  readonly domain_id?: string | undefined;
  readonly from?: string | undefined;
  readonly to?: string | undefined;
  readonly limit?: number | undefined;
}

export interface TimeSessionCreateInput {
  readonly domain_id: string;
  readonly task_id?: string | null | undefined;
  readonly title: string;
  readonly started_at: string;
  readonly ended_at?: string | null | undefined;
  readonly duration_mins: number;
  readonly source: SessionSource;
  readonly notes?: string | null | undefined;
}

export function fetchTimeSessions(
  filters?: TimeSessionFilters,
  signal?: AbortSignal,
): Promise<TimeSession[]> {
  const params = new URLSearchParams();
  if (filters?.domain_id !== undefined) params.set('domain_id', filters.domain_id);
  if (filters?.from !== undefined) params.set('from', filters.from);
  if (filters?.to !== undefined) params.set('to', filters.to);
  if (filters?.limit !== undefined) params.set('limit', String(filters.limit));
  const query = params.toString();
  return apiGet<TimeSession[]>(query.length > 0 ? `/api/time-sessions?${query}` : '/api/time-sessions', {
    signal,
  });
}

export function createTimeSession(input: TimeSessionCreateInput): Promise<TimeSession> {
  return apiPost<TimeSession>('/api/time-sessions', input);
}

export function archiveTimeSession(sessionId: string): Promise<TimeSession> {
  return apiPost<TimeSession>(`/api/time-sessions/${encodeURIComponent(sessionId)}/archive`);
}

export function restoreTimeSession(sessionId: string): Promise<TimeSession> {
  return apiPost<TimeSession>(`/api/time-sessions/${encodeURIComponent(sessionId)}/restore`);
}
