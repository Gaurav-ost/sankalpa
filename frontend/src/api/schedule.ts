import type { BlockType, ScheduleBlock, ScheduleBlockOccurrence } from '../types/api';
import { apiGet, apiPost } from './client';

export interface ScheduleBlockCreateInput {
  readonly domain_id: string;
  readonly title: string;
  readonly block_type: BlockType;
  readonly is_recurring: boolean;
  readonly day_of_week: number | null;
  readonly specific_date: string | null;
  readonly start_time: string;
  readonly end_time: string;
  readonly location_or_link?: string | null | undefined;
  readonly reminder_mins_before?: number | null | undefined;
}

export function fetchUpcomingBlocks(
  days = 1,
  signal?: AbortSignal,
): Promise<ScheduleBlockOccurrence[]> {
  return apiGet<ScheduleBlockOccurrence[]>(
    `/api/schedule-blocks/upcoming?days=${String(days)}`,
    { signal },
  );
}

export function createScheduleBlock(input: ScheduleBlockCreateInput): Promise<ScheduleBlock> {
  return apiPost<ScheduleBlock>('/api/schedule-blocks', input);
}
