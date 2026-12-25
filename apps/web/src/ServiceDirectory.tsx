import { useEffect, useState, type FormEvent } from 'react';
import { api, downloadFile, messageOf } from './api';
import type { AuthState } from './types';
import { BoardLogo } from './BoardArtwork';
import { usePortalContent } from './PortalProvider';
import { tokenBoards, tokenPath } from './result-services';
import { Icon } from './visuals';
import './service-directory.css';

type Network = 'MTN' | 'GLO' | 'AIRTEL' | '9MOBILE';
type Plan = { id: string; name: string; price: number | null };
type Order = { id: string; kind: 'AIRTIME' | 'DATA' | 'JAMB' | 'PIN' | 'IDENTITY'; status: string; details: Record<string, string | number | null>; createdAt: string; providerReference?: string | null; providerData?: { data?: unknown } | null; hasVerificationSlip?: boolean };
type ResultPinPrice = { examType: string; label: string; unitPrice: number; inStock: number; isActive: boolean };
const networks: Network[] = ['MTN', 'GLO', 'AIRTEL', '9MOBILE'];
const jambOptions = [
  ['cbt_practice_software', 'CBT practice software'], ['original_result', 'Original result'], ['admission_letter', 'Admission letter'],
  ['exam_slip', 'Examination slip'], ['result_slip', 'Result slip'], ['admission_status', 'Admission status'],
  ['reprint_registration_slip', 'Reprint registration slip'], ['reprint_change_of_course_slip', 'Reprint change of course slip'],
  ['reprint_original_result_slip', 'Reprint original result slip'], ['caps_score_screenshot', 'CAPS score screenshot'],
  ['retrieve_jamb_email', 'Retrieve JAMB email'], ['check_olevel_upload', 'Check O’Level upload'],
  ['reprint_indemnity_form', 'Reprint indemnity form'], ['check_transfer_approval', 'Check transfer approval'],
];

export function ExamPinsPage({ auth, onAuth }: { auth: AuthState | null; onAuth: () => void }) {
  const { services } = usePortalContent();
  const boards = tokenBoards.filter(board => services.showTokens && services.tokens[board].visible);
  return <div className="content-page directory-page">
    <div className="page-title"><span className="eyebrow">EXAM SERVICES</span><h1>Buy exam PINs</h1><p>Explore result checking PINs for WAEC, NECO, NABTEB and NBAIS.</p></div>
    <p className="notice">Genuine result checking tokens are purchased directly from K-Tech and delivered to My service orders.</p>
    {boards.length ? <div className="pin-grid">{boards.map(board => <article className="pin-card" key={board}>
      <div className="pin-art"><img src={'/images/results/' + board.toLowerCase() + '-card.png'} alt={board + ' result checker sample'} loading="lazy"/><span className="pin-art-icon"><Icon name="clipboard" size={20}/></span></div>
      <div className="pin-card-body"><div className="pin-card-title"><BoardLogo board={board}/><h2>{board} result checker</h2></div>
        <ResultTokenPurchasePanel board={board} auth={auth} onAuth={onAuth}/>
        <a className="text-button" href={tokenPath(board)}>View token details <Icon name="arrow" size={16}/></a>
      </div>
    </article>)}</div> : <div className="panel service-detail"><h2>No PINs listed</h2><p>PIN services are currently hidden from the directory.</p></div>}
  </div>;
}

export function ResultTokenPurchasePanel({ board, auth, onAuth }: { board: 'WAEC' | 'NECO' | 'NABTEB' | 'NBAIS'; auth: AuthState | null; onAuth: () => void }) {
  const [price, setPrice] = useState<ResultPinPrice>();
  const [quantity, setQuantity] = useState('1');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api<{ prices: ResultPinPrice[] }>('/student-services/result-pins/prices')
      .then(result => { if (active) setPrice(result.prices.find(item => item.examType === board)); })
      .catch(e => { if (active) setError(messageOf(e)); });
    return () => { active = false; };
  }, [board]);
  async function buy() {
    if (!auth) { onAuth(); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const order = await api<Order>('/student-services/orders', { token: auth.token, method: 'POST', body: {
        clientRequestId: crypto.randomUUID(), kind: 'PIN', examType: board, quantity: Number(quantity),
      } });
      setMessage(order.status === 'COMPLETED' ? 'Purchase complete. Open My service orders to view your PIN.' : 'Purchase sent to K-Tech. Open My service orders to check the result.');
      window.dispatchEvent(new Event('kindness-service-orders'));
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }
  const totalPrice = (price?.unitPrice || 0) * Number(quantity);
  return <div className="result-pin-buy">
    <div className="pin-meta"><strong>{price?.unitPrice ? '₦' + price.unitPrice.toLocaleString() : 'Loading price…'}</strong><span>{price ? price.inStock > 0 && price.isActive ? price.inStock + ' in stock' : 'Unavailable' : 'K-Tech price'}</span></div>
    <label className="control-field">Quantity<select value={quantity} onChange={e => setQuantity(e.target.value)} disabled={!price?.isActive || !price.inStock}>
      {Array.from({ length: Math.min(10, price?.inStock || 1) }, (_, i) => i + 1).map(value => <option key={value} value={value}>{value}</option>)}
    </select></label>
    {price && <p className="result-pin-total">Total · ₦{totalPrice.toLocaleString()}</p>}
    <OrderNotice message={message} error={error}/>
    <button className="button primary" onClick={() => { void buy(); }} disabled={busy || !price?.isActive || !price.inStock}>{busy ? 'Sending to K-Tech…' : auth ? 'Buy PIN · ₦' + totalPrice.toLocaleString() : 'Sign in to buy'} <Icon name="arrow" size={16}/></button>
  </div>;
}

