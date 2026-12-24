import type { UserSettings } from '../types/api';
import { apiGet, apiPatch } from './client';

export function fetchSettings(signal?: AbortSignal): Promise<UserSettings> {
  return apiGet<UserSettings>('/api/settings', { signal });
}

export function updateSettings(payload: Partial<UserSettings>): Promise<UserSettings> {
  return apiPatch<UserSettings>('/api/settings', payload);
}
