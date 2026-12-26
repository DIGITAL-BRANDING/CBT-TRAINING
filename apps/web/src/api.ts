import { cacheKey, clearPersonalResponses, saveResponse, savedResponse } from './offline-cache';
import type { AuthState, User } from './types';
export const API_BASE = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3000/v1' : '/v1')).replace(/\/$/, '');
export class ApiError extends Error {
  constructor(public status: number, message: string, public unreachable = status === 0 || status >= 500) { super(message); }
}
/** Fired when the server has ended the session, so the screen can follow. */
export const SIGNED_OUT_EVENT = 'kindness-signed-out';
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
        // Only a refusal ends the session. A busy server or a weak network must not sign the student out.
        if (response.status === 401 || response.status === 403) { writeAuth(null); window.dispatchEvent(new Event(SIGNED_OUT_EVENT)); return null; }
        if (!response.ok || !data?.accessToken || !data?.refreshToken) return null;
        const next = { token: data.accessToken, refreshToken: data.refreshToken, user: data.user || current.user } as AuthState;
        writeAuth(next);
        return next;
      } catch { return null; }
    })().finally(() => { refreshing = null; });
  }
  return refreshing;
}

/** Read-only study data is saved as it loads and served from the device when the server cannot be reached. */
export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const key = method === 'GET' ? cacheKey(path, readAuth()?.user.id) : null;
  try {
    const data = await request<T>(path, options);
    if (key) void saveResponse(key, data);
    return data;
  } catch (error) {
    if (key && error instanceof ApiError && error.unreachable) {
      const saved = await savedResponse<T>(key);
      if (saved !== undefined) return saved;
    }
    throw error;
  }
}
async function request<T>(path: string, options: ApiOptions): Promise<T> {
  if (options.token !== undefined && options.token === '') {
    throw new ApiError(0, 'This account is signed in offline. Connect to the internet and sign in again to use online services or sync your work.');
  }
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
      if (next && next.token !== options.token) return request<T>(path, { ...options, token: next.token, retryOnUnauthorized: false });
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const message = Array.isArray(data?.message) ? data.message.join('. ') : data?.message;
      throw new ApiError(response.status, message || 'The server could not complete the request.');
    }
    if (data === null) throw new ApiError(response.status, 'The API did not return a JSON response. Check the API connection.', true);
    return data as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      const method = (options.method || 'GET').toUpperCase();
      throw new ApiError(0, method === 'GET'
        ? 'The request took too long. Please try again.'
        : 'No confirmation arrived in time. Your request may still be processing; check My service orders before sending it again.');
    }
    // fetch reports a lost connection as a TypeError such as "Failed to fetch".
    if (error instanceof TypeError) {
      throw new ApiError(0, (options.method || 'GET').toUpperCase() === 'GET'
        ? 'No internet connection, and this has not been saved on this device yet.'
        : 'No connection to the server. Check your internet and try again. If this was a payment, check My service orders first.');
    }
    throw error;
  } finally { window.clearTimeout(timeout); }
}
const AUTH_KEY = 'kindness-auth-v1';
const OFFLINE_AUTH_KEY = 'kindness-offline-login-v1';
type OfflineAuthRecord = { version: 1; salt: string; iv: string; ciphertext: string };
const encoder = new TextEncoder();
const decoder = new TextDecoder();
// 08031234567, 2348031234567 and +2348031234567 are the same phone. The server stores the last form.
export const normalizedIdentifier = (value: string) => value.includes('@') ? value.trim().toLowerCase()
  : value.replace(/\D/g, '').replace(/^0(?=\d{10}$)/, '234');
function toBase64(value: Uint8Array) {
  let binary = '';
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary);
}
function fromBase64(value: string) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}
function asArrayBuffer(value: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(value.byteLength);
  new Uint8Array(buffer).set(value);
  return buffer;
}
async function offlineKey(password: string, salt: ArrayBuffer) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 600_000, hash: 'SHA-256' }, material,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export function hasOfflineLogin() {
  try { return !!localStorage.getItem(OFFLINE_AUTH_KEY); } catch { return false; }
}
export function forgetOfflineLogin() {
  try { localStorage.removeItem(OFFLINE_AUTH_KEY); } catch { /* Browser storage may be unavailable. */ }
  void clearPersonalResponses();
}
/** Store only an encrypted profile. API tokens and the password are never put in this record. */
export async function rememberOfflineLogin(password: string, user: User, remember = true) {
  if (!remember) { try { localStorage.removeItem(OFFLINE_AUTH_KEY); } catch { /* Browser storage may be unavailable. */ } return; }
  try {
    if (!crypto.subtle) return;
    const saltBytes = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await offlineKey(password, asArrayBuffer(saltBytes));
    const profile: User = { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role,
      emailVerifiedAt: user.emailVerifiedAt, phoneVerifiedAt: user.phoneVerifiedAt };
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(JSON.stringify(profile)));
    const record: OfflineAuthRecord = { version: 1, salt: toBase64(saltBytes), iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
    localStorage.setItem(OFFLINE_AUTH_KEY, JSON.stringify(record));
  } catch { /* Keep online sign-in working if secure local storage is unavailable. */ }
}
async function signInOffline(identifier: string, password: string): Promise<AuthState> {
  let record: OfflineAuthRecord | null = null;
  try { record = JSON.parse(localStorage.getItem(OFFLINE_AUTH_KEY) || 'null') as OfflineAuthRecord | null; } catch { record = null; }
  if (!record || record.version !== 1 || !crypto.subtle) {
    throw new ApiError(0, 'Offline sign-in is available after a successful online sign-in on this device.');
  }
  try {
    const key = await offlineKey(password, asArrayBuffer(fromBase64(record.salt)));
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(record.iv) }, key, fromBase64(record.ciphertext));
    const user = JSON.parse(decoder.decode(decrypted)) as User;
    const supplied = normalizedIdentifier(identifier);
    const matches = [user.email, user.phone].filter((item): item is string => !!item).some(item => normalizedIdentifier(item) === supplied);
    if (!user.id || !matches) throw new Error('account mismatch');
    return { token: '', refreshToken: '', user, offline: true };
  } catch {
    throw new ApiError(0, 'The password or account details did not match the offline sign-in saved on this device.');
  }
}
export function readAuth(): AuthState | null {
  try { const raw = localStorage.getItem(AUTH_KEY); return raw ? JSON.parse(raw) as AuthState : null; } catch { return null; }
}
export function writeAuth(auth: AuthState | null) {
  if (auth) localStorage.setItem(AUTH_KEY, JSON.stringify(auth)); else localStorage.removeItem(AUTH_KEY);
}
export async function signIn(identifier: string, password: string, remember = true): Promise<AuthState> {
  if (!navigator.onLine) return signInOffline(identifier, password);
  try {
    const login = await api<{ accessToken: string; refreshToken: string; user: User }>('/auth/login', { method: 'POST', body: { identifier, password } });
    await rememberOfflineLogin(password, login.user, remember);
    return { token: login.accessToken, refreshToken: login.refreshToken, user: login.user };
  } catch (error) {
    const unreachable = !navigator.onLine || (error instanceof ApiError && error.unreachable);
    // With nothing saved on this device, the server's own error is the useful one.
    if (unreachable && (hasOfflineLogin() || !navigator.onLine)) return signInOffline(identifier, password);
    throw error;
  }
}
export function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
/** Fetches a protected file with the user's token and hands it to the browser as a download. */
export async function downloadFile(path: string, token: string, fallbackName: string, timeoutMs = 210_000) {
  if (!token) throw new ApiError(0, 'Downloads need an internet connection. Sign in online and try again.');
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
