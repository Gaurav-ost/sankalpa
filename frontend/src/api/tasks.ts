import type { Task, TaskHorizon, TaskPriority, TaskStatus } from '../types/api';
import { apiGet, apiPatch, apiPost } from './client';

export interface TaskFilters {
  readonly domain_id?: string | undefined;
  readonly horizon?: TaskHorizon | undefined;
  readonly status?: TaskStatus | undefined;
  readonly due_before?: string | undefined;
  readonly archived?: boolean | undefined;
}

export interface TaskCreateInput {
  readonly domain_id: string;
  readonly goal_id?: string | null | undefined;
  readonly title: string;
  readonly notes?: string | null | undefined;
  readonly status?: TaskStatus | undefined;
  readonly priority?: TaskPriority | undefined;
  readonly horizon?: TaskHorizon | undefined;
  readonly due_date?: string | null | undefined;
  readonly estimated_mins?: number | null | undefined;
  readonly recurrence_rule?: string | null | undefined;
}

export interface TaskUpdateInput {
  readonly domain_id?: string | undefined;
  readonly goal_id?: string | null | undefined;
  readonly title?: string | undefined;
  readonly notes?: string | null | undefined;
  readonly status?: TaskStatus | undefined;
  readonly priority?: TaskPriority | undefined;
  readonly horizon?: TaskHorizon | undefined;
  readonly due_date?: string | null | undefined;
  readonly estimated_mins?: number | null | undefined;
  readonly recurrence_rule?: string | null | undefined;
}

export function fetchTasks(filters?: TaskFilters, signal?: AbortSignal): Promise<Task[]> {
  const params = new URLSearchParams();
  if (filters?.domain_id !== undefined) params.set('domain_id', filters.domain_id);
  if (filters?.horizon !== undefined) params.set('horizon', filters.horizon);
  if (filters?.status !== undefined) params.set('status', filters.status);
  if (filters?.due_before !== undefined) params.set('due_before', filters.due_before);
  params.set('archived', String(filters?.archived ?? false));
  return apiGet<Task[]>(`/api/tasks?${params.toString()}`, { signal });
}

export function createTask(input: TaskCreateInput): Promise<Task> {
  return apiPost<Task>('/api/tasks', input);
}

export function updateTask(taskId: string, input: TaskUpdateInput): Promise<Task> {
  return apiPatch<Task>(`/api/tasks/${encodeURIComponent(taskId)}`, input);
}

export function completeTask(taskId: string): Promise<Task> {
  return apiPost<Task>(`/api/tasks/${encodeURIComponent(taskId)}/complete`);
}

export function reopenTask(taskId: string): Promise<Task> {
  return apiPost<Task>(`/api/tasks/${encodeURIComponent(taskId)}/reopen`);
}

export function deferTask(
  taskId: string,
  payload?: { readonly days?: number; readonly due_date?: string },
): Promise<Task> {
  return apiPost<Task>(`/api/tasks/${encodeURIComponent(taskId)}/defer`, payload ?? { days: 1 });
}

export function archiveTask(taskId: string): Promise<Task> {
  return apiPost<Task>(`/api/tasks/${encodeURIComponent(taskId)}/archive`);
}

export function restoreTask(taskId: string): Promise<Task> {
  return apiPost<Task>(`/api/tasks/${encodeURIComponent(taskId)}/restore`);
}
