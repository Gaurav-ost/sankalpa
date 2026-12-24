import type { Domain } from '../types/api';
import { apiGet, apiPost } from './client';

export interface DomainCreateInput {
  readonly name: string;
  readonly icon: string;
  readonly color_token: string;
  readonly has_pipeline: boolean;
}

export function fetchDomains(archived = false, signal?: AbortSignal): Promise<Domain[]> {
  return apiGet<Domain[]>(`/api/domains?archived=${String(archived)}`, { signal });
}

export function createDomain(input: DomainCreateInput): Promise<Domain> {
  return apiPost<Domain>('/api/domains', input);
}
