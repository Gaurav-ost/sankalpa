import type { DailyCheckin } from '../types/api';
import { apiGet, apiPut } from './client';

export interface DailyCheckinUpsertInput {
  readonly energy_score: number | null;
  readonly summary_note: string | null;
  readonly social_win: string | null;
}

export function fetchTodayCheckin(signal?: AbortSignal): Promise<DailyCheckin | null> {
  return apiGet<DailyCheckin | null>('/api/checkins/today', { signal });
}

export function upsertCheckin(
  dateStr: string,
  input: DailyCheckinUpsertInput,
): Promise<DailyCheckin> {
  return apiPut<DailyCheckin>(`/api/checkins/${encodeURIComponent(dateStr)}`, input);
}
