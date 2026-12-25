import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api, messageOf } from './api';
import type { AuthState } from './types';
import { Icon } from './visuals';
import './service-directory.css';

type IdentityServiceCode =
  | 'NIN_BY_NIN_PREMIUM' | 'NIN_BY_NIN_STANDARD' | 'NIN_BY_NIN_REGULAR' | 'NIN_BY_NIN_VNIN'
  | 'NIN_BY_PHONE_PREMIUM' | 'NIN_BY_PHONE_STANDARD' | 'NIN_BY_PHONE_REGULAR'
  | 'NIN_PERSONAL_INFO_BY_NIN' | 'NIN_PERSONAL_INFO_BY_PHONE' | 'NIN_BY_DEMOGRAPHIC'
  | 'BVN_SLIP_PREMIUM' | 'BVN_SLIP_STANDARD';
type Service = { code: IdentityServiceCode; label: string; priceNaira: number };
type Order = { id: string; status: string; details: Record<string, string | number | null> };

function inputKind(code: IdentityServiceCode) {
  if (code.startsWith('BVN_')) return 'bvn';
  if (code === 'NIN_BY_DEMOGRAPHIC') return 'demographic';
  if (code.includes('_BY_PHONE')) return 'phone';
  return 'nin';
}

export function IdentityServicesPage({ auth, onAuth }: { auth: AuthState | null; onAuth: () => void }) {
  const [services, setServices] = useState<Service[]>([]);
  const [configured, setConfigured] = useState(false);
  const [serviceCode, setServiceCode] = useState<IdentityServiceCode | ''>('');
  const [nin, setNin] = useState('');
  const [phone, setPhone] = useState('');
  const [bvn, setBvn] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    api<{ configured: boolean; services: Service[] }>('/student-services/identity-services')
      .then(result => { if (live) { setConfigured(result.configured); setServices(result.services || []); setServiceCode(result.services?.[0]?.code || ''); } })
      .catch(e => { if (live) setError(messageOf(e)); });
    return () => { live = false; };
  }, []);
  const selected = useMemo(() => services.find(item => item.code === serviceCode), [services, serviceCode]);
  const kind = serviceCode ? inputKind(serviceCode) : '';
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!auth) { onAuth(); return; }
    if (!serviceCode) return;
    setBusy(true); setError(''); setMessage('');
    const body = { clientRequestId: crypto.randomUUID(), kind: 'IDENTITY', identityService: serviceCode,
      ...(kind === 'nin' ? { nin } : {}), ...(kind === 'phone' ? { identityPhone: phone } : {}), ...(kind === 'bvn' ? { bvn } : {}),
      ...(kind === 'demographic' ? { firstName, lastName, dob, ...(gender ? { gender } : {}) } : {}) };
    try {
      const order = await api<Order>('/student-services/orders', { token: auth.token, method: 'POST', body });
      setMessage(order.status === 'COMPLETED' ? 'Verification completed. Open My service orders to view your result.' : 'Request sent to K-Tech. Open My service orders to check its status.');
      setNin(''); setPhone(''); setBvn(''); setFirstName(''); setLastName(''); setDob(''); setGender('');
      window.dispatchEvent(new Event('kindness-service-orders'));
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }
  return <div className="content-page directory-page identity-page">
    <div className="page-title"><span className="eyebrow">IDENTITY SERVICES</span><h1>NIN &amp; BVN verification</h1><p>Run a K-Tech identity verification or request a BVN verification slip from your wallet.</p></div>
    <div className="identity-intro panel"><span className="service-link-icon"><Icon name="user" size={23}/></span><div><strong>Choose a verification service</strong><p>Use details you own or have permission to verify. Your NIN and BVN are encrypted in the order record.</p></div></div>
    {!configured && <p className="notice">K-Tech is not configured on the API yet. Ask the administrator to add the partner API key in Railway.</p>}
    {configured && !services.length && <p className="notice">No NIN/BVN services have a student price yet. The administrator needs to configure the K-Tech service prices in Railway.</p>}
    {!!services.length && <form className="panel commerce-form identity-form" onSubmit={e => { void submit(e); }}>
      <label className="control-field">Verification service<select value={serviceCode} onChange={e => setServiceCode(e.target.value as IdentityServiceCode)}>
        {services.map(item => <option key={item.code} value={item.code}>{item.label} · ₦{item.priceNaira.toLocaleString()}</option>)}
      </select></label>
      {kind === 'nin' && <label className="control-field">11-digit NIN<input inputMode="numeric" autoComplete="off" maxLength={11} pattern="[0-9]{11}" value={nin} onChange={e => setNin(e.target.value.replace(/\D/g, '').slice(0, 11))} placeholder="Enter NIN" required/></label>}
      {kind === 'phone' && <label className="control-field">Phone registered to NIN<input type="tel" inputMode="tel" autoComplete="tel-national" maxLength={11} pattern="0[789][0-9]{9}" value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))} placeholder="08012345678" required/></label>}
      {kind === 'bvn' && <label className="control-field">11-digit BVN<input inputMode="numeric" autoComplete="off" maxLength={11} pattern="[0-9]{11}" value={bvn} onChange={e => setBvn(e.target.value.replace(/\D/g, '').slice(0, 11))} placeholder="Enter BVN" required/></label>}
      {kind === 'demographic' && <div className="identity-form-grid">
        <label className="control-field">First name<input autoComplete="given-name" minLength={2} maxLength={80} value={firstName} onChange={e => setFirstName(e.target.value)} required/></label>
        <label className="control-field">Last name<input autoComplete="family-name" minLength={2} maxLength={80} value={lastName} onChange={e => setLastName(e.target.value)} required/></label>
        <label className="control-field">Date of birth<input type="date" value={dob} onChange={e => setDob(e.target.value)} required/></label>
        <label className="control-field">Gender<select value={gender} onChange={e => setGender(e.target.value)}><option value="">Choose if known</option><option value="MALE">Male</option><option value="FEMALE">Female</option></select></label>
      </div>}
      {selected && <div className="identity-price"><span>Amount from wallet</span><strong>₦{selected.priceNaira.toLocaleString()}</strong></div>}
      {message && <p className="notice" role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}
      <button className="button primary" disabled={busy || !selected}>{busy ? 'Sending to K-Tech…' : auth ? 'Verify · ₦' + (selected?.priceNaira.toLocaleString() || '0') : 'Sign in to verify'} <Icon name="arrow" size={16}/></button>
      <small>The service price is deducted from your Kindness One wallet. A rejected provider request is refunded automatically.</small>
    </form>}
    <a className="text-button identity-orders-link" href="#/orders">View My service orders <Icon name="arrow" size={16}/></a>
  </div>;
}
