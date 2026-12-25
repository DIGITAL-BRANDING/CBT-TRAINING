import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { api, downloadFile, messageOf } from './api';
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
type VerificationOrder = Order & { kind?: string; clientRequestId?: string; createdAt?: string; providerReference?: string | null; providerData?: unknown; hasVerificationSlip?: boolean };
type IdentityKind = 'nin' | 'bvn';
type PendingIdentityRequest = { signature: string; id: string };
const isOpenRequest = (status: string) => ['PROCESSING', 'PENDING', 'REVIEW'].includes(status);
const requestStorageKey = (userId: string, type: IdentityKind, code: string) => `kindness-identity-request:${userId}:${type}:${code}`;

export function verificationFields(value: unknown) {
  const rows: Array<{ label: string; value: string }> = [];
  const skip = /^(status|success|message|respcode|responsecode|respmsg|responsemessage|reference|providerreference|requestreference|requestid|pdf|pdfbase64|contenttype|token|secret|password)$/;
  const wrappers = new Set(['data', 'result', 'details', 'verification', 'userdata', 'user_data', 'identity']);
  function visit(current: unknown, path: string[] = [], depth = 0) {
    if (depth > 6 || rows.length >= 20 || !current || typeof current !== 'object') return;
    if (Array.isArray(current)) { current.forEach((item, index) => visit(item, [...path, `Item ${index + 1}`], depth + 1)); return; }
    for (const [key, child] of Object.entries(current as Record<string, unknown>)) {
      const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (skip.test(normalized) || /photo|image|selfie|fingerprint|base64|binary|signature|encrypted/.test(normalized)) continue;
      const label = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_.-]+/g, ' ').replace(/\s+/g, ' ').trim();
      const next = wrappers.has(normalized) ? path : [...path, label.replace(/\b[a-z]/g, char => char.toUpperCase()).replace(/\b(Bvn|Nin|Ngn|Dob|Lga)\b/g, word => word.toUpperCase())];
      if (typeof child === 'string' && child.trim()) rows.push({ label: next.join(' · ') || label, value: child.trim() });
      else if (typeof child === 'number' || typeof child === 'boolean') rows.push({ label: next.join(' · ') || label, value: String(child) });
      else if (child && typeof child === 'object') visit(child, next, depth + 1);
      if (rows.length >= 20) break;
    }
  }
  visit(value);
  return rows;
}

function inputKind(code: IdentityServiceCode) {
  if (code.startsWith('BVN_')) return 'bvn';
  if (code === 'NIN_BY_DEMOGRAPHIC') return 'demographic';
  if (code.includes('_BY_PHONE')) return 'phone';
  return 'nin';
}

