import type { ActionCommitResponse, AiParseResponse } from '../types/api';
import { apiPost, apiPostForm } from './client';

export interface ActionCommitItem {
  readonly id: string;
  readonly action: Record<string, unknown>;
}

export function parseTextCommand(
  text: string,
  signal?: AbortSignal,
): Promise<AiParseResponse> {
  return apiPost<AiParseResponse>(
    '/api/ai/parse-text',
    { text },
    {
      signal,
      timeoutMs: 40_000,
      retryOnColdStart: true,
    },
  );
}

export function parseAudioCommand(
  params: {
    readonly audio: Blob;
    readonly mimeType: string;
    readonly durationSecs: number;
  },
  signal?: AbortSignal,
): Promise<AiParseResponse> {
  const formData = new FormData();
  const ext = params.mimeType.includes('mp4')
    ? 'm4a'
    : params.mimeType.includes('ogg')
      ? 'ogg'
      : params.mimeType.includes('wav')
        ? 'wav'
        : 'webm';
  formData.append('audio', params.audio, `command.${ext}`);
  formData.append('mime_type', params.mimeType);
  formData.append('duration_secs', String(Math.max(0, Math.round(params.durationSecs * 10) / 10)));

  return apiPostForm<AiParseResponse>('/api/ai/parse-audio', formData, {
    signal,
    timeoutMs: 40_000,
    retryOnColdStart: true,
  });
}

export function commitActions(
  actions: readonly ActionCommitItem[],
  signal?: AbortSignal,
): Promise<ActionCommitResponse> {
  return apiPost<ActionCommitResponse>(
    '/api/actions/commit',
    { actions },
    {
      signal,
      timeoutMs: 25_000,
      retryOnColdStart: false,
    },
  );
}
