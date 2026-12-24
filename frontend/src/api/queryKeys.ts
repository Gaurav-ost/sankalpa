export interface PulseScopeParams {
  readonly consistency_domain_id?: string | undefined;
  readonly consistency_tracker_id?: string | undefined;
}

export const queryKeys = {
  health: ['health'] as const,
  settings: ['settings'] as const,
  pulse: {
    all: ['pulse'] as const,
    detail: (scope?: PulseScopeParams) =>
      [
        'pulse',
        {
          consistency_domain_id: scope?.consistency_domain_id ?? null,
          consistency_tracker_id: scope?.consistency_tracker_id ?? null,
        },
      ] as const,
  },
  domains: {
    all: ['domains'] as const,
    list: (archived = false) => ['domains', 'list', { archived }] as const,
    detail: (id: string) => ['domains', 'detail', id] as const,
  },
  trackers: {
    all: ['trackers'] as const,
    byDomain: (domainId: string, archived = false) =>
      ['trackers', 'domain', domainId, { archived }] as const,
    entries: (trackerId: string, limit = 14) =>
      ['trackers', 'entries', trackerId, { limit }] as const,
  },
  goals: {
    all: ['goals'] as const,
    list: (filters?: { domain_id?: string; horizon?: string; archived?: boolean }) =>
      ['goals', 'list', filters ?? {}] as const,
  },
  tasks: {
    all: ['tasks'] as const,
    list: (filters?: {
      domain_id?: string;
      horizon?: string;
      status?: string;
      due_before?: string;
      archived?: boolean;
    }) => ['tasks', 'list', filters ?? {}] as const,
  },
  scheduleBlocks: {
    all: ['schedule-blocks'] as const,
    list: (filters?: { domain_id?: string; block_type?: string; archived?: boolean }) =>
      ['schedule-blocks', 'list', filters ?? {}] as const,
    upcoming: (days = 14) => ['schedule-blocks', 'upcoming', { days }] as const,
  },
  timeSessions: {
    all: ['time-sessions'] as const,
    list: (filters?: { domain_id?: string; from?: string; to?: string; limit?: number }) =>
      ['time-sessions', 'list', filters ?? {}] as const,
  },
  pipelineItems: {
    all: ['pipeline-items'] as const,
    list: (filters?: { domain_id?: string; stage?: string; item_type?: string; archived?: boolean }) =>
      ['pipeline-items', 'list', filters ?? {}] as const,
  },
  checkins: {
    all: ['checkins'] as const,
    today: ['checkins', 'today'] as const,
    range: (from: string, to: string) => ['checkins', 'range', { from, to }] as const,
  },
  trash: ['trash'] as const,
} as const;
