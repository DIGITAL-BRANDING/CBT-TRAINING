import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api, messageOf } from '../api';
import type { AuthState } from '../types';
import './learning.css';

export type PageProps = { auth: AuthState | null; onAuth: () => void };

export const naira = (kobo: number) => '₦' + (kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 });
export const day = (value: string) => new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
export const label = (value: string) => value.charAt(0) + value.slice(1).toLowerCase().replaceAll('_', ' ');

/** Loads a resource and reloads it on demand. Pass a null path to skip (for example when signed out). */
export function useResource<T>(path: string | null, token?: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    if (!path) { setData(null); return; }
    try { setData(await api<T>(path, { token })); setError(''); }
    catch (e) { setError(messageOf(e)); }
  }, [path, token]);
  useEffect(() => { setData(null); void reload(); }, [reload]);
  return { data, error, reload };
}

/** Runs one action at a time and reports how it went. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function run(action: () => Promise<unknown>, success = '') {
    setBusy(true); setMessage(''); setError('');
    try { await action(); setMessage(success); return true; }
    catch (e) { setError(messageOf(e)); return false; }
    finally { setBusy(false); }
  }
  return { busy, message, error, run };
}

export function Status({ message, error }: { message?: string; error?: string }) {
  return <>{message && <p className="notice" role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}</>;
}

export function Title({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{children}</p></div>;
}

export function SignInPrompt({ onAuth, children }: { onAuth: () => void; children: ReactNode }) {
  return <div className="panel lc-empty"><p>{children}</p><button className="button primary" onClick={onAuth}>Sign in</button></div>;
}

export function Tabs<T extends string>({ items, value, onChange }: { items: [T, string][]; value: T; onChange: (value: T) => void }) {
  return <div className="lc-tabs" role="group">{items.map(([key, text]) =>
    <button key={key} type="button" className={value === key ? 'selected' : ''} aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>)}</div>;
}
