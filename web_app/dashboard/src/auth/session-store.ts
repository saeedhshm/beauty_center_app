import type { AdminSession, AdminUser } from '../api/types';

const refreshKey = 'lamsa.admin.refresh-token';
type SessionChange = 'login' | 'refresh' | 'clear';
type Listener = (user: AdminUser | null, change: SessionChange) => void;
const listeners = new Set<Listener>();
let accessToken: string | null = null;
let version = 0;

// Token rotation stays in the same session; logout and a new login are boundaries.
export function currentSessionVersion() {
  return version;
}

export function onSessionChange(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function publish(user: AdminUser | null, change: SessionChange) {
  if (change !== 'refresh') version++;
  for (const listener of listeners) listener(user, change);
}

function storageAvailable() {
  return typeof window !== 'undefined' && window.sessionStorage !== undefined;
}

export function currentAccessToken() {
  return accessToken;
}

export function currentRefreshToken() {
  return storageAvailable() ? window.sessionStorage.getItem(refreshKey) : null;
}

export function saveSession(session: AdminSession, change: 'login' | 'refresh' = 'login') {
  accessToken = session.accessToken;
  if (storageAvailable()) window.sessionStorage.setItem(refreshKey, session.refreshToken);
  publish(session.user, change);
}

export function clearSession() {
  accessToken = null;
  if (storageAvailable()) window.sessionStorage.removeItem(refreshKey);
  publish(null, 'clear');
}
