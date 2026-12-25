import { useEffect, useState, type ReactNode } from 'react';
import { api, forgetOfflineLogin, hasOfflineLogin, messageOf, rememberOfflineLogin, signIn } from './api';
import type { AuthState, User } from './types';
import { BrandMark, Icon } from './visuals';
import { usePortalContent } from './PortalProvider';

type SignupRole = 'STUDENT' | 'TEACHER' | 'AGENT' | 'GUARDIAN';
const signupRoles: Array<{ value: SignupRole; title: string; description: string; icon: string }> = [
  { value: 'STUDENT', title: 'Student', description: 'Practise, learn and track progress', icon: 'book' },
  { value: 'TEACHER', title: 'Teacher', description: 'Teach students and manage lessons', icon: 'user' },
  { value: 'AGENT', title: 'Business owner / Reseller', description: 'Sell exam and digital services', icon: 'briefcase' },
  { value: 'GUARDIAN', title: 'Parent / Guardian', description: 'Support a learner and follow progress', icon: 'users' },
];

export function Modal({ title, children, onClose, preventClose = false }: { title: string; children: ReactNode; onClose: () => void; preventClose?: boolean }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape' && !preventClose) onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose, preventClose]);
  return <div className="modal-backdrop" onMouseDown={e => { if (!preventClose && e.target === e.currentTarget) onClose(); }}>
    <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-heading"><h2>{title}</h2><button className="icon-button" aria-label="Close" disabled={preventClose} onClick={onClose}><Icon name="close"/></button></div>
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
  const [showPassword, setShowPassword] = useState(false);
  const [rememberOffline, setRememberOffline] = useState(true);
  const [offlineReady, setOfflineReady] = useState(hasOfflineLogin);
  const [role, setRole] = useState<SignupRole>('STUDENT');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); const startedAt = Date.now(); setBusy(true); setError('');
    let completedAuth: AuthState | null = null;
    try {
      let auth: AuthState;
      if (register) {
        const response = await api<{ accessToken: string; refreshToken: string; user: User }>('/auth/register', { method: 'POST', body: { name: name.trim(), [identifier.includes('@') ? 'email' : 'phone']: identifier.trim(), password, role } });
        auth = { token: response.accessToken, refreshToken: response.refreshToken, user: response.user };
      } else {
        auth = await signIn(identifier.trim(), password, rememberOffline);
        if (auth.offline && !rememberOffline) { forgetOfflineLogin(); setOfflineReady(false); }
      }
      if (register) await rememberOfflineLogin(password, auth.user, rememberOffline);
      setOfflineReady(hasOfflineLogin());
      completedAuth = auth;
    } catch (e) { setError(messageOf(e)); }
    const visibleFor = Date.now() - startedAt;
    if (visibleFor < 650) await new Promise(resolve => window.setTimeout(resolve, 650 - visibleFor));
    setBusy(false);
    if (completedAuth) onSuccess(completedAuth);
  }
  return <Modal title={register ? 'Create your account' : 'Welcome back'} onClose={onClose} preventClose={busy}>
    <div className="auth-intro"><BrandMark size={38}/><p>{register ? 'Save your practice and track your progress.' : 'Sign in to continue your student workspace.'}</p></div>
    <form className="auth-form" onSubmit={submit}>
      {register && <label>Your name<input autoFocus required minLength={2} maxLength={80} value={name} onChange={e => setName(e.target.value)} placeholder="Full name"/></label>}
      {register && <fieldset className="signup-role-field"><legend>What best describes you?</legend><div className="signup-role-grid">{signupRoles.map(item => <button key={item.value} type="button" className={'signup-role-card' + (role === item.value ? ' selected' : '')} aria-pressed={role === item.value} onClick={() => setRole(item.value)}><span><Icon name={item.icon} size={18}/></span><strong>{item.title}</strong><small>{item.description}</small></button>)}</div></fieldset>}
      <label>Email or phone<input autoFocus={!register} required maxLength={120} value={identifier} onChange={e => setIdentifier(e.target.value)} placeholder="you@example.com or 080…"/></label>
      <label>Password<span className="password-field"><input type={showPassword ? 'text' : 'password'} required minLength={register ? 8 : 1} maxLength={72} autoComplete={register ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)}/><button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} title={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)}><Icon name={showPassword ? 'eye-off' : 'eye'} size={18}/></button></span></label>
      <label className="offline-login-option"><input type="checkbox" checked={rememberOffline} onChange={e => setRememberOffline(e.target.checked)}/><span>Remember this device for offline sign-in</span></label>
      <p className="offline-login-note">Offline access is for saved study material. Wallet, services and syncing still need internet.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button primary full" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'} <Icon name="arrow" size={17}/></button>
    </form>
    {!register && offlineReady && <button type="button" className="text-button offline-forget" onClick={() => { forgetOfflineLogin(); setOfflineReady(false); setRememberOffline(false); }}>Forget saved offline sign-in on this device</button>}
    <p className="auth-switch">{register ? 'Already have an account?' : `New to ${settings.siteName}?`} <button className="text-button" onClick={() => { setRegister(!register); setError(''); }}>{register ? 'Sign in' : 'Create account'}</button></p>
    {busy && <div className="auth-loading" role="status" aria-live="polite"><div className="auth-loading-card"><span className="auth-loading-mark"><BrandMark size={58}/><i/><i/><i/></span><strong>{register ? 'Creating your account' : 'Signing you in'}</strong><p>Getting your Kindness One workspace ready…</p><span className="auth-loading-dots"><i/><i/><i/></span><small>FORWARDED BY IMAM MUSA FAMILY</small></div></div>}
  </Modal>;
}
