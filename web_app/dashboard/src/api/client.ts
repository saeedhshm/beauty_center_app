import { clearSession, currentAccessToken, currentRefreshToken, currentSessionVersion, saveSession } from '../auth/session-store';
import type { AdminSession, ApiEnvelope, ApiErrorBody } from './types';
import { getActiveLocale, translate } from '../i18n/translations';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly requestId?: string,
    public readonly fields?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions extends RequestInit {
  auth?: boolean;
  retryUnauthorized?: boolean;
}

let refreshInFlight: { version: number; promise: Promise<AdminSession> } | null = null;

function invalidSession() {
  return new ApiError(401, 'INVALID_SESSION', translate(getActiveLocale(), 'انتهت الجلسة. سجّل الدخول مجددًا.'));
}

function requireCurrentSession(version: number) {
  if (version !== currentSessionVersion()) throw invalidSession();
}

async function responseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) return undefined;
  return response.json();
}

async function toApiError(response: Response) {
  const value = await responseBody(response).catch(() => undefined) as ApiErrorBody | undefined;
  const retryAfter = response.headers.get('retry-after');
  const locale = getActiveLocale();
  const suffix = retryAfter ? ` ${translate(locale, 'حاول مجددًا بعد {{seconds}} ثانية.', { seconds: retryAfter })}` : '';
  return new ApiError(
    response.status,
    value?.error?.code ?? 'REQUEST_FAILED',
    `${value?.error?.message ?? translate(locale, 'تعذّر إكمال الطلب.')}${suffix}`,
    value?.requestId,
    value?.error?.fields,
  );
}

async function send(path: string, options: RequestOptions, token: string | null) {
  const headers = new Headers(options.headers);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(path, { ...options, headers });
}

async function refreshAdminSession() {
  const version = currentSessionVersion();
  if (refreshInFlight?.version === version) return refreshInFlight.promise;
  const refreshToken = currentRefreshToken();
  if (!refreshToken) {
    clearSession();
    throw invalidSession();
  }

  const promise = apiRequest<AdminSession>('/api/v1/admin/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken }),
    auth: false,
  })
    .then((session) => {
      requireCurrentSession(version);
      saveSession(session, 'refresh');
      return session;
    })
    .catch((error: unknown) => {
      // The server may have consumed the refresh token even if its response was lost.
      if (version === currentSessionVersion()) clearSession();
      throw error;
    })
    .finally(() => {
      if (refreshInFlight?.version === version) refreshInFlight = null;
    });
  refreshInFlight = { version, promise };
  return promise;
}

async function request<T>(path: string, options: RequestOptions, read: (response: Response) => Promise<T>): Promise<T> {
  const auth = options.auth ?? true;
  const version = currentSessionVersion();
  let sentToken = auth ? currentAccessToken() : null;
  let response = await send(path, options, sentToken);

  if (response.status === 401 && auth && options.retryUnauthorized !== false && currentRefreshToken()) {
    requireCurrentSession(version);
    if (sentToken === currentAccessToken()) await refreshAdminSession();
    requireCurrentSession(version);
    sentToken = currentAccessToken();
    response = await send(path, options, sentToken);
  }

  if (!response.ok) {
    const error = await toApiError(response);
    if (auth) {
      requireCurrentSession(version);
      if (response.status === 401 && sentToken === currentAccessToken()) clearSession();
    }
    throw error;
  }
  const result = await read(response);
  if (auth) requireCurrentSession(version);
  return result;
}

export function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return request(path, options, async (response) => {
    if (response.status === 204) return undefined as T;
    return (await responseBody(response) as ApiEnvelope<T>).data;
  });
}

export function apiBlob(path: string) {
  return request(path, { headers: { Accept: '*/*' } }, (response) => response.blob());
}

export async function loginAdmin(phone: string, password: string) {
  const version = currentSessionVersion();
  const session = await apiRequest<AdminSession>('/api/v1/admin/auth/login', {
    method: 'POST',
    body: JSON.stringify({ phone, password }),
    auth: false,
    retryUnauthorized: false,
  });
  requireCurrentSession(version);
  saveSession(session);
  return session;
}

export async function restoreAdminSession() {
  return refreshAdminSession();
}

export async function logoutAdmin() {
  const refreshToken = currentRefreshToken();
  clearSession();
  if (!refreshToken) return;
  try {
    await apiRequest<void>('/api/v1/admin/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
      auth: false,
      retryUnauthorized: false,
    });
  } catch {
    // Local logout remains authoritative when the network is unavailable.
  }
}
