import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';
import { fetchDomains } from '../api/domains';
import { fetchPulse } from '../api/pulse';
import { queryKeys, type PulseScopeParams } from '../api/queryKeys';
import { fetchDomainTrackers } from '../api/trackers';
import type { Domain, Tracker } from '../types/api';

export function useDomains(archived = false) {
  return useQuery({
    queryKey: queryKeys.domains.list(archived),
    queryFn: ({ signal }) => fetchDomains(archived, signal),
    staleTime: 60_000,
  });
}

export function usePulse(scope?: PulseScopeParams) {
  return useQuery({
    queryKey: queryKeys.pulse.detail(scope),
    queryFn: ({ signal }) => fetchPulse(scope, signal),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

export interface TrackerScopeOption {
  readonly tracker: Tracker;
  readonly domain: Domain;
}

export function useAllDomainTrackers(domains: readonly Domain[]): {
  readonly options: readonly TrackerScopeOption[];
  readonly isLoading: boolean;
} {
  const results = useQueries({
    queries: domains.map((domain) => ({
      queryKey: queryKeys.trackers.byDomain(domain.id, false),
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchDomainTrackers(domain.id, false, signal),
      staleTime: 60_000,
    })),
  });

  const options: TrackerScopeOption[] = [];
  let isLoading = false;

  for (let i = 0; i < domains.length; i += 1) {
    const domain = domains[i];
    const result = results[i];
    if (domain === undefined || result === undefined) continue;
    if (result.isLoading) isLoading = true;
    const trackers = result.data ?? [];
    for (const tracker of trackers) {
      options.push({ tracker, domain });
    }
  }

  return { options, isLoading };
}
