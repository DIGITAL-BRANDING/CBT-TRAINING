import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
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

export function NotificationCenter({ auth }: { auth: AuthState }) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [popup, setPopup] = useState<NotificationItem | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [permission, setPermission] = useState<NotificationPermission>(() => typeof Notification === 'undefined' ? 'denied' : Notification.permission);
  const [error, setError] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);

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
        if (!initial && document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            const options = { body: newest.message, tag: 'kindness-' + newest.id, data: { href: newest.href } };
            const openUpdate = () => { window.focus(); if (newest.href?.startsWith('#/')) window.location.hash = newest.href.slice(1); };
            if ('serviceWorker' in navigator) void navigator.serviceWorker.ready.then(registration => registration.showNotification(newest.title, options)).catch(() => {
              const notice = new Notification(newest.title, options); notice.onclick = () => { openUpdate(); notice.close(); };
            });
            else { const notice = new Notification(newest.title, options); notice.onclick = () => { openUpdate(); notice.close(); }; }
          } catch { /* In-page popup remains available if the browser blocks system alerts. */ }
        }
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

  async function openInbox() {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try { setPermission(await Notification.requestPermission()); } catch { /* The in-app alert does not need browser permission. */ }
    }
    setOpen(value => !value); setPopup(null);
  }

  function closePopup() { setPopup(null); }

  return <div className="notification-center" ref={panelRef}>
    <button className="notification-bell" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={open} onClick={() => { void openInbox(); }}>
      <Icon name="bell" size={20}/>{unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
    </button>
    {open && <section className="notification-panel" aria-label="Notifications">
      <header><div><strong>Notifications</strong><small>{unreadCount ? `${unreadCount} unread` : 'You are all caught up'}</small></div>
        {unreadCount > 0 && <button className="notification-mark-all" onClick={() => { void markAllRead(); }}>Mark all read</button>}
      </header>
      {permission === 'denied' && <p className="notification-status">Browser alerts are blocked. In-app notifications still work; allow notifications for this site in your browser settings to receive system alerts.</p>}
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
