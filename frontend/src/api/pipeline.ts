import type { PipelineItem, PipelineItemType, PipelineStage } from '../types/api';
import { apiPost } from './client';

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

export function createPipelineItem(input: PipelineItemCreateInput): Promise<PipelineItem> {
  return apiPost<PipelineItem>('/api/pipeline-items', input);
}
