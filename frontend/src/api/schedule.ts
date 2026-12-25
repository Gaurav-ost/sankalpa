import type { BlockType, ScheduleBlock, ScheduleBlockOccurrence } from '../types/api';
import { apiGet, apiPatch, apiPost } from './client';

export interface ScheduleBlockFilters {
  readonly domain_id?: string | undefined;
  readonly block_type?: BlockType | undefined;
  readonly archived?: boolean | undefined;
}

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

export interface ScheduleBlockUpdateInput {
  readonly domain_id?: string | undefined;
  readonly title?: string | undefined;
  readonly block_type?: BlockType | undefined;
  readonly is_recurring?: boolean | undefined;
  readonly day_of_week?: number | null | undefined;
  readonly specific_date?: string | null | undefined;
  readonly start_time?: string | undefined;
  readonly end_time?: string | undefined;
  readonly location_or_link?: string | null | undefined;
  readonly reminder_mins_before?: number | null | undefined;
}

export function fetchScheduleBlocks(
  filters?: ScheduleBlockFilters,
  signal?: AbortSignal,
): Promise<ScheduleBlock[]> {
  const params = new URLSearchParams();
  if (filters?.domain_id !== undefined) params.set('domain_id', filters.domain_id);
  if (filters?.block_type !== undefined) params.set('block_type', filters.block_type);
  params.set('archived', String(filters?.archived ?? false));
  return apiGet<ScheduleBlock[]>(`/api/schedule-blocks?${params.toString()}`, { signal });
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

export function updateScheduleBlock(
  blockId: string,
  input: ScheduleBlockUpdateInput,
): Promise<ScheduleBlock> {
  return apiPatch<ScheduleBlock>(`/api/schedule-blocks/${encodeURIComponent(blockId)}`, input);
}

export function archiveScheduleBlock(blockId: string): Promise<ScheduleBlock> {
  return apiPost<ScheduleBlock>(`/api/schedule-blocks/${encodeURIComponent(blockId)}/archive`);
}

export function restoreScheduleBlock(blockId: string): Promise<ScheduleBlock> {
  return apiPost<ScheduleBlock>(`/api/schedule-blocks/${encodeURIComponent(blockId)}/restore`);
}