function OrderNotice({ message, error }: { message: string; error: string }) {
  return <>{message && <p className="notice" role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}</>;
}

function VtuOrderForm({ category, auth, onAuth }: { category: string; auth: AuthState | null; onAuth: () => void }) {
  const [network, setNetwork] = useState<Network>('MTN');
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [planId, setPlanId] = useState('');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [feePercent, setFeePercent] = useState(0);
  useEffect(() => { api<{ airtimePercent: number }>('/pricing').then(p => setFeePercent(p.airtimePercent || 0)).catch(() => {}); }, []);
  useEffect(() => {
    if (category !== 'data') return;
    let active = true;
    setLoadingPlans(true); setPlans([]); setPlanId('');
    api<{ plans: Plan[] }>('/student-services/data-plans/' + network).then(result => { if (active) setPlans(result.plans || []); })
      .catch(e => { if (active) setError(messageOf(e)); }).finally(() => { if (active) setLoadingPlans(false); });
    return () => { active = false; };
  }, [category, network]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!auth) { onAuth(); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const payload = category === 'data' ? { network, phone, planId } : { network, phone, amount: Number(amount) };
      const order = await api<Order>('/student-services/orders', { token: auth.token, method: 'POST', body: { clientRequestId: crypto.randomUUID(), kind: category === 'data' ? 'DATA' : 'AIRTIME', ...payload } });
      setMessage('Your request was sent to K-Tech. Check My service orders for its status.'); setPhone(''); setAmount(''); setPlanId('');
      window.dispatchEvent(new Event('kindness-service-orders'));
      return order;
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }
  return <form className="panel commerce-form" onSubmit={e => { void submit(e); }}>
    <label className="control-field">Network<select value={network} onChange={e => setNetwork(e.target.value as Network)}>{networks.map(n => <option key={n}>{n}</option>)}</select></label>
    <label className="control-field">Phone number<input inputMode="numeric" autoComplete="tel-national" placeholder="08012345678" value={phone} onChange={e => setPhone(e.target.value)} pattern="0[789][0-9]{9}" required/></label>
    {category === 'data' ? <label className="control-field">Data plan<select value={planId} onChange={e => setPlanId(e.target.value)} required disabled={loadingPlans || !plans.length}>
      <option value="">{loadingPlans ? 'Loading plans…' : plans.length ? 'Choose a plan' : 'No plans available'}</option>
      {plans.map(plan => <option key={plan.id} value={plan.id}>{plan.name}{plan.price ? ' · ₦' + plan.price.toLocaleString() : ''}</option>)}
    </select></label> : <label className="control-field">Amount in naira<input type="number" min="50" max="500000" step="1" inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)} required/></label>}
    {category !== 'data' && feePercent > 0 && Number(amount) > 0 && <p className="result-pin-total">You pay ₦{(Number(amount) + Math.ceil(Math.round(Number(amount) * feePercent) / 100)).toLocaleString()} (includes {feePercent}% service fee)</p>}
    <OrderNotice message={message} error={error}/>
    <button className="button primary" disabled={busy || (category === 'data' && !plans.length)}>{busy ? 'Sending request…' : auth ? 'Request ' + (category === 'data' ? 'data' : 'airtime') : 'Sign in to continue'} <Icon name="arrow" size={16}/></button>
    <small>K-Tech processes the request directly using the partner wallet.</small>
  </form>;
}

const vtuCategories = [
  { code: 'airtime', title: 'Airtime', icon: 'phone', description: 'Mobile airtime top-ups for MTN, Glo, Airtel and 9mobile.' },
  { code: 'data', title: 'Data bundles', icon: 'wifi', description: 'Choose a data plan for your mobile network.' },
  { code: 'electricity', title: 'Electricity', icon: 'spark', description: 'Electricity service is awaiting provider API documentation.' },
] as const;

