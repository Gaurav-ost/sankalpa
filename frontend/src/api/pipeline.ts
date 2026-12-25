import type { PipelineItem, PipelineItemType, PipelineStage } from '../types/api';
import { apiGet, apiPatch, apiPost } from './client';

export interface PipelineFilters {
  readonly domain_id?: string | undefined;
  readonly stage?: PipelineStage | undefined;
  readonly item_type?: PipelineItemType | undefined;
  readonly archived?: boolean | undefined;
}

export interface PipelineItemCreateInput {
  readonly domain_id: string;
  readonly item_type: PipelineItemType;
  readonly organization: string;
  readonly title: string;
  readonly stage: PipelineStage;
  readonly deadline?: string | null | undefined;
  readonly url?: string | null | undefined;
  readonly score_or_notes?: string | null | undefined;
}

export interface PipelineItemUpdateInput {
  readonly domain_id?: string | undefined;
  readonly item_type?: PipelineItemType | undefined;
  readonly organization?: string | undefined;
  readonly title?: string | undefined;
  readonly stage?: PipelineStage | undefined;
  readonly deadline?: string | null | undefined;
  readonly url?: string | null | undefined;
  readonly score_or_notes?: string | null | undefined;
}

export function fetchPipelineItems(
  filters?: PipelineFilters,
  signal?: AbortSignal,
): Promise<PipelineItem[]> {
  const params = new URLSearchParams();
  if (filters?.domain_id !== undefined) params.set('domain_id', filters.domain_id);
  if (filters?.stage !== undefined) params.set('stage', filters.stage);
  if (filters?.item_type !== undefined) params.set('item_type', filters.item_type);
  params.set('archived', String(filters?.archived ?? false));
  return apiGet<PipelineItem[]>(`/api/pipeline-items?${params.toString()}`, { signal });
}

export function createPipelineItem(input: PipelineItemCreateInput): Promise<PipelineItem> {
  return apiPost<PipelineItem>('/api/pipeline-items', input);
}

export function updatePipelineItem(
  itemId: string,
  input: PipelineItemUpdateInput,
): Promise<PipelineItem> {
  return apiPatch<PipelineItem>(`/api/pipeline-items/${encodeURIComponent(itemId)}`, input);
}

export function archivePipelineItem(itemId: string): Promise<PipelineItem> {
  return apiPost<PipelineItem>(`/api/pipeline-items/${encodeURIComponent(itemId)}/archive`);
}

export function restorePipelineItem(itemId: string): Promise<PipelineItem> {
  return apiPost<PipelineItem>(`/api/pipeline-items/${encodeURIComponent(itemId)}/restore`);
}
