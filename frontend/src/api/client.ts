export type ApiErrorCode =
  | 'validation_error'
  | 'not_found'
  | 'conflict'
  | 'ai_error'
  | 'internal_error'
  | 'timeout'
  | 'network_error';

interface ApiErrorPayload {
  readonly code: string;
  readonly message: string;
  readonly details?: unknown;
}

interface ApiErrorEnvelope {
  readonly error?: ApiErrorPayload;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details: unknown;
  readonly isTimeout: boolean;
  readonly isNetworkError: boolean;

  constructor(params: {
    readonly status: number;
    readonly code: ApiErrorCode;
    readonly message: string;
    readonly details?: unknown;
    readonly isTimeout?: boolean;
    readonly isNetworkError?: boolean;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.details = params.details ?? null;
    this.isTimeout = params.isTimeout ?? false;
    this.isNetworkError = params.isNetworkError ?? false;
  }
}

export interface RequestOptions {
  readonly signal?: AbortSignal | undefined;
  readonly timeoutMs?: number | undefined;
  readonly retryOnColdStart?: boolean | undefined;
  readonly headers?: Readonly<Record<string, string>> | undefined;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const COLD_START_RETRY_DELAY_MS = 800;
const SLOW_REQUEST_THRESHOLD_MS = 1_500;
const COLD_START_STATUSES = new Set([502, 503, 504]);
const KNOWN_ERROR_CODES = new Set<ApiErrorCode>([
  'validation_error',
  'not_found',
  'conflict',
  'ai_error',
  'internal_error',
  'timeout',
  'network_error',
]);

const rawBaseUrl = import.meta.env.VITE_API_BASE_URL;
const API_BASE_URL = typeof rawBaseUrl === 'string' ? rawBaseUrl.replace(/\/+$/, '') : '';

// Non-blocking slow-response notifier (02 §5: "Waking up server…" after > 1.5s)
type SlowListener = (isSlow: boolean) => void;
const slowListeners = new Set<SlowListener>();
let slowInFlightCount = 0;

function emitSlowState(): void {
  const isSlow = slowInFlightCount > 0;
  slowListeners.forEach((listener) => {
    listener(isSlow);
  });
}

export function subscribeSlowRequests(listener: SlowListener): () => void {
  slowListeners.add(listener);
  listener(slowInFlightCount > 0);
  return () => {
    slowListeners.delete(listener);
  };
}

// Non-blocking server-reachability notifier for OfflineBanner
type ReachabilityListener = (isUnreachable: boolean) => void;
const reachabilityListeners = new Set<ReachabilityListener>();
let serverUnreachable = false;

function setServerUnreachable(next: boolean): void {
  if (serverUnreachable === next) return;
  serverUnreachable = next;
  reachabilityListeners.forEach((listener) => {
    listener(next);
  });
}

export function subscribeServerReachability(listener: ReachabilityListener): () => void {
  reachabilityListeners.add(listener);
  listener(serverUnreachable);
  return () => {
    reachabilityListeners.delete(listener);
  };
}

// Optional global mutation error hook (used for offline/unhandled error awareness)
type MutationErrorListener = (error: ApiError) => void;
const mutationErrorListeners = new Set<MutationErrorListener>();

function emitMutationError(error: ApiError): void {
  mutationErrorListeners.forEach((listener) => {
    listener(error);
  });
}

export function subscribeMutationErrors(listener: MutationErrorListener): () => void {
  mutationErrorListeners.add(listener);
  return () => {
    mutationErrorListeners.delete(listener);
  };
}

function normalizeErrorCode(raw: string | undefined, status: number): ApiErrorCode {
  if (raw !== undefined && KNOWN_ERROR_CODES.has(raw as ApiErrorCode)) {
    return raw as ApiErrorCode;
  }
  if (status === 404) return 'not_found';
  if (status === 409) return 'conflict';
  if (status === 422) return 'validation_error';
  if (status === 429 || status === 502) return 'ai_error';
  return 'internal_error';
}

function isEnvelope(value: unknown): value is ApiErrorEnvelope {
  return typeof value === 'object' && value !== null && 'error' in value;
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  const contentType = response.headers.get('content-type') ?? '';
  let code = normalizeErrorCode(undefined, response.status);
  let message = `Request failed (${String(response.status)})`;
  let details: unknown = null;

  if (contentType.includes('application/json')) {
    try {
      const body: unknown = await response.json();
      if (isEnvelope(body) && body.error !== undefined) {
        code = normalizeErrorCode(body.error.code, response.status);
        if (typeof body.error.message === 'string' && body.error.message.trim().length > 0) {
          message = body.error.message;
        }
        details = body.error.details ?? null;
      }
    } catch {
      /* keep fallback message */
    }
  } else if (COLD_START_STATUSES.has(response.status)) {
    message = 'Server is waking up. Please try again.';
  }

  return new ApiError({
    status: response.status,
    code,
    message,
    details,
  });
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted === true) {
      reject(new DOMException('Request aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', handleAbort);
      resolve();
    }, ms);
    const handleAbort = (): void => {
      window.clearTimeout(timer);
      reject(new DOMException('Request aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', handleAbort, { once: true });
  });
}

function createAttemptSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal,
): { readonly signal: AbortSignal; readonly didTimeout: () => boolean; readonly cleanup: () => void } {
  const controller = new AbortController();
  let timedOut = false;

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const handleExternalAbort = (): void => {
    controller.abort();
  };

  if (externalSignal !== undefined) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', handleExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      window.clearTimeout(timer);
      externalSignal?.removeEventListener('abort', handleExternalAbort);
    },
  };
}

function resolveUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

async function request<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  options?: RequestOptions,
): Promise<T> {
  const url = resolveUrl(path);
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = (options?.retryOnColdStart ?? method === 'GET') ? 1 : 0;

  const slowState = { active: false };
  const slowTimer = window.setTimeout(() => {
    slowState.active = true;
    slowInFlightCount += 1;
    emitSlowState();
  }, SLOW_REQUEST_THRESHOLD_MS);

  try {
    let attempt = 0;
    while (attempt <= maxRetries) {
      const attemptControl = createAttemptSignal(timeoutMs, options?.signal);
      try {
        const headers: Record<string, string> = {
          Accept: 'application/json',
          ...options?.headers,
        };
        const init: RequestInit = {
          method,
          headers,
          signal: attemptControl.signal,
        };
        if (body !== undefined) {
          if (body instanceof FormData) {
            init.body = body;
          } else {
            headers['Content-Type'] = 'application/json';
            init.body = JSON.stringify(body);
          }
        }

        const response = await fetch(url, init);
        setServerUnreachable(false);
        if (!response.ok) {
          if (COLD_START_STATUSES.has(response.status) && attempt < maxRetries) {
            attempt += 1;
            await delay(COLD_START_RETRY_DELAY_MS, options?.signal);
            continue;
          }
          const apiErr = await parseErrorResponse(response);
          if (method !== 'GET' && apiErr.status >= 500) {
            emitMutationError(apiErr);
          }
          throw apiErr;
        }

        if (response.status === 204) {
          return undefined as T;
        }
        return (await response.json()) as T;
      } catch (err) {
        if (err instanceof ApiError) {
          throw err;
        }

        // Caller-initiated cancellation should propagate cleanly without retry.
        if (options?.signal?.aborted === true) {
          throw err;
        }

        if (attemptControl.didTimeout()) {
          if (attempt < maxRetries) {
            attempt += 1;
            await delay(COLD_START_RETRY_DELAY_MS, options?.signal);
            continue;
          }
          const timeoutErr = new ApiError({
            status: 0,
            code: 'timeout',
            message: 'Request timed out. The server may still be waking up.',
            isTimeout: true,
          });
          if (method !== 'GET') emitMutationError(timeoutErr);
          throw timeoutErr;
        }

        if (attempt < maxRetries) {
          attempt += 1;
          await delay(COLD_START_RETRY_DELAY_MS, options?.signal);
          continue;
        }

        setServerUnreachable(true);
        const netErr = new ApiError({
          status: 0,
          code: 'network_error',
          message: 'Unable to reach the server. Check your connection and try again.',
          isNetworkError: true,
        });
        if (method !== 'GET') emitMutationError(netErr);
        throw netErr;
      } finally {
        attemptControl.cleanup();
      }
    }

    throw new ApiError({
      status: 0,
      code: 'network_error',
      message: 'Unable to reach the server.',
      isNetworkError: true,
    });
  } finally {
    window.clearTimeout(slowTimer);
    if (slowState.active) {
      slowInFlightCount = Math.max(0, slowInFlightCount - 1);
      emitSlowState();
    }
  }
}

export function apiGet<T>(path: string, options?: RequestOptions): Promise<T> {
  return request<T>('GET', path, undefined, options);
}

export function apiPost<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return request<T>('POST', path, body, options);
}

export function apiPostForm<T>(
  path: string,
  formData: FormData,
  options?: RequestOptions,
): Promise<T> {
  return request<T>('POST', path, formData, options);
}

export function apiPatch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return request<T>('PATCH', path, body, options);
}

export function apiPut<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
  return request<T>('PUT', path, body, options);
}

export function apiDelete<T>(path: string, options?: RequestOptions): Promise<T> {
  return request<T>('DELETE', path, undefined, options);
}