export function VtuPage({ category, auth, onAuth }: { category?: string; auth: AuthState | null; onAuth: () => void }) {
  const { services } = usePortalContent();
  if (!services.showVtu) return <div className="content-page directory-page"><h1>VTU services unavailable</h1><p>VTU is currently hidden from the directory.</p></div>;
  const selected = vtuCategories.find(item => item.code === category);
  if (selected) return <div className="content-page directory-page">
    <a className="text-button service-back" href="#/vtu">← All VTU services</a>
    <div className="page-title"><span className="eyebrow">VTU SERVICES</span><h1>{selected.title}</h1><p>{selected.description}</p></div>
    {selected.code === 'electricity' ? <section className="panel service-detail"><span className="service-link-icon"><Icon name={selected.icon} size={24}/></span><h2>Provider API unavailable</h2><p>Electricity endpoints are not listed in the K-Tech partner docs.</p></section>
      : <VtuOrderForm category={selected.code} auth={auth} onAuth={onAuth}/>}
  </div>;
  return <div className="content-page directory-page">
    <div className="page-title"><span className="eyebrow">STUDENT SERVICES</span><h1>VTU services</h1><p>Browse airtime and data services for your network.</p></div>
    <div className="vtu-grid">{vtuCategories.map(item => <a className="panel vtu-card" key={item.code} href={'#/vtu/' + item.code}>
      <span className="service-link-icon"><Icon name={item.icon} size={24}/></span><h2>{item.title}</h2><p>{item.description}</p>
      <span className="text-button">View details <Icon name="arrow" size={16}/></span>
    </a>)}</div>
  </div>;
}

export function JambOrderForm({ auth, onAuth }: { auth: AuthState | null; onAuth: () => void }) {
  const [service, setService] = useState('');
  const [pricedServices, setPricedServices] = useState<Array<{ service: string; priceNaira: number }>>([]);
  const [loadingPrices, setLoadingPrices] = useState(true);
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [candidateFullName, setCandidateFullName] = useState('');
  const [examYear, setExamYear] = useState(String(new Date().getFullYear()));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    api<{ services: Array<{ service: string; priceNaira: number }> }>('/student-services/jamb-services/prices')
      .then(result => { if (live) { setPricedServices(result.services || []); setService(result.services?.[0]?.service || ''); } })
      .catch(e => { if (live) setError(messageOf(e)); })
      .finally(() => { if (live) setLoadingPrices(false); });
    return () => { live = false; };
  }, []);
  const selectedPrice = pricedServices.find(item => item.service === service)?.priceNaira;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!auth) { onAuth(); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      await api<Order>('/student-services/orders', { token: auth.token, method: 'POST', body: {
        clientRequestId: crypto.randomUUID(), kind: 'JAMB', service, registrationNumber, candidateFullName, examYear: Number(examYear),
      } });
      setMessage('Your JAMB service request was sent to K-Tech. Check My service orders for updates.');
      setRegistrationNumber(''); setCandidateFullName(''); window.dispatchEvent(new Event('kindness-service-orders'));
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }
  return <form className="panel commerce-form" onSubmit={e => { void submit(e); }}>
    {!loadingPrices && !pricedServices.length && <p className="notice">JAMB services are not available yet. The administrator needs to set their prices in AdminJS.</p>}
    <label className="control-field">JAMB service<select value={service} onChange={e => setService(e.target.value)} required disabled={loadingPrices || !pricedServices.length}>
      {pricedServices.map(item => <option key={item.service} value={item.service}>{jambOptions.find(([code]) => code === item.service)?.[1] || item.service} · ₦{item.priceNaira.toLocaleString()}</option>)}
    </select></label>
    <label className="control-field">JAMB registration number<input value={registrationNumber} onChange={e => setRegistrationNumber(e.target.value.toUpperCase())} minLength={6} maxLength={30} pattern="[A-Za-z0-9-]{6,30}" required/></label>
    <label className="control-field">Candidate’s full name<input value={candidateFullName} onChange={e => setCandidateFullName(e.target.value)} minLength={3} maxLength={120} autoComplete="name" required/></label>
    <label className="control-field">Exam year<input type="number" min="1990" max={new Date().getFullYear() + 1} value={examYear} onChange={e => setExamYear(e.target.value)} required/></label>
    {selectedPrice !== undefined && <p className="result-pin-total">Service price · ₦{selectedPrice.toLocaleString()}</p>}
    <OrderNotice message={message} error={error}/>
    <button className="button primary" disabled={busy || loadingPrices || selectedPrice === undefined}>{busy ? 'Sending request…' : auth ? 'Request JAMB service' : 'Sign in to continue'} <Icon name="arrow" size={16}/></button>
    <small>K-Tech handles JAMB requests manually. The provider may leave the order pending while it is processed.</small>
  </form>;
}

