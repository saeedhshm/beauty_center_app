import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiBlob, apiRequest, loginAdmin, logoutAdmin, restoreAdminSession } from './client';
import { currentAccessToken, currentRefreshToken, saveSession } from '../auth/session-store';
import type { AdminSession } from './types';
import { errorBody, json } from '../test/http-stub';

const oldSession: AdminSession = {
  user: { id: '92db8e98-7f27-45ca-9908-953423c26798', name: 'مدير العرض', phone: '+201000000001', role: 'admin', phoneVerified: true },
  tokenType: 'Bearer',
  accessToken: 'la_old',
  refreshToken: 'lr_old',
  accessExpiresAt: '2026-10-12T10:00:00.000Z',
  refreshExpiresAt: '2026-11-12T10:00:00.000Z',
};

const newSession: AdminSession = {
  ...oldSession,
  accessToken: 'la_new',
  refreshToken: 'lr_new',
};

afterEach(() => vi.unstubAllGlobals());

describe('API session rotation', () => {
  it('shares one refresh across concurrent unauthorized requests and retries both', async () => {
    saveSession(oldSession);
    let refreshCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      const headers = new Headers(init?.headers);
      if (path === '/api/v1/admin/auth/refresh') {
        refreshCalls += 1;
        await Promise.resolve();
        return json({ data: newSession, requestId: 'refresh-request' });
      }
      if (headers.get('authorization') === 'Bearer la_old') {
        return json({ error: { code: 'INVALID_SESSION', message: 'انتهت الجلسة' }, requestId: 'old-request' }, 401);
      }
      return json({ data: { ok: true }, requestId: 'retried-request' });
    });
    vi.stubGlobal('fetch', fetchMock);

    const [first, second] = await Promise.all([
      apiRequest<{ ok: boolean }>('/api/v1/admin/settings'),
      apiRequest<{ ok: boolean }>('/api/v1/admin/bookings'),
    ]);

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(refreshCalls).toBe(1);
    expect(window.sessionStorage.getItem('lamsa.admin.refresh-token')).toBe('lr_new');
  });

  it('does not retry an unauthorized request without a refresh token', async () => {
    const fetchMock = vi.fn(async () => json({ error: { code: 'INVALID_SESSION', message: 'انتهت الجلسة' }, requestId: 'request-id' }, 401));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/api/v1/admin/settings')).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_SESSION',
      requestId: 'request-id',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([200, 401])('discards a late %i refresh response after logout and another login', async (status) => {
    saveSession(oldSession);
    let finish!: (response: Response) => void;
    const delayed = new Promise<Response>((resolve) => { finish = resolve; });
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/refresh')) return delayed;
      if (String(input).endsWith('/logout')) return new Response(null, { status: 204 });
      if (String(input).endsWith('/login')) return json({ data: newSession });
      throw new Error('Unexpected route');
    }));
    const pending = restoreAdminSession();
    await logoutAdmin();
    await loginAdmin(newSession.user.phone, 'synthetic password');
    finish(status === 200 ? json({ data: oldSession }) : errorBody('UNAUTHENTICATED', 401));

    await expect(pending).rejects.toMatchObject({ status: 401 });
    expect(currentAccessToken()).toBe(newSession.accessToken);
    expect(currentRefreshToken()).toBe(newSession.refreshToken);
  });

  it.each([200, 401])('does not deliver or replay a previous session’s write after a late %i', async (status) => {
    saveSession(oldSession);
    let finish!: (response: Response) => void;
    const delayed = new Promise<Response>((resolve) => { finish = resolve; });
    const writes: Array<string | null> = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/login')) return json({ data: newSession });
      writes.push(new Headers(init?.headers).get('Authorization'));
      return delayed;
    }));
    const pending = apiRequest('/api/v1/admin/services', { method: 'POST', body: '{}' });
    await loginAdmin(newSession.user.phone, 'synthetic password');
    finish(status === 200 ? json({ data: { id: 1 } }) : errorBody('UNAUTHENTICATED', 401));
    await expect(pending).rejects.toMatchObject({ code: 'INVALID_SESSION' });
    expect(writes).toEqual([`Bearer ${oldSession.accessToken}`]);
    expect(currentRefreshToken()).toBe(newSession.refreshToken);
  });

  it('refreshes private document downloads through the same session and preserves the bytes', async () => {
    saveSession(oldSession);
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('/refresh')) return json({ data: newSession });
      const token = new Headers(init?.headers).get('Authorization');
      return token === `Bearer ${newSession.accessToken}`
        ? new Response('synthetic document', { headers: { 'content-type': 'application/pdf' } })
        : errorBody('UNAUTHENTICATED', 401);
    }));
    const document = await apiBlob('/api/v1/admin/experts/test/identity-document/file');
    expect(document.type).toBe('application/pdf');
    expect(await document.text()).toBe('synthetic document');
  });
});
