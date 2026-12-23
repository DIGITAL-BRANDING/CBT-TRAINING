import { useState, type FormEvent } from 'react';
import { api, downloadFile } from '../api';
import { day, label, naira, SignInPrompt, Status, Title, useAction, useResource, type PageProps } from './shared';

type Service = { id: string; title: string; description: string; priceKobo: number };
type Request = { id: string; status: string; priceKobo: number; response: string | null; responseFileId: string | null; createdAt: string; service: { title: string } };

function RequestForm({ service, token, onDone, onCancel }: { service: Service; token: string; onDone: () => void; onCancel: () => void }) {
  const [form, setForm] = useState({ fullName: '', examNumber: '', examYear: '', note: '', consent: false });
  // One ID per form, so tapping twice or retrying on a bad network never charges twice.
  const [clientRequestId] = useState(() => crypto.randomUUID());
  const action = useAction();
  const set = (patch: Partial<typeof form>) => setForm(old => ({ ...old, ...patch }));
  async function submit(event: FormEvent) {
    event.preventDefault();
    const sent = await action.run(() => api('/assist/requests', { token, method: 'POST', body: {
      clientRequestId, serviceId: service.id, fullName: form.fullName, examNumber: form.examNumber || undefined,
      examYear: form.examYear ? Number(form.examYear) : undefined, note: form.note || undefined, consent: form.consent,
    } }));
    if (sent) onDone();
  }
  return <form className="panel commerce-form" onSubmit={e => { void submit(e); }}>
    <h2>{service.title}</h2>
    <label className="control-field">Candidate’s full name<input required minLength={3} maxLength={120} value={form.fullName} onChange={e => set({ fullName: e.target.value })}/></label>
    <label className="control-field">Exam or registration number<input maxLength={40} value={form.examNumber} onChange={e => set({ examNumber: e.target.value })}/></label>
    <label className="control-field">Exam year<input type="number" min={1980} max={2100} value={form.examYear} onChange={e => set({ examYear: e.target.value })}/></label>
    <label className="control-field">Anything else we should know<textarea rows={3} maxLength={1000} value={form.note} onChange={e => set({ note: e.target.value })}/></label>
    <p className="notice">Never send us a portal password. Staff will only ask for what is needed to complete this request.</p>
    <label className="lc-check"><input type="checkbox" checked={form.consent} onChange={e => set({ consent: e.target.checked })} required/>
      <span>I agree that staff may use these details to complete my request.</span></label>
    <Status error={action.error}/>
    <div className="lc-actions">
      <button className="button primary" disabled={action.busy}>{action.busy ? 'Sending…' : service.priceKobo ? 'Pay ' + naira(service.priceKobo) + ' and send' : 'Send request'}</button>
      <button type="button" className="button secondary" onClick={onCancel}>Cancel</button>
    </div>
    <small>Payment comes from your wallet and is returned if we cannot complete the request.</small>
  </form>;
}

export function HelpPage({ auth, onAuth }: PageProps) {
  const services = useResource<Service[]>('/assist/services');
  const requests = useResource<Request[]>(auth ? '/assist/requests' : null, auth?.token);
  const [selected, setSelected] = useState<Service | null>(null);
  const [sent, setSent] = useState(false);
  const download = useAction();
  return <div className="content-page directory-page">
    <Title eyebrow="STUDENT HELP DESK" title="Get help with your school tasks">Result checking, admission status, applications and more, handled by our staff.</Title>
    <p className="notice">Prefer to do it yourself? <a href="#/services/check">Check your result on the official portal</a> or <a href="#/pins">buy a result checking token</a>.</p>
    <Status message={sent ? 'Request sent. Follow its progress below.' : ''} error={services.error}/>
    {selected && auth ? <RequestForm key={selected.id} service={selected} token={auth.token} onCancel={() => setSelected(null)}
      onDone={() => { setSelected(null); setSent(true); void requests.reload(); }}/> :
      <div className="lc-grid">
        {services.data?.map(service => <article className="panel lc-card" key={service.id}>
          <h2>{service.title}</h2><p>{service.description}</p><strong>{service.priceKobo ? naira(service.priceKobo) : 'Free'}</strong>
          <button className="button primary" onClick={() => { if (auth) { setSelected(service); setSent(false); } else onAuth(); }}>Request help</button>
        </article>)}
        {services.data && !services.data.length && <div className="panel lc-empty"><p>Help services are not open yet. Please check back soon.</p></div>}
      </div>}
    <h2>My requests</h2>
    <Status error={requests.error || download.error}/>
    {!auth ? <SignInPrompt onAuth={onAuth}>Sign in to see your requests and download your documents.</SignInPrompt> :
      !requests.data?.length ? <div className="panel lc-empty"><p>You have not sent any requests yet.</p></div> :
      <div className="lc-list">{requests.data.map(request => <article className="panel lc-row" key={request.id}>
        <div><h3>{request.service.title}</h3><small>{day(request.createdAt)} · {naira(request.priceKobo)}</small>
          {request.response && <p className="lc-text">{request.response}</p>}</div>
        <div className="lc-side"><span className={'lc-badge ' + request.status}>{label(request.status)}</span>
          {request.responseFileId && <button className="text-button" onClick={() => { void download.run(() => downloadFile('/assist/requests/' + request.id + '/file', auth.token, 'result')); }}>Download document</button>}
          <button className="text-button" onClick={() => { void requests.reload(); }}>Refresh</button></div>
      </article>)}</div>}
  </div>;
}
