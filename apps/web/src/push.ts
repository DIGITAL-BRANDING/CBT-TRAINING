import { api } from './api';
import type { AuthState } from './types';

type PushConfig = { enabled: boolean; publicKey: string | null };
const OWNER = 'kindness-push-owner';
const INVITE = 'kindness-push-invite:';
export function pushInviteSeen(userId: string) { try { return sessionStorage.getItem(INVITE + userId) === '1'; } catch { return false; } }
export function setPushInviteSeen(userId: string, seen: boolean) {
  try { if (seen) sessionStorage.setItem(INVITE + userId, '1'); else sessionStorage.removeItem(INVITE + userId); } catch { /* Storage may be unavailable. */ }
}
const owner = () => { try { return localStorage.getItem(OWNER); } catch { return null; } };
function setOwner(id: string | null) { try { if (id) localStorage.setItem(OWNER, id); else localStorage.removeItem(OWNER); } catch { /* Browser storage is unavailable. */ } }
export function pushSupported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext; }
export async function pushConfig(auth: AuthState): Promise<PushConfig> {
  return api<PushConfig>('/push/config', { token: auth.token });
}
async function registration() {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (!existing) await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
}
function applicationKey(value: string): ArrayBuffer {
  const raw = atob((value + '='.repeat((4 - value.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer;
}
async function registerSubscription(auth: AuthState, subscription: PushSubscription) {
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) throw new Error('The browser did not provide a complete subscription.');
  await api('/push/subscriptions', { token: auth.token, method: 'POST', body: { endpoint: json.endpoint, keys: json.keys } });
  setOwner(auth.user.id);
}
export async function restorePush(auth: AuthState): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const subscription = await reg?.pushManager.getSubscription();
  if (!subscription) return false;
  if (owner() !== auth.user.id) { await subscription.unsubscribe(); return false; }
  await registerSubscription(auth, subscription);
  return true;
}
export async function enablePush(auth: AuthState, publicKey: string) {
  if (!pushSupported()) throw new Error('This browser does not support push notifications. On iPhone or iPad, add Kindness One to the Home Screen first.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notification permission was not granted. You can change it in browser settings.');
  const reg = await registration();
  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationKey(publicKey) });
  try { await registerSubscription(auth, subscription); }
  catch (error) { await subscription.unsubscribe().catch(() => false); throw error; }
}
export async function disablePush(auth: AuthState) {
  setOwner(null);
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const subscription = await reg?.pushManager.getSubscription();
  if (!subscription) return;
  try { if (auth.token) await api('/push/unsubscribe', { token: auth.token, method: 'POST', body: { endpoint: subscription.endpoint }, timeoutMs: 5000 }); }
  finally { await subscription.unsubscribe(); }
}
export async function testPush(auth: AuthState) {
  const reg = await navigator.serviceWorker.getRegistration('/');
  const subscription = await reg?.pushManager.getSubscription();
  if (!subscription) throw new Error('Enable push notifications on this device first.');
  return api('/push/test', { token: auth.token, method: 'POST', body: { endpoint: subscription.endpoint } });
}
