import { useState, type FormEvent } from 'react';
import { api, downloadFile } from '../api';
import type { BookCard } from './LibraryPage';
import { NEWS_CATEGORIES } from './NewsPage';
import { day, label, naira, SignInPrompt, Status, useAction, useResource, type PageProps } from './shared';

export type AdminSection = 'help' | 'teachers' | 'books' | 'news' | 'pricing';

function Heading({ title, text }: { title: string; text: string }) {
  return <div className="control-section-heading"><h2>{title}</h2><p>{text}</p></div>;
}
const upload = (path: string, token: string, file: File) => {
  const body = new FormData(); body.append('file', file);
  return api(path, { token, method: 'POST', body, timeoutMs: 120_000 });
};

type Service = { id: string; title: string; description: string; priceKobo: number; active: boolean };
type HelpRequest = { id: string; status: string; priceKobo: number; response: string | null; responseFileId: string | null; createdAt: string; details: Record<string, string | number | null>; service: { title: string }; user: { name: string; email: string | null; phone: string | null } };

function ServiceEditor({ service, token, onSaved }: { service?: Service; token: string; onSaved: () => void }) {
  const [form, setForm] = useState({ title: service?.title || '', description: service?.description || '', priceNaira: String((service?.priceKobo || 0) / 100), active: service?.active || false });
  const action = useAction();
  async function save(event: FormEvent) {
    event.preventDefault();
    const saved = await action.run(() => api('/assist/admin/services' + (service ? '/' + service.id : ''), { token, method: service ? 'PUT' : 'POST', body: { ...form, priceNaira: Number(form.priceNaira) } }), 'Saved.');
    if (saved) onSaved();
  }
  return <form className="control-product" onSubmit={e => { void save(e); }}>
    <label className="control-field">Title<input required minLength={3} maxLength={80} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })}/></label>
    <label className="control-field">Description<textarea rows={2} required minLength={5} maxLength={400} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}/></label>
    <label className="control-field">Price (₦, 0 is free)<input type="number" min={0} step={1} required value={form.priceNaira} onChange={e => setForm({ ...form, priceNaira: e.target.value })}/></label>
    <label className="control-toggle"><span>Visible to students</span><input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })}/></label>
    <Status message={action.message} error={action.error}/>
    <button className="button secondary" disabled={action.busy}>{service ? 'Save service' : 'Add service'}</button>
  </form>;
}

function HelpAdmin({ token }: { token: string }) {
  const requests = useResource<HelpRequest[]>('/assist/admin/requests', token);
  const services = useResource<Service[]>('/assist/admin/services', token);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const action = useAction();
  async function update(id: string, status: string) {
    if (status === 'REJECTED' && !window.confirm('Reject this request and refund the student?')) return;
    await action.run(() => api('/assist/admin/requests/' + id, { token, method: 'PATCH', body: { status, response: responses[id] || undefined } }), 'Request updated.');
    await requests.reload();
  }
  return <>
    <section className="panel control-section"><Heading title="Student help requests" text="Attach the document and write a reply before marking a request completed. Rejecting refunds the student."/>
      <Status message={action.message} error={action.error || requests.error}/>
      <div className="admin-order-list">{requests.data?.map(r => <article className="admin-order" key={r.id}>
        <div className="admin-order-heading"><div><strong>{r.service.title} · {naira(r.priceKobo)}</strong><small>{r.user.name} · {r.user.phone || r.user.email} · {day(r.createdAt)}</small></div><span>{r.status}</span></div>
        <p className="lc-text">{Object.entries(r.details).filter(([, v]) => v).map(([k, v]) => k + ': ' + v).join('\n')}</p>
        {r.response && <p className="lc-text">Reply: {r.response}</p>}
        {r.status !== 'REJECTED' && <label className="control-field">{r.responseFileId ? 'Replace attached document' : 'Attach document (PDF or image)'}<input type="file" accept="application/pdf,image/*"
          onChange={e => { const file = e.target.files?.[0]; if (file) void action.run(() => upload('/assist/admin/requests/' + r.id + '/file', token, file), 'Document attached.').then(requests.reload); }}/></label>}
        {r.responseFileId && <button className="text-button" onClick={() => { void action.run(() => downloadFile('/assist/requests/' + r.id + '/file', token, 'document')); }}>View attached document</button>}
        {(r.status === 'SUBMITTED' || r.status === 'IN_PROGRESS') && <>
          <label className="control-field">Reply to student<textarea rows={2} maxLength={4000} value={responses[r.id] || ''} onChange={e => setResponses({ ...responses, [r.id]: e.target.value })}/></label>
          <div className="lc-actions">
            {r.status === 'SUBMITTED' && <button className="button secondary" disabled={action.busy} onClick={() => { void update(r.id, 'IN_PROGRESS'); }}>Start work</button>}
            <button className="button primary" disabled={action.busy} onClick={() => { void update(r.id, 'COMPLETED'); }}>Mark completed</button>
            <button className="button secondary" disabled={action.busy} onClick={() => { void update(r.id, 'REJECTED'); }}>Reject and refund</button>
          </div></>}
      </article>)}{requests.data && !requests.data.length && <p className="control-help">No requests yet.</p>}</div>
      <button className="button secondary" onClick={() => { void requests.reload(); }}>Refresh</button>
    </section>
    <section className="panel control-section"><Heading title="Services and prices" text="Set a price and switch a service on to offer it. Only administrators can save changes."/>
      <Status error={services.error}/>
      {services.data?.map(s => <ServiceEditor key={s.id} service={s} token={token} onSaved={() => { void services.reload(); }}/>)}
      {services.data && <><h3>New service</h3><ServiceEditor key={'new' + services.data.length} token={token} onSaved={() => { void services.reload(); }}/></>}
    </section>
  </>;
}

