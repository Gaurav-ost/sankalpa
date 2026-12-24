import type { Domain } from '../types/api';
import { apiGet } from './client';

export function fetchDomains(archived = false, signal?: AbortSignal): Promise<Domain[]> {
  return apiGet<Domain[]>(`/api/domains?archived=${String(archived)}`, { signal });
}
