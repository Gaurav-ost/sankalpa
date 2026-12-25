import type { Domain } from '../types/api';
import { apiGet, apiPatch, apiPost } from './client';

export interface DomainCreateInput {
  readonly name: string;
  readonly icon: string;
  readonly color_token: string;
  readonly has_pipeline: boolean;
}

export interface DomainUpdateInput {
  readonly name?: string | undefined;
  readonly icon?: string | undefined;
  readonly color_token?: string | undefined;
  readonly has_pipeline?: boolean | undefined;
  readonly sort_order?: number | undefined;
}

export function fetchDomains(archived = false, signal?: AbortSignal): Promise<Domain[]> {
  return apiGet<Domain[]>(`/api/domains?archived=${String(archived)}`, { signal });
}

export function fetchDomain(domainId: string, signal?: AbortSignal): Promise<Domain> {
  return apiGet<Domain>(`/api/domains/${encodeURIComponent(domainId)}`, { signal });
}

export function createDomain(input: DomainCreateInput): Promise<Domain> {
  return apiPost<Domain>('/api/domains', input);
}

export function updateDomain(domainId: string, input: DomainUpdateInput): Promise<Domain> {
  return apiPatch<Domain>(`/api/domains/${encodeURIComponent(domainId)}`, input);
}

export function archiveDomain(domainId: string): Promise<Domain> {
  return apiPost<Domain>(`/api/domains/${encodeURIComponent(domainId)}/archive`);
}

export function restoreDomain(domainId: string): Promise<Domain> {
  return apiPost<Domain>(`/api/domains/${encodeURIComponent(domainId)}/restore`);
}