type AdminTeacher = { id: string; headline: string; bio: string; qualifications: string; subjects: string[]; state: string; town: string; phone: string; feeKobo: number; status: string; documentId: string | null; user: { name: string; email: string | null; phone: string | null } };
type AdminLesson = { id: string; subject: string; status: string; totalKobo: number; teacherName: string; studentName: string; teacherPhone: string | null; contactPhone: string | null; disputeReason: string | null };

function TeacherAdmin({ token }: { token: string }) {
  const teachers = useResource<AdminTeacher[]>('/teachers/admin', token);
  const lessons = useResource<AdminLesson[]>('/teachers/admin/lessons', token);
  const action = useAction();
  async function review(id: string, status: string) {
    const note = status === 'APPROVED' ? undefined : window.prompt('Note for the teacher (optional)') ?? null;
    if (note === null) return;
    await action.run(() => api('/teachers/admin/' + id, { token, method: 'PATCH', body: { status, note: note || undefined } }), 'Teacher updated.');
    await teachers.reload();
  }
  async function resolve(id: string, outcome: string) {
    if (!window.confirm(outcome === 'RELEASE' ? 'Pay the teacher?' : 'Refund the student?')) return;
    await action.run(() => api('/teachers/admin/lessons/' + id, { token, method: 'POST', body: { outcome } }), 'Lesson settled.');
    await lessons.reload();
  }
  return <>
    <section className="panel control-section"><Heading title="Teacher applications" text="Check the ID or certificate and speak to the teacher before approving. Students may be children."/>
      <Status message={action.message} error={action.error || teachers.error}/>
      <div className="admin-order-list">{teachers.data?.map(t => <article className="admin-order" key={t.id}>
        <div className="admin-order-heading"><div><strong>{t.user.name} · {t.headline}</strong><small>{t.phone} · {t.town}, {t.state} · {naira(t.feeKobo)}</small></div><span>{t.status}</span></div>
        <p className="lc-text">{t.bio + '\n' + t.qualifications + '\n' + t.subjects.join(', ')}</p>
        <div className="lc-actions">
          {t.documentId ? <button className="button secondary" onClick={() => { void action.run(() => downloadFile('/teachers/admin/' + t.id + '/document', token, 'document')); }}>View document</button> : <small>No document yet</small>}
          {t.status !== 'APPROVED' && <button className="button primary" disabled={action.busy || !t.documentId} onClick={() => { void review(t.id, 'APPROVED'); }}>Approve</button>}
          {t.status === 'PENDING' && <button className="button secondary" onClick={() => { void review(t.id, 'REJECTED'); }}>Reject</button>}
          {t.status === 'APPROVED' && <button className="button secondary" onClick={() => { void review(t.id, 'SUSPENDED'); }}>Suspend</button>}
        </div>
      </article>)}{teachers.data && !teachers.data.length && <p className="control-help">No applications yet.</p>}</div>
    </section>
    <section className="panel control-section"><Heading title="Lessons and disputes" text="Settle a lesson when the student and teacher disagree, or when the student does not confirm."/>
      <Status error={lessons.error}/>
      <div className="admin-order-list">{lessons.data?.map(l => <article className="admin-order" key={l.id}>
        <div className="admin-order-heading"><div><strong>{l.subject} · {naira(l.totalKobo)}</strong><small>Student: {l.studentName} ({l.contactPhone}) · Teacher: {l.teacherName} ({l.teacherPhone})</small></div><span>{l.status}</span></div>
        {l.disputeReason && <p className="lc-text">{l.disputeReason}</p>}
        {(l.status === 'PAID' || l.status === 'DISPUTED') && <div className="lc-actions"><button className="button secondary" onClick={() => { void resolve(l.id, 'RELEASE'); }}>Pay teacher</button>
          <button className="button secondary" onClick={() => { void resolve(l.id, 'REFUND'); }}>Refund student</button></div>}
      </article>)}{lessons.data && !lessons.data.length && <p className="control-help">No lessons yet.</p>}</div>
    </section>
  </>;
}

