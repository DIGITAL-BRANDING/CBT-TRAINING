import { useEffect, useState, type ReactNode } from 'react';
import { api, messageOf, signIn } from './api';
import type { AuthState, User } from './types';
import { BrandMark, Icon } from './visuals';
import { usePortalContent } from './PortalProvider';

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-heading"><h2>{title}</h2><button className="icon-button" aria-label="Close" onClick={onClose}><Icon name="close"/></button></div>
      {children}
    </div>
  </div>;
}
export function AuthDialog({ onClose, onSuccess, initialMode = 'login' }: { onClose: () => void; onSuccess: (auth: AuthState) => void; initialMode?: 'login' | 'register' }) {
  const { settings } = usePortalContent();
  const [register, setRegister] = useState(initialMode === 'register');
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      let auth: AuthState;
      if (register) {
        const response = await api<{ accessToken: string; refreshToken: string; user: User }>('/auth/register', { method: 'POST', body: { name: name.trim(), [identifier.includes('@') ? 'email' : 'phone']: identifier.trim(), password } });
        auth = { token: response.accessToken, refreshToken: response.refreshToken, user: response.user };
      } else {
        auth = await signIn(identifier.trim(), password);
      }
      onSuccess(auth);
    } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  }
  return <Modal title={register ? 'Create your account' : 'Welcome back'} onClose={onClose}>
    <div className="auth-intro"><BrandMark size={38}/><p>{register ? 'Save your practice and track your progress.' : 'Sign in to continue your student workspace.'}</p></div>
    <form className="auth-form" onSubmit={submit}>
      {register && <label>Your name<input autoFocus required minLength={2} maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder="Full name"/></label>}
      <label>Email or phone<input autoFocus={!register} required maxLength={120} value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="you@example.com or 080…"/></label>
      <label>Password<input type="password" required minLength={register ? 8 : 1} maxLength={72} autoComplete={register ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)}/></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary full" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'} <Icon name="arrow" size={17}/></button>
    </form>
    <p className="auth-switch">{register ? 'Already have an account?' : `New to ${settings.siteName}?`} <button className="text-button" onClick={() => { setRegister(!register); setError(''); }}>{register ? 'Sign in' : 'Create account'}</button></p>
  </Modal>;
}