export function IdentityServicesPage({ auth, onAuth, type }: { auth: AuthState | null; onAuth: () => void; type?: IdentityKind }) {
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
  const [latestOrder, setLatestOrder] = useState<VerificationOrder | null>(null);
  const [orderBusy, setOrderBusy] = useState(false);
  const [slipNotice, setSlipNotice] = useState('');
  const requestRef = useRef<PendingIdentityRequest | null>(null);
  useEffect(() => {
    let live = true;
    api<{ configured: boolean; services: Service[] }>('/student-services/identity-services')
      .then(result => {
        if (!live) return;
        const list = result.services || [];
        const scoped = type === 'bvn' ? list.filter(item => item.code.startsWith('BVN_'))
          : type === 'nin' ? list.filter(item => !item.code.startsWith('BVN_')) : list;
        setConfigured(result.configured); setServices(list); setServiceCode(scoped[0]?.code || '');
      })
      .catch(e => { if (live) setError(messageOf(e)); });
    return () => { live = false; };
  }, [type]);
  useEffect(() => {
    if (!auth || !type) { setLatestOrder(null); return; }
    let live = true;
    api<VerificationOrder[]>('/student-services/orders', { token: auth.token })
      .then(orders => {
        if (!live) return;
        const matching = orders.filter(order => order.kind === 'IDENTITY' && (type === 'bvn'
          ? String(order.details.identityService || '').startsWith('BVN_')
          : !String(order.details.identityService || '').startsWith('BVN_')));
        const latest = matching.find(order => isOpenRequest(order.status)) || matching[0];
        setLatestOrder(latest || null);
        const openOrder = matching.find(order => isOpenRequest(order.status) && order.clientRequestId);
        if (openOrder?.clientRequestId) {
          const code = String(openOrder.details.identityService || '');
          sessionStorage.setItem(requestStorageKey(auth.user.id, type, code), openOrder.clientRequestId);
          requestRef.current = { signature: '', id: openOrder.clientRequestId };
        }
        const openCodes = new Set(matching.filter(order => isOpenRequest(order.status)).map(order => String(order.details.identityService || '')));
        matching.filter(order => !isOpenRequest(order.status) && order.clientRequestId && !openCodes.has(String(order.details.identityService || ''))).forEach(order => {
          sessionStorage.removeItem(requestStorageKey(auth.user.id, type, String(order.details.identityService || '')));
        });
      })
      .catch(() => { if (live) setLatestOrder(null); });
    return () => { live = false; };
  }, [auth?.token, type]);
  const scopedServices = useMemo(() => type === 'bvn' ? services.filter(item => item.code.startsWith('BVN_'))
    : type === 'nin' ? services.filter(item => !item.code.startsWith('BVN_')) : services, [services, type]);
  const selected = useMemo(() => scopedServices.find(item => item.code === serviceCode), [scopedServices, serviceCode]);
  const kind = serviceCode ? inputKind(serviceCode) : '';
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!auth) { onAuth(); return; }
    if (!serviceCode) return;
    if (latestOrder && latestOrder.details.identityService === serviceCode && isOpenRequest(latestOrder.status)) {
      setMessage('A request for this service is already processing. Check its status here or in My service orders before making another one.');
      return;
    }
    setBusy(true); setError(''); setMessage('');
    const request = { kind: 'IDENTITY', identityService: serviceCode,
      ...(kind === 'nin' ? { nin } : {}), ...(kind === 'phone' ? { identityPhone: phone } : {}), ...(kind === 'bvn' ? { bvn } : {}),
      ...(kind === 'demographic' ? { firstName, lastName, dob, ...(gender ? { gender } : {}) } : {}) };
    const signature = JSON.stringify(request);
    const storageKey = requestStorageKey(auth.user.id, type || 'nin', serviceCode);
    const savedId = sessionStorage.getItem(storageKey);
    if (savedId) requestRef.current = { signature, id: savedId };
    else if (!requestRef.current || requestRef.current.signature !== signature) {
      requestRef.current = { signature, id: crypto.randomUUID() };
    }
    const clientRequestId = requestRef.current.id;
    sessionStorage.setItem(storageKey, clientRequestId);
    const body = { ...request, clientRequestId };
    try {
      const order = await api<VerificationOrder>('/student-services/orders', { token: auth.token, method: 'POST', body, timeoutMs: 210_000 });
      const name = type === 'bvn' ? 'BVN' : 'NIN';
      setLatestOrder(order);
      setSlipNotice('');
      setMessage(order.status === 'COMPLETED'
        ? name + ' verification succeeded. Download the printable slip below; if it is not ready yet, the saved transaction is in My service orders.'
        : 'Request saved. Check the status below or in My service orders before trying again; repeating this request will use the same order.');
      if (order.status === 'COMPLETED' || order.status === 'DECLINED') {
        requestRef.current = null;
        sessionStorage.removeItem(storageKey);
        setNin(''); setPhone(''); setBvn(''); setFirstName(''); setLastName(''); setDob(''); setGender('');
      } else sessionStorage.setItem(storageKey, clientRequestId);
      window.dispatchEvent(new Event('kindness-service-orders'));
    } catch (e) {
      const failureMessage = messageOf(e);
      try {
        const orders = await api<VerificationOrder[]>('/student-services/orders', { token: auth.token });
        const saved = orders.find(order => order.clientRequestId === clientRequestId);
        if (saved) {
          setLatestOrder(saved);
          setSlipNotice('Your request was saved even though the confirmation timed out. Check the status here or in My service orders before retrying.');
          setMessage('We found your existing request. No new order was created.');
          if (saved.status === 'DECLINED' || saved.status === 'COMPLETED') {
            requestRef.current = null;
            sessionStorage.removeItem(storageKey);
          } else sessionStorage.setItem(storageKey, clientRequestId);
          window.dispatchEvent(new Event('kindness-service-orders'));
        } else setError(failureMessage);
      } catch { setError(failureMessage); }
    }
    finally { setBusy(false); }
  }

  async function refreshLatestOrder() {
    if (!auth || !latestOrder) return;
    setOrderBusy(true); setError(''); setSlipNotice('');
    try {
      const retry = latestOrder.status === 'REVIEW' && !latestOrder.providerReference;
      const next = await api<VerificationOrder>('/student-services/orders/' + latestOrder.id + (retry ? '/retry' : '/refresh'), { token: auth.token, method: 'POST', timeoutMs: 210_000 });
      setLatestOrder(next);
      if (!isOpenRequest(next.status)) {
        const code = String(next.details.identityService || '');
        sessionStorage.removeItem(requestStorageKey(auth.user.id, type || 'nin', code));
        if (requestRef.current?.id === next.clientRequestId) requestRef.current = null;
      }
      setMessage(next.status === 'COMPLETED'
        ? 'Verification completed. Try the PDF download below; if the slip is not available yet, your transaction is saved in My service orders.'
        : 'The request is still processing. You can refresh this status again shortly.');
      window.dispatchEvent(new Event('kindness-service-orders'));
    } catch (e) { setError(messageOf(e)); }
    finally { setOrderBusy(false); }
  }

  async function downloadLatestSlip() {
    if (!auth || !latestOrder) return;
    setOrderBusy(true); setError(''); setSlipNotice('');
    try { await downloadFile('/student-services/orders/' + latestOrder.id + '/verification-slip', auth.token, (type || 'nin') + '-verification-slip.pdf'); }
    catch (e) { setSlipNotice('Verification succeeded, but the printable slip is not available on this page yet. Your transaction history is saved in My service orders; open it there and try the download again. ' + messageOf(e)); }
    finally { setOrderBusy(false); }
  }

  if (!type) return <div className="content-page directory-page identity-page">
    <div className="page-title"><span className="eyebrow">IDENTITY SERVICES</span><h1>Verification services</h1><p>Choose the identity service you need. Each service has its own page and request form.</p></div>
    <div className="service-link-grid identity-category-grid">
      <a className="service-link" href="#/identity/nin"><span className="service-link-icon"><Icon name="user" size={22}/></span><span><strong>NIN verification</strong><small>Verify by NIN, registered phone number or demographic details.</small></span><Icon name="chevron" size={17}/></a>
      <a className="service-link" href="#/identity/bvn"><span className="service-link-icon"><Icon name="briefcase" size={22}/></span><span><strong>BVN verification</strong><small>Request a BVN verification slip from K-Tech.</small></span><Icon name="chevron" size={17}/></a>
    </div>
    <a className="text-button identity-orders-link" href="#/orders">View My service orders <Icon name="arrow" size={16}/></a>
  </div>;

  const title = type === 'nin' ? 'NIN verification' : 'BVN verification';
  const name = type === 'nin' ? 'NIN' : 'BVN';
  return <div className="content-page directory-page identity-page">
    <a className="text-button service-back" href="#/identity">← All verification services</a>
    <div className="page-title"><span className="eyebrow">IDENTITY SERVICES</span><h1>{title}</h1><p>{type === 'nin' ? 'Choose an NIN lookup or information slip service.' : 'Request a BVN verification slip using the registered 11-digit BVN.'}</p></div>
    <div className="identity-intro panel"><span className="service-link-icon"><Icon name={type === 'nin' ? 'user' : 'briefcase'} size={23}/></span><div><strong>Secure {name} service</strong><p>Use details you own or have permission to verify. Your identity number is encrypted in the order record.</p></div></div>
    {!configured && <p className="notice">K-Tech is not configured on the API yet. Ask the administrator to add the partner API key in Railway.</p>}
    {configured && !scopedServices.length && <p className="notice">No {name} services have a customer price yet. The administrator needs to configure the K-Tech service price in AdminJS.</p>}
    {!!scopedServices.length && <form className="panel commerce-form identity-form" onSubmit={e => { void submit(e); }}>
      <label className="control-field">{name} service<select value={serviceCode} onChange={e => setServiceCode(e.target.value as IdentityServiceCode)}>
        {scopedServices.map(item => <option key={item.code} value={item.code}>{item.label} · ₦{item.priceNaira.toLocaleString()}</option>)}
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
    {latestOrder && <section className="panel identity-order-result" aria-live="polite">
      <div className="identity-order-heading"><div><span className="eyebrow">{name} VERIFICATION</span><h2>{latestOrder.status === 'COMPLETED' ? 'Verification completed' : 'Verification request status'}</h2><p>Request {latestOrder.id.slice(0, 8)} · {latestOrder.status.replaceAll('_', ' ')}</p></div>
        <span className={'identity-order-state ' + (latestOrder.status === 'COMPLETED' ? 'complete' : '')}>{latestOrder.status.replaceAll('_', ' ')}</span></div>
      {latestOrder.status === 'COMPLETED' ? <>
        {verificationFields(latestOrder.providerData).length > 0 && <dl className="identity-result-fields">{verificationFields(latestOrder.providerData).map((field, index) => <div key={field.label + index}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>}
        <div className="identity-result-actions"><button className="button primary" type="button" disabled={orderBusy} onClick={() => { void downloadLatestSlip(); }}>{orderBusy ? 'Preparing PDF…' : 'Download printable PDF'} <Icon name="arrow" size={16}/></button><a className="button secondary" href="#/orders">View service order</a></div>
      </> : <div className="identity-result-actions"><p>K-Tech has not completed this request yet. Check status here; the slip will appear on this page.</p><button className="button secondary" type="button" disabled={orderBusy} onClick={() => { void refreshLatestOrder(); }}>{orderBusy ? 'Checking…' : 'Refresh verification status'} <Icon name="refresh" size={16}/></button></div>}
      {slipNotice && <p className="notice" role="status">{slipNotice} <a href="#/orders">Open My service orders</a></p>}
    </section>}
    {error && !scopedServices.length && <p className="error" role="alert">{error}</p>}
    <a className="text-button identity-orders-link" href="#/orders">View My service orders <Icon name="arrow" size={16}/></a>
  </div>;
}