type BookDetail = BookCard & { content: string | null };

function BookEditor({ book, token, onSaved, onCancel }: { book: BookDetail | null; token: string; onSaved: () => void; onCancel: () => void }) {
  const [form, setForm] = useState({ title: book?.title || '', author: book?.author || '', description: book?.description || '', category: book?.category || 'TEXTBOOK', priceNaira: String((book?.priceKobo || 0) / 100), content: book?.content || '', published: book?.published || false });
  const action = useAction();
  const set = (patch: Partial<typeof form>) => setForm(old => ({ ...old, ...patch }));
  async function save(event: FormEvent) {
    event.preventDefault();
    const saved = await action.run(() => api('/library/admin/books' + (book ? '/' + book.id : ''), { token, method: book ? 'PUT' : 'POST', body: { ...form, priceNaira: Number(form.priceNaira) }, timeoutMs: 60_000 }));
    if (saved) onSaved();
  }
  async function send(kind: 'file' | 'cover', file?: File) {
    if (file && book) await action.run(() => upload('/library/admin/books/' + book.id + '/' + kind, token, file), kind === 'file' ? 'PDF uploaded.' : 'Cover uploaded.');
  }
  return <form className="control-add" onSubmit={e => { void save(e); }}>
    <h3>{book ? 'Edit ' + book.title : 'Add a book'}</h3>
    <label className="control-field">Title<input required minLength={2} maxLength={160} value={form.title} onChange={e => set({ title: e.target.value })}/></label>
    <label className="control-field">Author<input required minLength={2} maxLength={120} value={form.author} onChange={e => set({ author: e.target.value })}/></label>
    <label className="control-field">Description<textarea rows={2} required minLength={5} maxLength={2000} value={form.description} onChange={e => set({ description: e.target.value })}/></label>
    <label className="control-field">Category<select value={form.category} onChange={e => set({ category: e.target.value })}>{['TEXTBOOK', 'STUDY_GUIDE', 'NOVEL', 'OTHER'].map(c => <option key={c} value={c}>{label(c)}</option>)}</select></label>
    <label className="control-field">Price (₦, 0 is free)<input type="number" min={0} step={1} required value={form.priceNaira} onChange={e => set({ priceNaira: e.target.value })}/></label>
    <label className="control-field">Book text (optional if you upload a PDF)<textarea rows={8} maxLength={1500000} value={form.content} onChange={e => set({ content: e.target.value })}/></label>
    <label className="control-toggle"><span>Published</span><input type="checkbox" checked={form.published} onChange={e => set({ published: e.target.checked })}/></label>
    {book ? <>
      <label className="control-field">PDF file, up to 15 MB {book.hasFile && '(a file is already uploaded)'}<input type="file" accept="application/pdf" onChange={e => { void send('file', e.target.files?.[0]); }}/></label>
      <label className="control-field">Cover image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => { void send('cover', e.target.files?.[0]); }}/></label>
    </> : <p className="control-help">Save the book first, then open it to upload a PDF and cover. Publish it after that.</p>}
    <p className="control-help">Only upload books you wrote, have permission to sell, or that are free to share.</p>
    <Status message={action.busy ? 'Working…' : action.message} error={action.error}/>
    <div className="lc-actions"><button className="button primary" disabled={action.busy}>Save book</button><button type="button" className="button secondary" onClick={onCancel}>Close</button></div>
  </form>;
}