export function ServiceOrdersPage({ auth, onAuth }: { auth: AuthState | null; onAuth: () => void }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function refresh() {
    if (!auth) return;
    setLoading(true); setError('');
    try { setOrders(await api<Order[]>('/student-services/orders', { token: auth.token })); }
    catch (e) { setError(messageOf(e)); } finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); const listener = () => { void refresh(); }; window.addEventListener('kindness-service-orders', listener); return () => window.removeEventListener('kindness-service-orders', listener); }, [auth?.token]);
  if (!auth) return <div className="content-page directory-page"><h1>My service orders</h1><section className="panel service-detail"><p>Sign in to see your orders.</p><button className="button primary" onClick={onAuth}>Sign in</button></section></div>;
  return <div className="content-page directory-page"><div className="page-title"><span className="eyebrow">ACCOUNT</span><h1>My service orders</h1><p>Track airtime, data, exam PINs, identity checks and JAMB requests.</p></div>
    {error && <p className="error" role="alert">{error}</p>}
    {loading && !orders.length ? <p className="notice">Loading service orders…</p> : !orders.length ? <div className="panel service-detail"><h2>No service orders yet</h2><p>Your VTU and JAMB requests will appear here.</p></div> :
      <div className="order-list">{orders.map(order => <article className="panel service-order" key={order.id}><div><span className="eyebrow">{order.kind}</span><h2>{String(order.details.label || order.details.planName || order.details.service || order.details.network || order.kind)}</h2>
        <p>{order.kind === 'JAMB' ? String(order.details.registrationNumber) : order.kind === 'IDENTITY' ? String(order.details.identifierMasked || '') : String(order.details.phone || '')}</p><small>{new Date(order.createdAt).toLocaleString()}</small></div>
        <div className="order-status"><strong>{order.status.replaceAll('_', ' ')}</strong>{order.status === 'REVIEW' && !order.providerReference
          ? <button className="text-button" onClick={() => { void api('/student-services/orders/' + order.id + '/retry', { token: auth.token, method: 'POST' }).then(refresh).catch(e => setError(messageOf(e))); }}>Retry request</button>
          : ['PENDING', 'REVIEW'].includes(order.status) && <button className="text-button" onClick={() => { void api('/student-services/orders/' + order.id + '/refresh', { token: auth.token, method: 'POST' }).then(refresh).catch(e => setError(messageOf(e))); }}>Refresh status</button>}</div>
        {order.kind === 'PIN' && order.providerData && <details className="pin-receipt"><summary>View purchased PIN details</summary><pre>{JSON.stringify(order.providerData.data ?? order.providerData, null, 2)}</pre></details>}
        {order.kind === 'IDENTITY' && <IdentityReceipt orderId={order.id} service={String(order.details.identityService || '')} status={order.status} data={order.providerData} hasSlip={order.hasVerificationSlip} providerReference={order.providerReference} auth={auth}/>}
      </article>)}</div>}
    <button className="button secondary" disabled={loading} onClick={() => { void refresh(); }}>Refresh orders</button>
  </div>;
}

function IdentityReceipt({ orderId, service, status, data, hasSlip, providerReference, auth }: { orderId: string; service: string; status: string; data?: Order['providerData']; hasSlip?: boolean; providerReference?: string | null; auth: AuthState }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const label = service.startsWith('BVN_') ? 'BVN' : 'NIN';
  const provider = data && typeof data === 'object' ? data as Record<string, unknown> : null;
  const result = provider?.data && typeof provider.data === 'object' ? provider.data : provider;
  async function download() {
    setBusy(true); setError('');
    try { await downloadFile('/student-services/orders/' + orderId + '/verification-slip', auth.token, label.toLowerCase() + '-verification-slip.pdf'); }
    catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }
  return <details className="pin-receipt identity-receipt"><summary>Verification result and slip</summary>
    {status === 'COMPLETED' && (hasSlip || providerReference) ? <button className="button secondary" type="button" disabled={busy} onClick={() => { void download(); }}>{busy ? 'Preparing slip…' : 'Download ' + label + ' verification slip'} <Icon name="arrow" size={15}/></button>
      : status === 'COMPLETED' ? <p className="identity-slip-pending">K-Tech completed this verification but did not return a downloadable slip or reference with the response.</p>
      : <p className="identity-slip-pending">The downloadable slip appears here after K-Tech completes the verification. Refresh the order status above to check again.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {result && <pre>{JSON.stringify(result, null, 2)}</pre>}
  </details>;
}
