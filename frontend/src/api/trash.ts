import type { TrashItem } from '../types/api';
import { apiDelete, apiGet, apiPost } from './client';

export type TrashTableName = TrashItem['table_name'];

export interface TrashPurgeRow {
  readonly table_name: TrashTableName;
  readonly deleted_count: number;
}

export interface TrashPurgeResponse {
  readonly purged: TrashPurgeRow[];
  readonly total_deleted: number;
}

export interface TrashRestoreResponse {
  readonly restored: boolean;
  readonly table_name: TrashTableName;
  readonly id: string;
}

export interface TrashDeleteResponse {
  readonly deleted: boolean;
  readonly table_name: TrashTableName;
  readonly id: string;
}

export function fetchTrash(signal?: AbortSignal): Promise<TrashItem[]> {
  return apiGet<TrashItem[]>('/api/trash', { signal });
}

export function restoreTrashItem(
  tableName: TrashTableName,
  itemId: string,
): Promise<TrashRestoreResponse> {
  return apiPost<TrashRestoreResponse>(
    `/api/trash/${encodeURIComponent(tableName)}/${encodeURIComponent(itemId)}/restore`,
  );
}

export function deleteTrashItem(
  tableName: TrashTableName,
  itemId: string,
): Promise<TrashDeleteResponse> {
  return apiDelete<TrashDeleteResponse>(
    `/api/trash/${encodeURIComponent(tableName)}/${encodeURIComponent(itemId)}`,
  );
}

export function purgeExpiredTrash(): Promise<TrashPurgeResponse> {
  return apiPost<TrashPurgeResponse>('/api/trash/purge');
}