function BookAdmin({ token }: { token: string }) {
  const books = useResource<BookCard[]>('/library/admin/books', token);
  const [editing, setEditing] = useState<BookDetail | null | 'new'>(null);
  const action = useAction();
  return <section className="panel control-section"><Heading title="Library" text="Add books, set prices and publish them. Buyers keep access even if you unpublish."/>
    <Status error={books.error || action.error}/>
    {editing ? <BookEditor key={editing === 'new' ? 'new' : editing.id} book={editing === 'new' ? null : editing} token={token} onCancel={() => { setEditing(null); void books.reload(); }} onSaved={() => { setEditing(null); void books.reload(); }}/> :
      <button className="button primary" onClick={() => setEditing('new')}>Add a book</button>}
    <div className="admin-order-list">{books.data?.map(b => <article className="admin-order" key={b.id}>
      <div className="admin-order-heading"><div><strong>{b.title}</strong><small>{b.author} · {naira(b.priceKobo)}{b.hasFile ? ' · PDF' : ''}</small></div><span>{b.published ? 'PUBLISHED' : 'DRAFT'}</span></div>
      <button className="text-button" onClick={() => { void action.run(async () => setEditing(await api<BookDetail>('/library/admin/books/' + b.id, { token }))); }}>Edit</button>
    </article>)}</div>
  </section>;
}

type Post = { id: string; title: string; category: string; summary: string; sourceName: string | null; sourceUrl: string | null; status: string; isVerified: boolean; publishedAt: string | null; expiresAt: string | null };

