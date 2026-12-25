import type { AuthState, User } from './types';
export const API_BASE = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3000/v1' : '/v1')).replace(/\/$/, '');
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
type ApiOptions = { token?: string; method?: string; body?: unknown; timeoutMs?: number; retryOnUnauthorized?: boolean };
let refreshing: Promise<AuthState | null> | null = null;

async function rotateAccessToken(): Promise<AuthState | null> {
  const current = readAuth();
  if (!current?.refreshToken) return null;
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const response = await fetch(API_BASE + '/auth/refresh', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.accessToken || !data?.refreshToken) { writeAuth(null); return null; }
        const next = { token: data.accessToken, refreshToken: data.refreshToken, user: data.user || current.user } as AuthState;
        writeAuth(next);
        return next;
      } catch { return null; }
    })().finally(() => { refreshing = null; });
  }
  return refreshing;
}

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), options.timeoutMs || 20000);
  try {
    const form = options.body instanceof FormData;
    const response = await fetch(API_BASE + path, {
      method: options.method || 'GET',
      headers: { ...(options.body !== undefined && !form ? { 'Content-Type': 'application/json' } : {}), ...(options.token ? { Authorization: 'Bearer ' + options.token } : {}) },
      body: form ? options.body as FormData : options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal
    });
    if (response.status === 401 && options.token && options.retryOnUnauthorized !== false && !path.startsWith('/auth/')) {
      const next = await rotateAccessToken();
      if (next && next.token !== options.token) return api<T>(path, { ...options, token: next.token, retryOnUnauthorized: false });
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message = Array.isArray(data?.message) ? data.message.join('. ') : data?.message;
      throw new ApiError(response.status, message || 'The server could not complete the request.');
    }
    if (data === null) throw new ApiError(response.status, 'The API did not return a JSON response. Check the API connection.');
    return data as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      const method = (options.method || 'GET').toUpperCase();
      throw new ApiError(0, method === 'GET'
        ? 'The request took too long. Please try again.'
        : 'No confirmation arrived in time. Your request may still be processing; check My service orders before sending it again.');
    }
    throw error;
  } finally { window.clearTimeout(timeout); }
}
const AUTH_KEY = 'kindness-auth-v1';
export function readAuth(): AuthState | null {
  try { const raw = localStorage.getItem(AUTH_KEY); return raw ? JSON.parse(raw) as AuthState : null; } catch { return null; }
}
export function writeAuth(auth: AuthState | null) {
  if (auth) localStorage.setItem(AUTH_KEY, JSON.stringify(auth)); else localStorage.removeItem(AUTH_KEY);
}
export async function signIn(identifier: string, password: string): Promise<AuthState> {
  const login = await api<{ accessToken: string; refreshToken: string; user: User }>('/auth/login', { method: 'POST', body: { identifier, password } });
  return { token: login.accessToken, refreshToken: login.refreshToken, user: login.user };
}
export function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
/** Fetches a protected file with the user's token and hands it to the browser as a download. */
export async function downloadFile(path: string, token: string, fallbackName: string, timeoutMs = 210_000) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(API_BASE + path, { headers: { Authorization: 'Bearer ' + token }, signal: controller.signal });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new ApiError(response.status, data?.message || 'The file could not be downloaded.');
    }
    const encoded = /filename\*=UTF-8''([^;]+)/.exec(response.headers.get('Content-Disposition') || '')?.[1];
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url; link.download = encoded ? decodeURIComponent(encoded) : fallbackName;
    document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(0, 'The slip is taking longer than expected to prepare. Your verification is saved; check My service orders and try the download again.');
    }
    throw error;
  } finally { window.clearTimeout(timeout); }
}
