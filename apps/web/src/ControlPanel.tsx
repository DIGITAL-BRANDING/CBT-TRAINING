import { useEffect, useState, type ReactNode } from 'react';
import { api, messageOf } from './api';
import { QuestionImports } from './AdminWorkspace';
import { Icon } from './visuals';
import type { AuthState, ExamBody } from './types';
import { AREA_DETAILS, STUDY_AREAS, type StudyArea } from './study-areas';
import { resultBoards, tokenBoards } from './result-services';
import { parsePortalContent, portalExams, portalJson, publishedContent, readDraft, saveDraft, type DirectorySubject, type PortalContent, type PortalExam } from './portal-content';
import './control-panel.css';

const tabs = [
  { id: 'overview', label: 'Overview', icon: 'grid' },
  { id: 'landing', label: 'Landing page', icon: 'home' },
  { id: 'exams', label: 'Exams & subjects', icon: 'book' },
  { id: 'questions', label: 'Question imports', icon: 'clipboard' },
  { id: 'orders', label: 'Service orders', icon: 'briefcase' },
  { id: 'services', label: 'Result services', icon: 'search' },
  { id: 'dashboard', label: 'Student dashboard', icon: 'chart' },
  { id: 'settings', label: 'Portal settings', icon: 'tool' },
] as const;
type Tab = typeof tabs[number]['id'];
type ServiceOrder = { id: string; kind: string; status: string; details: Record<string, string | number | null>; createdAt: string; paymentReference?: string | null; paidAmountKobo?: number | null; providerReference?: string | null; user: { name: string; email?: string | null; phone?: string | null } };
type Group = Exclude<keyof PortalContent, 'version'>;