function NewsEditor({ post, token, onDone }: { post: Post | null; token: string; onDone: () => void }) {
  const [form, setForm] = useState({ title: post?.title || '', category: post?.category || 'GENERAL', summary: post?.summary || '', sourceName: post?.sourceName || '', sourceUrl: post?.sourceUrl || '', expiresAt: post?.expiresAt?.slice(0, 10) || '' });
  const action = useAction();
  const set = (patch: Partial<typeof form>) => setForm(old => ({ ...old, ...patch }));
  async function save(event: FormEvent) {
    event.preventDefault();
    const saved = await action.run(() => api('/admin/news' + (post ? '/' + post.id : ''), { token, method: post ? 'PATCH' : 'POST', body: { ...form, sourceName: form.sourceName || null, sourceUrl: form.sourceUrl || null, expiresAt: form.expiresAt || null } }));
    if (saved) onDone();
  }
  return <form className="control-add" onSubmit={e => { void save(e); }}>
    <label className="control-field">Title<input required minLength={5} maxLength={160} value={form.title} onChange={e => set({ title: e.target.value })}/></label>
    <label className="control-field">Category<select value={form.category} onChange={e => set({ category: e.target.value })}>{NEWS_CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
    <label className="control-field">Short summary<textarea rows={2} required minLength={10} maxLength={300} value={form.summary} onChange={e => set({ summary: e.target.value })}/></label>
    <label className="control-field">Source name<input maxLength={100} value={form.sourceName} onChange={e => set({ sourceName: e.target.value })}/></label>
    <label className="control-field">Official source link<input type="url" maxLength={500} placeholder="https://" value={form.sourceUrl} onChange={e => set({ sourceUrl: e.target.value })}/></label>
    <label className="control-field">Hide after (optional)<input type="date" value={form.expiresAt} onChange={e => set({ expiresAt: e.target.value })}/></label>
    <p className="control-help">Saving always creates or updates a draft. Publishing is a separate review action.</p>
    <Status error={action.error}/>
    <div className="lc-actions"><button className="button primary" disabled={action.busy}>{action.busy ? 'Saving…' : 'Save draft'}</button><button type="button" className="button secondary" onClick={onDone}>Close</button></div>
  </form>;
}

function NewsAdmin({ token }: { token: string }) {
  const [status, setStatus] = useState('ALL');
  const posts = useResource<Post[]>('/admin/news' + (status === 'ALL' ? '' : '?status=' + status), token);
  const [editing, setEditing] = useState<Post | null | 'new'>(null);
  const action = useAction();
  const done = () => { setEditing(null); void posts.reload(); };
  return <section className="panel control-section"><Heading title="Education news review queue" text="Review RSS, curated intake and manual drafts. Ingested content never publishes automatically."/>
    <Status error={posts.error || action.error}/>
    {editing ? <NewsEditor key={editing === 'new' ? 'new' : editing.id} post={editing === 'new' ? null : editing} token={token} onDone={done}/> :
      <div className="lc-actions"><button className="button primary" onClick={() => setEditing('new')}>Write a draft</button><label className="control-field">Queue status<select value={status} onChange={e => setStatus(e.target.value)}>{['ALL', 'DRAFT', 'PUBLISHED', 'ARCHIVED', 'REJECTED'].map(value => <option key={value}>{value}</option>)}</select></label></div>}
    <div className="admin-order-list">{posts.data?.map(p => <article className="admin-order" key={p.id}>
      <div className="admin-order-heading"><div><strong>{p.title}</strong><small>{p.category}{p.sourceName ? ` · ${p.sourceName}` : ''}{p.isVerified ? ' · verified' : ''}</small></div><span>{p.status}</span></div>
      <p>{p.summary}</p>
      <div className="lc-actions">
        {p.status === 'DRAFT' && <><button className="text-button" onClick={() => setEditing(p)}>Edit draft</button><button className="text-button" onClick={() => { if (window.confirm('Publish this reviewed item?')) void action.run(() => api('/admin/news/' + p.id + '/publish', { token, method: 'POST' })).then(done); }}>Publish</button><button className="text-button" onClick={() => { if (window.confirm('Reject this draft?')) void action.run(() => api('/admin/news/' + p.id + '/reject', { token, method: 'POST' })).then(done); }}>Reject</button></>}
        {p.status === 'PUBLISHED' && <button className="text-button" onClick={() => { if (window.confirm('Archive this news item?')) void action.run(() => api('/admin/news/' + p.id + '/archive', { token, method: 'POST' })).then(done); }}>Archive</button>}
        {p.sourceUrl && <a className="text-button" href={p.sourceUrl} target="_blank" rel="noopener noreferrer">Open source</a>}
      </div>
    </article>)}</div>
  </section>;
}

type Pricing = { airtimePercent: number; dataPercent: number; dataFlatNaira: number; pinFlatNaira: number; lessonCommissionPercent: number };
const PRICE_FIELDS: [keyof Pricing, string, number][] = [
  ['airtimePercent', 'Airtime service fee (%)', 20], ['dataPercent', 'Data bundle markup (%)', 50], ['dataFlatNaira', 'Data bundle extra (₦ per bundle)', 5000],
  ['pinFlatNaira', 'Result PIN extra (₦ per PIN)', 5000], ['lessonCommissionPercent', 'Commission on paid lessons (%)', 50],
];

function PricingForm({ initial, token }: { initial: Pricing; token: string }) {
  const [form, setForm] = useState<Record<keyof Pricing, string>>(() => Object.fromEntries(PRICE_FIELDS.map(([k]) => [k, String(initial[k])])) as Record<keyof Pricing, string>);
  const action = useAction();
  return <form className="control-add" onSubmit={e => { e.preventDefault(); void action.run(() => api('/pricing/admin', { token, method: 'PUT', body: Object.fromEntries(PRICE_FIELDS.map(([k]) => [k, Number(form[k])])) }), 'Prices saved. New orders use them immediately.'); }}>
    {PRICE_FIELDS.map(([key, text, max]) => <label className="control-field" key={key}>{text}<input type="number" min={0} max={max} step="0.1" required value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })}/></label>)}
    <Status message={action.message} error={action.error}/>
    <button className="button primary" disabled={action.busy}>Save prices</button>
  </form>;
}

function PricingAdmin({ token }: { token: string }) {
  const pricing = useResource<Pricing>('/pricing/admin', token);
  return <section className="panel control-section"><Heading title="Profit and pricing" text="Set supplier markups here. AdminJS Service pricing controls exact JAMB and NIN/BVN prices."/>
    <Status error={pricing.error}/>{pricing.data && <PricingForm initial={pricing.data} token={token}/>}
  </section>;
}

export function LearningAdmin({ section, auth, onAuth }: PageProps & { section: AdminSection }) {
  if (!auth) return <SignInPrompt onAuth={onAuth}>Sign in with a staff account to manage this section.</SignInPrompt>;
  const Panel = { help: HelpAdmin, teachers: TeacherAdmin, books: BookAdmin, news: NewsAdmin, pricing: PricingAdmin }[section];
  return <Panel token={auth.token}/>;
}
