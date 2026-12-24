import type { PulseResponse } from '../types/api';
import { apiGet } from './client';
import type { PulseScopeParams } from './queryKeys';

export function fetchPulse(scope?: PulseScopeParams, signal?: AbortSignal): Promise<PulseResponse> {
  const params = new URLSearchParams();
  if (scope?.consistency_tracker_id !== undefined) {
    params.set('consistency_tracker_id', scope.consistency_tracker_id);
  } else if (scope?.consistency_domain_id !== undefined) {
    params.set('consistency_domain_id', scope.consistency_domain_id);
  }

  const query = params.toString();
  const path = query.length > 0 ? `/api/pulse?${query}` : '/api/pulse';
  return apiGet<PulseResponse>(path, { signal });
}