function TextField({ label, value, onChange, max = 240, multiline = false, hint }: {
  label: string; value: string; onChange: (value: string) => void; max?: number; multiline?: boolean; hint?: string;
}) {
  return <label className="control-field">{label}
    {multiline ? <textarea value={value} maxLength={max} rows={3} onChange={e => onChange(e.target.value)}/> :
      <input value={value} maxLength={max} onChange={e => onChange(e.target.value)}/>}
    {hint && <small>{hint}</small>}
  </label>;
}
function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="control-toggle"><span>{label}</span><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}/></label>;
}
function PanelSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <section className="panel control-section"><div className="control-section-heading"><h2>{title}</h2>{description && <p>{description}</p>}</div>{children}</section>;
}
function downloadConfig(content: PortalContent) {
  const blob = new Blob([portalJson(content)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = 'portal-content.json'; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function DirectoryEditor({ draft, catalog, onChange }: { draft: PortalContent; catalog: ExamBody[]; onChange: (value: PortalContent['popular']) => void }) {
  const [board, setBoard] = useState<PortalExam>('JAMB');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [area, setArea] = useState<StudyArea>('ALL');
  const [error, setError] = useState('');
  const rows = draft.popular[board];
  const available = catalog.find(item => item.code === board)?.subjects ?? [];
  const setRows = (next: DirectorySubject[]) => onChange({ ...draft.popular, [board]: next });
  function add() {
    const normalized = code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{1,20}$/.test(normalized) || !name.trim() || rows.some(row => row.code === normalized) || rows.length >= 30) {
      setError('Enter a unique subject code and name. Each board can list up to 30 subjects.'); return;
    }
    setRows([...rows, { code: normalized, name: name.trim(), area }]); setCode(''); setName(''); setArea('ALL'); setError('');
  }
  function move(index: number, direction: number) {
    const next = [...rows]; const destination = index + direction;
    if (destination < 0 || destination >= next.length) return;
    [next[index], next[destination]] = [next[destination], next[index]]; setRows(next);
  }
  return <PanelSection title="Popular subject directory" description="Curate links to existing catalogue subjects. These entries do not create subjects in the exam database.">
    <div className="control-tabs" role="group" aria-label="Exam board">{portalExams.map(item => <button key={item} className={board === item ? 'selected' : ''}
      aria-pressed={board === item} onClick={() => { setBoard(item); setCode(''); setName(''); setArea('ALL'); setError(''); }}>{item}</button>)}</div>
    <div className="control-directory">{rows.map((row, index) => <div className="directory-row" key={row.code}>
      <div><strong>{row.name}</strong><small>{row.code} · {AREA_DETAILS[row.area].title}</small></div>
      <div className="directory-actions"><button disabled={index === 0} onClick={() => move(index, -1)} aria-label={'Move ' + row.name + ' up'}>↑</button>
        <button disabled={index === rows.length - 1} onClick={() => move(index, 1)} aria-label={'Move ' + row.name + ' down'}>↓</button>
        <button onClick={() => setRows(rows.filter((_, i) => i !== index))} aria-label={'Remove ' + row.name}>Remove</button></div>
    </div>)}</div>
    <div className="control-add"><h3>Add a directory entry</h3>
      {!!available.length && <label className="control-field">Choose from catalogue<select value="" onChange={e => {
        const subject = available.find(item => item.code === e.target.value);
        if (subject) { setCode(subject.code); setName(subject.name); setArea(subject.tracks?.find(track => track !== 'GENERAL') ?? 'ALL'); }
      }}><option value="">Select a subject</option>{available.filter(item => !rows.some(row => row.code === item.code)).map(item => <option key={item.code} value={item.code}>{item.name} ({item.code})</option>)}</select></label>}
      <div className="control-fields"><TextField label="Subject code" value={code} max={20} onChange={setCode}/>
        <TextField label="Display name" value={name} max={90} onChange={setName}/>
        <label className="control-field">Study area<select value={area} onChange={e => setArea(e.target.value as StudyArea)}>{STUDY_AREAS.map(item => <option key={item} value={item}>{AREA_DETAILS[item].title}</option>)}</select></label></div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button secondary" onClick={add}>Add entry</button>
    </div>
  </PanelSection>;
}

export function AdminWorkspace({ auth, onAuth, catalog }: { auth: AuthState | null; onAuth: () => void; catalog: ExamBody[] }) {
  const [tab, setTab] = useState<Tab>('overview');
  const [saved, setSaved] = useState<PortalContent>(() => readDraft() || publishedContent);
  const [draft, setDraft] = useState<PortalContent>(saved);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [orderError, setOrderError] = useState('');
  const [paymentInputs, setPaymentInputs] = useState<Record<string, { reference: string; naira: string }>>({});
  const changed = JSON.stringify(draft) !== JSON.stringify(saved);
  async function refreshOrders() {
    if (!auth) return;
    setOrderError('');
    try { setOrders(await api<ServiceOrder[]>('/student-services/admin/orders', { token: auth.token })); }
    catch (e) { setOrderError(messageOf(e)); }
  }
  useEffect(() => { if (tab === 'orders') void refreshOrders(); }, [tab, auth?.token]);
  async function handleOrder(id: string, action: 'confirm' | 'decline') {
    if (!auth) { onAuth(); return; }
    try {
      const order = orders.find(item => item.id === id);
      const values = paymentInputs[id];
      const reference = values?.reference?.trim() || (order?.status === 'REVIEW' ? order.paymentReference || '' : '');
      const naira = values?.naira ? Number(values.naira) : order?.status === 'REVIEW' ? (order.paidAmountKobo || 0) / 100 : 0;
      if (action === 'confirm' && (!reference || naira <= 0)) throw new Error('Enter the verified payment reference and amount first.');
      await api('/student-services/admin/orders/' + id + '/' + action, { token: auth.token, method: 'POST', ...(action === 'confirm' ? { body: { paymentReference: reference, paidAmountKobo: Math.round(naira * 100) } } : {}) });
      await refreshOrders();
    } catch (e) { setOrderError(messageOf(e)); }
  }
  function update<K extends Group>(group: K, value: Partial<PortalContent[K]>) {
    setDraft(old => ({ ...old, [group]: { ...old[group], ...value } })); setMessage(''); setError('');
  }
  function persist(): PortalContent | null {
    try {
      const valid = parsePortalContent(draft);
      if (!saveDraft(valid)) throw new Error('Browser storage is unavailable.');
      setDraft(valid); setSaved(valid); setError(''); setMessage('Draft saved in this browser.'); return valid;
    } catch (e) { setError(e instanceof Error ? e.message : 'Check the draft fields.'); setMessage(''); return null; }
  }
  function preview(dashboard = false) {
    if (!persist()) return;
    window.open('/?preview=1#/' + (dashboard ? 'overview' : ''), '_blank', 'noopener');
  }
  function exportFile() { const valid = persist(); if (valid) { downloadConfig(valid); setMessage('Configuration exported for deployment.'); } }
  async function importFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) throw new Error('Choose a JSON file under 1 MB.');
      const next = parsePortalContent(JSON.parse(await file.text()));
      setDraft(next); setError(''); setMessage('Configuration loaded into the editor. Save the draft to keep it.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to read this file.'); setMessage(''); }
  }
  return <div className="control-panel">
    <div className="control-title"><div><span className="eyebrow">PORTAL MANAGEMENT</span><h1>Admin Control Panel</h1>
      <p>Manage portal content, student views and question imports.</p></div>
      <div className="control-toolbar"><button className="button secondary" onClick={() => persist()}>Save draft</button>
        <button className="button secondary" onClick={() => preview()}><Icon name="external" size={16}/> Preview</button>
        <button className="button primary" onClick={exportFile}><Icon name="download" size={17}/> Export for deployment</button></div></div>
    <div className="control-status" role="status">{changed ? 'Unsaved changes' : 'Draft ready'} · Changes apply to visitors after exporting and deploying the configuration.</div>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="notice" role="status">{message}</p>}
    <div className="control-layout"><nav className="control-nav" aria-label="Control panel sections">{tabs.map(item =>
      <button key={item.id} className={tab === item.id ? 'selected' : ''} aria-current={tab === item.id ? 'page' : undefined} onClick={() => setTab(item.id)}>
        <Icon name={item.icon} size={19}/>{item.label}</button>)}</nav>
      <div className="control-body">
        {tab === 'overview' && <>
          <PanelSection title="Portal overview" description="Choose a section to edit its content.">
            <div className="control-summary">{[
              ['Exam boards', portalExams.length], ['Directory entries', portalExams.reduce((n, board) => n + draft.popular[board].length, 0)],
              ['Visible dashboard sections', [draft.dashboard.showExams, draft.dashboard.showServices, draft.dashboard.showActivity].filter(Boolean).length],
            ].map(([label, value]) => <div key={label}><strong>{value}</strong><small>{label}</small></div>)}</div>
          </PanelSection>
          <PanelSection title="Editing workflow" description="Save a draft, preview it, then export the configuration for deployment.">
            <p className="control-help">Replace <code>apps/web/src/portal-content.json</code> with the exported file and deploy the frontend to make changes available to everyone.</p>
            <button className="button secondary" onClick={() => preview(true)}>Preview student dashboard <Icon name="external" size={16}/></button>
          </PanelSection>
        </>}
        {tab === 'landing' && <PanelSection title="Landing page" description="Edit the announcement, hero and visible sections.">
          <TextField label="Announcement" value={draft.landing.announcement} max={80} onChange={announcement => update('landing', { announcement })}/>
          <TextField label="Announcement detail" value={draft.landing.announcementDetail} max={120} onChange={announcementDetail => update('landing', { announcementDetail })}/>
          <TextField label="Hero headline" value={draft.landing.headline} max={100} onChange={headline => update('landing', { headline })}/>
          <TextField label="Hero description" value={draft.landing.description} multiline onChange={description => update('landing', { description })}/>
          <Toggle label="Show popular subjects" checked={draft.landing.showPopular} onChange={showPopular => update('landing', { showPopular })}/>
          <Toggle label="Show how it works" checked={draft.landing.showHowItWorks} onChange={showHowItWorks => update('landing', { showHowItWorks })}/>
          <Toggle label="Show offline study" checked={draft.landing.showOffline} onChange={showOffline => update('landing', { showOffline })}/>
        </PanelSection>}
        {tab === 'exams' && <>
          <PanelSection title="Exam cards" description="Edit the descriptions shown on landing and student exam cards.">
            {portalExams.map(board => <TextField key={board} label={board + ' description'} max={90} value={draft.exams[board]} onChange={value => update('exams', { [board]: value })}/>)}
          </PanelSection>
          <DirectoryEditor draft={draft} catalog={catalog} onChange={popular => setDraft(old => ({ ...old, popular }))}/>
        </>}
        {tab === 'questions' && <QuestionImports auth={auth} onAuth={onAuth}/>}
        {tab === 'orders' && <PanelSection title="VTU and JAMB service orders" description="Review student requests. Confirm only after the payment has been checked against your payment provider.">
          {orderError && <p className="error" role="alert">{orderError}</p>}
          {!auth ? <div className="notice">Sign in with an administrator or editor account to review service orders. <button className="text-button" onClick={onAuth}>Sign in</button></div> : !orders.length ? <p className="control-help">There are no service requests yet.</p> :
            <div className="admin-order-list">{orders.map(order => <article className="admin-order" key={order.id}>
              <div className="admin-order-heading"><div><strong>{order.kind} · {String(order.details.planName || order.details.service || order.details.network || '')}</strong><small>{order.user.name} · {order.user.phone || order.user.email || 'No contact'} · {new Date(order.createdAt).toLocaleString()}</small></div><span>{order.status.replaceAll('_', ' ')}</span></div>
              <p className="control-help">{order.kind === 'JAMB' ? [order.details.registrationNumber, order.details.candidateFullName, order.details.examYear].filter(Boolean).join(' · ') : [order.details.phone, order.details.amount ? '₦' + Number(order.details.amount).toLocaleString() : ''].filter(Boolean).join(' · ')}</p>
              {order.status === 'AWAITING_PAYMENT' && <><div className="control-fields">
                <TextField label="Verified payment reference" value={paymentInputs[order.id]?.reference || ''} onChange={reference => setPaymentInputs(old => ({ ...old, [order.id]: { ...old[order.id], reference } }))}/>
                <TextField label="Amount paid (₦)" value={paymentInputs[order.id]?.naira || ''} onChange={naira => setPaymentInputs(old => ({ ...old, [order.id]: { ...old[order.id], naira } }))}/>
              </div><div className="directory-actions"><button className="button primary" onClick={() => { void handleOrder(order.id, 'confirm'); }}>Confirm payment and send to K-Tech</button><button className="button secondary" onClick={() => { void handleOrder(order.id, 'decline'); }}>Decline request</button></div></>}
              {order.status === 'REVIEW' && !order.providerReference && order.paymentReference && <div className="directory-actions"><button className="button primary" onClick={() => { void handleOrder(order.id, 'confirm'); }}>Retry K-Tech request</button></div>}
            </article>)}</div>}
          <button className="button secondary" onClick={() => { void refreshOrders(); }}>Refresh orders</button>
        </PanelSection>}
        {tab === 'services' && <PanelSection title="Result services" description="Choose which service groups appear in the portal directory.">
          <Toggle label="Show exam PINs" checked={draft.services.showTokens} onChange={showTokens => update('services', { showTokens })}/>
          {tokenBoards.map(board => <div className="control-product" key={board}>
            <Toggle label={'Show ' + board + ' PIN'} checked={draft.services.tokens[board].visible} onChange={visible => update('services', {
              tokens: { ...draft.services.tokens, [board]: { ...draft.services.tokens[board], visible } }
            })}/>
            <TextField label="Display price (₦, optional)" value={draft.services.tokens[board].displayPrice} max={10}
              onChange={displayPrice => update('services', { tokens: { ...draft.services.tokens, [board]: { ...draft.services.tokens[board], displayPrice } } })}/>
          </div>)}
          <Toggle label="Show result checking" checked={draft.services.showChecking} onChange={showChecking => update('services', { showChecking })}/>
          <div className="control-product">{resultBoards.map(board => <Toggle key={board} label={board + ' result checking'} checked={draft.services.checkBoards[board]}
            onChange={value => update('services', { checkBoards: { ...draft.services.checkBoards, [board]: value } })}/>)}</div>
          <Toggle label="Show JAMB services" checked={draft.services.showJamb} onChange={showJamb => update('services', { showJamb })}/>
          <Toggle label="Show VTU services" checked={draft.services.showVtu} onChange={showVtu => update('services', { showVtu })}/>
          <p className="control-help">K-Tech airtime, data and JAMB requests enter the service order queue. Exam PIN sales and electricity need provider API details. Display prices do not set provider charges.</p>
        </PanelSection>}
        {tab === 'dashboard' && <PanelSection title="Student dashboard" description="Edit the student workspace introduction and sections.">
          <TextField label="Dashboard headline" value={draft.dashboard.headline} max={100} onChange={headline => update('dashboard', { headline })}/>
          <TextField label="Dashboard description" value={draft.dashboard.description} multiline onChange={description => update('dashboard', { description })}/>
          <Toggle label="Show exam cards" checked={draft.dashboard.showExams} onChange={showExams => update('dashboard', { showExams })}/>
          <Toggle label="Show result services" checked={draft.dashboard.showServices} onChange={showServices => update('dashboard', { showServices })}/>
          <Toggle label="Show recent activity" checked={draft.dashboard.showActivity} onChange={showActivity => update('dashboard', { showActivity })}/>
          <button className="button secondary" onClick={() => preview(true)}>Preview student dashboard <Icon name="external" size={16}/></button>
        </PanelSection>}
        {tab === 'settings' && <PanelSection title="Portal settings" description="Set the portal name, accent colour and support contact.">
          <TextField label="Portal name" value={draft.settings.siteName} max={40} onChange={siteName => update('settings', { siteName })}/>
          <label className="control-field">Accent colour<input type="color" value={draft.settings.accent} onChange={e => update('settings', { accent: e.target.value })}/></label>
          <TextField label="Support email (optional)" value={draft.settings.supportEmail} max={254} onChange={supportEmail => update('settings', { supportEmail })}/>
          <label className="control-field">Import a portal configuration<input type="file" accept=".json,application/json" onChange={e => { void importFile(e.target.files?.[0]); e.target.value = ''; }}/></label>
          <button className="button secondary" onClick={() => { if (window.confirm('Replace the current editor contents with the deployed configuration?')) { setDraft(publishedContent); setMessage('Deployed configuration loaded into the editor.'); setError(''); } }}>Load deployed configuration</button>
        </PanelSection>}
      </div>
    </div>
  </div>;
}
