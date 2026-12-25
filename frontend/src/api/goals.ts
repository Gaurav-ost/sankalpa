import type { Goal, GoalHorizon, GoalStatus } from '../types/api';
import { apiGet, apiPatch, apiPost } from './client';

export interface GoalFilters {
  readonly domain_id?: string | undefined;
  readonly horizon?: GoalHorizon | undefined;
  readonly archived?: boolean | undefined;
}

export interface GoalCreateInput {
  readonly domain_id: string;
  readonly title: string;
  readonly description?: string | null | undefined;
  readonly horizon: GoalHorizon;
  readonly target_date?: string | null | undefined;
  readonly target_value?: number | null | undefined;
  readonly current_value?: number | undefined;
  readonly unit?: string | null | undefined;
  readonly status?: GoalStatus | undefined;
}

export interface GoalUpdateInput {
  readonly domain_id?: string | undefined;
  readonly title?: string | undefined;
  readonly description?: string | null | undefined;
  readonly horizon?: GoalHorizon | undefined;
  readonly target_date?: string | null | undefined;
  readonly target_value?: number | null | undefined;
  readonly current_value?: number | undefined;
  readonly unit?: string | null | undefined;
  readonly status?: GoalStatus | undefined;
}

export function fetchGoals(filters?: GoalFilters, signal?: AbortSignal): Promise<Goal[]> {
  const params = new URLSearchParams();
  if (filters?.domain_id !== undefined) params.set('domain_id', filters.domain_id);
  if (filters?.horizon !== undefined) params.set('horizon', filters.horizon);
  params.set('archived', String(filters?.archived ?? false));
  return apiGet<Goal[]>(`/api/goals?${params.toString()}`, { signal });
}

export function createGoal(input: GoalCreateInput): Promise<Goal> {
  return apiPost<Goal>('/api/goals', input);
}

export function updateGoal(goalId: string, input: GoalUpdateInput): Promise<Goal> {
  return apiPatch<Goal>(`/api/goals/${encodeURIComponent(goalId)}`, input);
}

export function completeGoal(goalId: string): Promise<Goal> {
  return apiPost<Goal>(`/api/goals/${encodeURIComponent(goalId)}/complete`);
}

export function archiveGoal(goalId: string): Promise<Goal> {
  return apiPost<Goal>(`/api/goals/${encodeURIComponent(goalId)}/archive`);
}

export function restoreGoal(goalId: string): Promise<Goal> {
  return apiPost<Goal>(`/api/goals/${encodeURIComponent(goalId)}/restore`);
}
