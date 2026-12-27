import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { disablePush, enablePush, pushConfig, pushInviteSeen, pushSupported, restorePush, setPushInviteSeen, testPush } from './push';
import type { AuthState } from './types';
import { Icon } from './visuals';
import './notifications.css';

type NotificationItem = { id: string; title: string; message: string; kind: string; href: string | null; createdAt: string; read: boolean };
type NotificationResponse = { unreadCount: number; items: NotificationItem[] };

const popupKey = (userId: string) => `kindness-notification-popup:${userId}`;
const readKey = (userId: string) => `kindness-notification-read:${userId}`;
function localReads(userId: string): string[] {
  try { const value = JSON.parse(localStorage.getItem(readKey(userId)) || '[]'); return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []; }
  catch { return []; }
}
function saveLocalReads(userId: string, ids: string[]) {
  try { localStorage.setItem(readKey(userId), JSON.stringify([...new Set(ids)].slice(-200))); } catch { /* The inbox remains usable for this visit. */ }
}
const when = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
};

export function NotificationCenter({ auth, promptOnDashboard = false }: { auth: AuthState; promptOnDashboard?: boolean }) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [popup, setPopup] = useState<NotificationItem | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [pushKey, setPushKey] = useState<string | null>(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushMessage, setPushMessage] = useState('');
  const [pushReady, setPushReady] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [error, setError] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const inviteRef = useRef<HTMLDialogElement>(null);

  const refresh = useCallback(async (initial = false) => {
    try {
      const response = await api<NotificationResponse>('/notifications', { token: auth.token, timeoutMs: 10000 });
      setError('');
      let reads = localReads(auth.user.id);
      if (online && !auth.offline && reads.length) {
        const settled = await Promise.allSettled(reads.map(id => api(`/notifications/${id}/read`, { token: auth.token, method: 'POST' })));
        reads = reads.filter((_, index) => settled[index].status === 'rejected');
        saveLocalReads(auth.user.id, reads);
      }
      const merged = (response.items || []).map(item => item.read ? item : reads.includes(item.id) ? { ...item, read: true } : item);
      setItems(merged); setUnreadCount(merged.filter(item => !item.read).length);
      const newest = response.items?.[0];
      if (!newest) return;
      const key = popupKey(auth.user.id);
      let shown = '';
      try { shown = localStorage.getItem(key) || ''; } catch { /* Popup can still display for this visit. */ }
      const recentUnread = !newest.read && Date.now() - Date.parse(newest.createdAt) < 24 * 60 * 60 * 1000;
      if (newest.id !== shown && (shown || (initial && recentUnread))) {
        setPopup(newest);
        try { localStorage.setItem(key, newest.id); } catch { /* Avoid repeat popups where storage is available. */ }
      }
      else if (initial && !shown) {
        // Save an old notification as the baseline without surprising users with the backlog.
        try { localStorage.setItem(key, newest.id); } catch { /* Storage may be disabled. */ }
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load notifications.'); }
  }, [auth.offline, auth.token, auth.user.id, online]);

  useEffect(() => {
    const onOnline = () => setOnline(true); const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline); window.addEventListener('offline', onOffline);
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline); };
  }, []);
  useEffect(() => {
    void refresh(true);
    const interval = window.setInterval(() => { void refresh(); }, 30000);
    return () => window.clearInterval(interval);
  }, [refresh]);
  useEffect(() => {
    if (!online || auth.offline || !auth.token) return;
    let active = true;
    void pushConfig(auth).then(async config => {
      if (!active) return;
      setPushKey(config.enabled ? config.publicKey : null);
      const enabled = config.enabled && pushSupported() ? await restorePush(auth) : false;
      if (active) { setPushEnabled(enabled); setPushReady(!!config.enabled && !!config.publicKey); }
    }).catch(() => { /* The inbox remains available if push setup cannot be reached. */ });
    return () => { active = false; };
  }, [auth, online]);
  useEffect(() => {
    if (promptOnDashboard && pushSupported() && pushReady && !pushEnabled && online && !auth.offline && !pushInviteSeen(auth.user.id)) setInviteOpen(true);
    else setInviteOpen(false);
  }, [promptOnDashboard, pushReady, pushEnabled, online, auth.offline, auth.user.id]);
  useEffect(() => {
    const dialog = inviteRef.current;
    if (inviteOpen && dialog && !dialog.open) dialog.showModal();
  }, [inviteOpen]);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => { if (event.data?.type === 'kindness-push') void refresh(); };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [refresh]);
  useEffect(() => {
    if (!popup) return;
    const timer = window.setTimeout(() => setPopup(null), 8500);
    return () => window.clearTimeout(timer);
  }, [popup]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!panelRef.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);

  async function markRead(item: NotificationItem) {
    if (!item.read) {
      setItems(current => current.map(row => row.id === item.id ? { ...row, read: true } : row));
      setUnreadCount(value => Math.max(0, value - 1));
      const local = localReads(auth.user.id);
      if (!online || auth.offline) saveLocalReads(auth.user.id, [...local, item.id]);
      else try {
        await api(`/notifications/${item.id}/read`, { token: auth.token, method: 'POST' });
        saveLocalReads(auth.user.id, local.filter(id => id !== item.id));
      } catch {
        // Preserve the user's action during a dropped connection and replay it after reconnect.
        saveLocalReads(auth.user.id, [...local, item.id]);
      }
    }
    setOpen(false); setPopup(null);
    if (item.href?.startsWith('#/')) window.location.hash = item.href.slice(1);
  }

  async function markAllRead() {
    const unread = items.filter(item => !item.read).map(item => item.id);
    setItems(current => current.map(item => ({ ...item, read: true }))); setUnreadCount(0);
    if (!online || auth.offline) { saveLocalReads(auth.user.id, [...localReads(auth.user.id), ...unread]); return; }
    try { await api('/notifications/read-all', { token: auth.token, method: 'POST' }); saveLocalReads(auth.user.id, []); }
    catch { saveLocalReads(auth.user.id, [...localReads(auth.user.id), ...unread]); }
  }

  async function changePush(action: 'enable' | 'disable' | 'test') {
    setPushBusy(true); setPushMessage('');
    try {
      if (action === 'enable' && pushKey) {
        await enablePush(auth, pushKey); setPushEnabled(true); setPushMessage('Push notifications are enabled on this device.');
        setPushInviteSeen(auth.user.id, true); setInviteOpen(false);
      }
      if (action === 'disable') { await disablePush(auth); setPushEnabled(false); setPushMessage('Push notifications are disabled on this device.'); }
      if (action === 'test') { await testPush(auth); setPushMessage('Test notification sent to the browser push service.'); }
    } catch (reason) { setPushMessage(reason instanceof Error ? reason.message : 'Push setup could not be completed.'); }
    finally { setPushBusy(false); }
  }

  function closePopup() { setPopup(null); }
  function dismissInvite() { setPushInviteSeen(auth.user.id, true); setInviteOpen(false); setPushMessage(''); }

  return <div className="notification-center" ref={panelRef}>
    {inviteOpen && <dialog ref={inviteRef} className="push-invite" aria-labelledby="push-invite-title" onCancel={event => { event.preventDefault(); dismissInvite(); }}>
      <span className="push-invite-icon"><Icon name="bell" size={25}/></span>
      <h2 id="push-invite-title">Stay up to date</h2>
      <p>Enable push notifications on this device to receive education news and platform updates, even when Kindness One is closed.</p>
      {!pushSupported() && <p className="push-invite-note">This browser does not support push here. On iPhone or iPad, add Kindness One to the Home Screen and open it there.</p>}
      {typeof Notification !== 'undefined' && Notification.permission === 'denied' && <p className="push-invite-note">Notifications are blocked. Allow them in your browser settings first.</p>}
      {pushMessage && <p className="push-invite-note" role="status">{pushMessage}</p>}
      <div className="push-invite-actions">
        {pushSupported() && typeof Notification !== 'undefined' && Notification.permission !== 'denied' && <button className="push-invite-enable" disabled={pushBusy} onClick={() => { void changePush('enable'); }}>{pushBusy ? 'Enabling…' : 'Enable notifications'}</button>}
        <button disabled={pushBusy} onClick={dismissInvite}>Not now</button>
      </div>
    </dialog>}
    <button className="notification-bell" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={open} onClick={() => { setOpen(value => !value); setPopup(null); }}>
      <Icon name="bell" size={20}/>{unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
    </button>
    {open && <section className="notification-panel" aria-label="Notifications">
      <header><div><strong>Notifications</strong><small>{unreadCount ? `${unreadCount} unread` : 'You are all caught up'}</small></div>
        {unreadCount > 0 && <button className="notification-mark-all" onClick={() => { void markAllRead(); }}>Mark all read</button>}
      </header>
      <div className="notification-push">
        <strong>Device push notifications</strong>
        <small>{!pushSupported() ? 'Use a supported browser. On iPhone or iPad, add the app to your Home Screen first.' : pushEnabled ? 'Enabled on this device' : 'Receive updates even when the app is closed.'}</small>
        {pushSupported() && pushKey && <div>{pushEnabled ? <><button disabled={pushBusy || !online} onClick={() => { void changePush('test'); }}>Send test</button><button disabled={pushBusy} onClick={() => { void changePush('disable'); }}>Disable</button></> : <button disabled={pushBusy || !online || auth.offline} onClick={() => { void changePush('enable'); }}>Enable push</button>}</div>}
        {typeof Notification !== 'undefined' && Notification.permission === 'denied' && <small>Allow notifications for this site in your browser settings to receive system alerts.</small>}
        {pushMessage && <small role="status">{pushMessage}</small>}
      </div>
      {error && <p className="notification-status" role="status">{error} <button onClick={() => { void refresh(); }}>Retry</button></p>}
      {(auth.offline || !online) && <p className="notification-status">Showing saved notifications. New updates will load when you reconnect.</p>}
      <div className="notification-list">{items.length ? items.map(item => <button key={item.id} className={'notification-item' + (item.read ? '' : ' unread')} onClick={() => { void markRead(item); }}>
        <span className="notification-item-head"><strong>{item.title}</strong><small>{when(item.createdAt)}</small></span>
        <span>{item.message}</span><small className="notification-kind">{item.kind.toLowerCase().replaceAll('_', ' ')}</small>
      </button>) : <p className="notification-empty">No announcements yet. New news and platform updates will show here.</p>}</div>
    </section>}
    {popup && !open && <div className="notification-popup" role="status" aria-live="polite">
      <span className="notification-popup-mark"><Icon name="bell" size={17}/></span>
      <button className="notification-popup-close" aria-label="Dismiss notification" onClick={closePopup}><Icon name="close" size={16}/></button>
      <small>NEW UPDATE · {popup.kind}</small><strong>{popup.title}</strong><p>{popup.message}</p>
      <button className="notification-popup-open" onClick={() => { void markRead(popup); }}>View update <Icon name="arrow" size={15}/></button>
    </div>}
  </div>;
}
