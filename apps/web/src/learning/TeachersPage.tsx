import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { day, label, naira, SignInPrompt, Status, Tabs, Title, useAction, useResource, type PageProps } from './shared';

type Slot = { from: string; to: string };
export type Availability = { timezone?: string; slots?: { morning?: Slot; afternoon?: Slot; evening?: Slot } };
type Teacher = { id: string; name: string; headline: string; bio: string; qualifications: string; subjects: string[]; levels: string[]; teacherType: string; teachingTrack: string | null; islamicSubjects: string[]; yearsExperience: number | null; institution: string | null; teachingLanguages: string[]; whatsapp?: string | null; availableDays: string[]; availability: Availability | null; state: string; town: string; mode: 'ONLINE' | 'PHYSICAL' | 'BOTH'; feeKobo: number };
export type Profile = Omit<Teacher, 'name' | 'id'> & { phone: string; status: string; adminNote: string | null; documentId: string | null };
type Lesson = { id: string; subject: string; message: string; lessons: number; mode: string; totalKobo: number; commissionKobo: number; status: string; under18: boolean; disputeReason: string | null; createdAt: string; teacherName: string; studentName: string; teacherPhone: string | null; contactName: string | null; contactPhone: string | null };
type Lessons = { asStudent: Lesson[]; asTeacher: Lesson[] };

const LEVELS: [string, string][] = [['PRIMARY', 'Primary'], ['JSS', 'JSS (Junior secondary)'], ['SSS', 'SSS (Senior secondary)'], ['TERTIARY', 'Tertiary / university'], ['JAMB', 'JAMB / UTME'], ['OTHER', 'Other']];
const TEACHER_TYPES: [string, string][] = [['WESTERN', 'School / western education teacher'], ['ISLAMIC', 'Islamic education teacher'], ['BOTH', 'Islamic and school education'], ['VOCATIONAL', 'Vocational / skills instructor']];
const TRACKS: [string, string][] = [['SCIENCE', 'Science'], ['ART', 'Arts / humanities'], ['COMMERCIAL', 'Commercial'], ['SOCIAL_SCIENCE', 'Social sciences'], ['TECHNICAL', 'Technical'], ['VOCATIONAL', 'Vocational / trade'], ['GENERAL', 'General primary education'], ['ISLAMIC', 'Islamic studies']];
const DAYS: [string, string][] = [['MONDAY', 'Mon'], ['TUESDAY', 'Tue'], ['WEDNESDAY', 'Wed'], ['THURSDAY', 'Thu'], ['FRIDAY', 'Fri'], ['SATURDAY', 'Sat'], ['SUNDAY', 'Sun']];
const PHONE = '0[789][0-9]{9}';
const modeText = { ONLINE: 'Online', PHYSICAL: 'In person', BOTH: 'Online or in person' };
const defaultSlots = { morning: { from: '08:00', to: '12:00' }, afternoon: { from: '13:00', to: '16:00' }, evening: { from: '17:00', to: '20:00' } };

function BookingForm({ teacher, token, onDone, onCancel }: { teacher: Teacher; token: string; onDone: () => void; onCancel: () => void }) {
  const [form, setForm] = useState({ subject: teacher.subjects[0], message: '', lessons: '4', mode: teacher.mode === 'PHYSICAL' ? 'PHYSICAL' : 'ONLINE', under18: false, contactPhone: '', guardianName: '', guardianConsent: false });
  const action = useAction();
  const set = (patch: Partial<typeof form>) => setForm(old => ({ ...old, ...patch }));
  async function submit(event: FormEvent) {
    event.preventDefault();
    const sent = await action.run(() => api('/teachers/lessons', { token, method: 'POST', body: {
      teacherId: teacher.id, subject: form.subject, message: form.message, lessons: Number(form.lessons), mode: form.mode, under18: form.under18, contactPhone: form.contactPhone,
      ...(form.under18 ? { guardianName: form.guardianName, guardianConsent: form.guardianConsent } : {}),
    } }));
    if (sent) onDone();
  }
  return <form className="panel commerce-form" onSubmit={e => { void submit(e); }}>
    <h2>Request lessons with {teacher.name}</h2>
    <label className="control-field">Subject<select value={form.subject} onChange={e => set({ subject: e.target.value })}>{teacher.subjects.map(s => <option key={s}>{s}</option>)}</select></label>
    <label className="control-field">Number of lessons<input type="number" min={1} max={30} required value={form.lessons} onChange={e => set({ lessons: e.target.value })}/></label>
    <label className="control-field">Lesson type<select value={form.mode} onChange={e => set({ mode: e.target.value })}>
      {teacher.mode !== 'PHYSICAL' && <option value="ONLINE">Online</option>}{teacher.mode !== 'ONLINE' && <option value="PHYSICAL">In person</option>}</select></label>
    <label className="control-field">What do you need help with?<textarea rows={3} minLength={10} maxLength={1000} required value={form.message} onChange={e => set({ message: e.target.value })}/></label>
    <label className="lc-check"><input type="checkbox" checked={form.under18} onChange={e => set({ under18: e.target.checked })}/><span>The student is under 18</span></label>
    {form.under18 && <label className="control-field">Parent or guardian’s name<input required minLength={3} maxLength={120} value={form.guardianName} onChange={e => set({ guardianName: e.target.value })}/></label>}
    <label className="control-field">{form.under18 ? 'Parent or guardian’s phone' : 'Your phone number'}<input inputMode="numeric" pattern={PHONE} placeholder="08012345678" required value={form.contactPhone} onChange={e => set({ contactPhone: e.target.value })}/></label>
    {form.under18 && <label className="lc-check"><input type="checkbox" required checked={form.guardianConsent} onChange={e => set({ guardianConsent: e.target.checked })}/>
      <span>My parent or guardian agrees to these lessons and will be present or aware of every session.</span></label>}
    <p><strong>Total: {naira(teacher.feeKobo * (Number(form.lessons) || 0))}</strong> — you pay only after the teacher accepts.</p>
    <Status error={action.error}/>
    <div className="lc-actions"><button className="button primary" disabled={action.busy}>{action.busy ? 'Sending…' : 'Send request'}</button>
      <button type="button" className="button secondary" onClick={onCancel}>Cancel</button></div>
  </form>;
}

function LessonList({ lessons, as, token, reload }: { lessons: Lesson[]; as: 'student' | 'teacher'; token: string; reload: () => Promise<void> }) {
  const action = useAction();
  async function act(lesson: Lesson, name: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    let reason: string | undefined;
    if (name === 'DISPUTE') {
      reason = window.prompt('Tell us what went wrong')?.trim();
      if (!reason) return;
    }
    await action.run(() => api('/teachers/lessons/' + lesson.id, { token, method: 'POST', body: { action: name, reason } }));
    await reload();
  }
  if (!lessons.length) return <div className="panel lc-empty"><p>{as === 'student' ? 'You have not requested any lessons yet.' : 'No students have contacted you yet.'}</p></div>;
  const button = (lesson: Lesson, name: string, text: string, primary = false, confirmText?: string) =>
    <button className={'button ' + (primary ? 'primary' : 'secondary')} disabled={action.busy} onClick={() => { void act(lesson, name, confirmText); }}>{text}</button>;
  return <div className="lc-list"><Status error={action.error}/>{lessons.map(l => <article className="panel lc-row" key={l.id}>
    <div><h3>{l.subject} · {as === 'student' ? l.teacherName : l.studentName}{l.under18 && <span className="lc-badge">Under 18</span>}</h3>
      <small>{day(l.createdAt)} · {l.lessons} lesson(s) · {label(l.mode)} · {naira(l.totalKobo)}</small>
      <p className="lc-text">{l.message}</p>
      {as === 'student' && l.teacherPhone && <p><strong>Teacher’s phone: <a href={'tel:' + l.teacherPhone}>{l.teacherPhone}</a></strong></p>}
      {as === 'teacher' && l.contactPhone && <p><strong>{l.under18 ? 'Parent or guardian' : 'Student'}: {l.contactName}, <a href={'tel:' + l.contactPhone}>{l.contactPhone}</a></strong></p>}
      {l.disputeReason && <p className="lc-text">Reported problem: {l.disputeReason}</p>}
    </div>
    <div className="lc-side"><span className={'lc-badge ' + l.status}>{label(l.status)}</span>
      {as === 'teacher' && l.status === 'REQUESTED' && <>{button(l, 'ACCEPT', 'Accept', true)}{button(l, 'DECLINE', 'Decline')}</>}
      {as === 'teacher' && (l.status === 'PAID' || l.status === 'DISPUTED') && button(l, 'REFUND', 'Refund student', false, 'Return the full payment to the student?')}
      {as === 'student' && l.status === 'ACCEPTED' && button(l, 'PAY', 'Pay ' + naira(l.totalKobo), true, 'Pay ' + naira(l.totalKobo) + ' from your wallet? We hold it until you confirm the lessons.')}
      {as === 'student' && (l.status === 'REQUESTED' || l.status === 'ACCEPTED') && button(l, 'CANCEL', 'Cancel request')}
      {as === 'student' && l.status === 'PAID' && <>{button(l, 'CONFIRM', 'Lessons completed', true, 'Confirm only after you have received the lessons. This releases the money to the teacher.')}{button(l, 'DISPUTE', 'Report a problem')}</>}
    </div>
  </article>)}</div>;
}

export function TeacherForm({ profile, token, reload }: { profile: Profile | null; token: string; reload: () => Promise<void> }) {
  const oldSlots = profile?.availability?.slots || {};
  const [form, setForm] = useState({
    headline: profile?.headline || '', bio: profile?.bio || '', qualifications: profile?.qualifications || '', subjects: profile?.subjects.join(', ') || '',
    levels: profile?.levels || ['SSS'], teacherType: profile?.teacherType || 'WESTERN', teachingTrack: profile?.teachingTrack || 'GENERAL',
    islamicSubjects: profile?.islamicSubjects?.join(', ') || '', yearsExperience: profile?.yearsExperience == null ? '' : String(profile.yearsExperience),
    institution: profile?.institution || '', teachingLanguages: profile?.teachingLanguages?.join(', ') || 'English',
    availableDays: profile?.availableDays || ['SATURDAY', 'SUNDAY'], availability: {
      morning: { ...defaultSlots.morning, ...(oldSlots.morning || {}) }, afternoon: { ...defaultSlots.afternoon, ...(oldSlots.afternoon || {}) }, evening: { ...defaultSlots.evening, ...(oldSlots.evening || {}) },
    }, state: profile?.state || '', town: profile?.town || '', mode: profile?.mode || 'BOTH',
    feeNaira: profile ? String(profile.feeKobo / 100) : '2000', phone: profile?.phone || '', whatsapp: profile?.whatsapp || '',
  });
  const save = useAction();
  const upload = useAction();
  const set = (patch: Partial<typeof form>) => setForm(old => ({ ...old, ...patch }));
  const setSlot = (slot: keyof typeof form.availability, patch: Partial<Slot>) => setForm(old => ({ ...old, availability: { ...old.availability, [slot]: { ...old.availability[slot], ...patch } } }));
  async function submit(event: FormEvent) {
    event.preventDefault();
    await save.run(() => api('/teachers/me', { token, method: 'PUT', body: {
      ...form, feeNaira: Number(form.feeNaira), yearsExperience: form.yearsExperience === '' ? undefined : Number(form.yearsExperience), whatsapp: form.whatsapp.trim() || undefined,
      subjects: form.subjects.split(',').map(s => s.trim()).filter(Boolean), islamicSubjects: form.islamicSubjects.split(',').map(s => s.trim()).filter(Boolean),
      teachingLanguages: form.teachingLanguages.split(',').map(s => s.trim()).filter(Boolean), availability: { timezone: 'Africa/Lagos', slots: form.availability },
    } }), 'Profile saved. It will be reviewed before students see it.');
    await reload();
  }
  async function sendDocument(file?: File) {
    if (!file) return;
    const body = new FormData(); body.append('file', file);
    await upload.run(() => api('/teachers/me/document', { token, method: 'POST', body, timeoutMs: 120_000 }), 'Document uploaded.');
    await reload();
  }
  return <>
    {profile && <p className="notice">Profile status: <strong>{label(profile.status)}</strong>{profile.adminNote ? ' — ' + profile.adminNote : ''}{!profile.documentId ? '. Upload your ID or certificate below so we can review it.' : ''}</p>}
    <form className="panel commerce-form" onSubmit={e => { void submit(e); }}>
      <div className="teacher-form-intro"><span className="eyebrow">TEACHER ONBOARDING</span><h2>Tell students how you can help</h2><p>Complete this educational profile carefully. It helps us match you with the right learners and prepare your subject assessment.</p></div>
      <label className="control-field">Headline<input required minLength={5} maxLength={100} placeholder="Mathematics and Physics tutor" value={form.headline} onChange={e => set({ headline: e.target.value })}/></label>
      <label className="control-field">About you<textarea rows={4} required minLength={20} maxLength={1500} value={form.bio} onChange={e => set({ bio: e.target.value })}/><small>Do not put phone numbers or addresses here.</small></label>
      <label className="control-field">Qualifications<input required minLength={3} maxLength={500} placeholder="B.Sc. Education, NCE, ijazah or relevant certificate" value={form.qualifications} onChange={e => set({ qualifications: e.target.value })}/></label>
      <div className="field-row"><label className="control-field">What kind of teacher are you?<select value={form.teacherType} onChange={e => set({ teacherType: e.target.value })}>{TEACHER_TYPES.map(([code, text]) => <option key={code} value={code}>{text}</option>)}</select></label>
        <label className="control-field">Main field or combination<select value={form.teachingTrack} onChange={e => set({ teachingTrack: e.target.value })}>{TRACKS.map(([code, text]) => <option key={code} value={code}>{text}</option>)}</select></label></div>
      <label className="control-field">Subjects or courses you teach<input required placeholder="Mathematics, Physics, Biology" value={form.subjects} onChange={e => set({ subjects: e.target.value })}/><small>Separate each subject or course with a comma. These power matching and your readiness test.</small></label>
      {(form.teacherType === 'ISLAMIC' || form.teacherType === 'BOTH') && <label className="control-field">Islamic subjects / maddoji you can teach<input required={form.teacherType === 'ISLAMIC'} placeholder="Tafsir, Hadith, Fiqh, Qur’an, Arabic" value={form.islamicSubjects} onChange={e => set({ islamicSubjects: e.target.value })}/><small>List the maddoji or Islamic courses you are confident teaching.</small></label>}
      <fieldset className="lc-levels"><legend>Levels you teach</legend>{LEVELS.map(([code, text]) => <label className="lc-check" key={code}><input type="checkbox" checked={form.levels.includes(code)} onChange={e => set({ levels: e.target.checked ? [...form.levels, code] : form.levels.filter(l => l !== code) })}/><span>{text}</span></label>)}</fieldset>
      <div className="field-row"><label className="control-field">Years of teaching experience<input type="number" min={0} max={60} value={form.yearsExperience} onChange={e => set({ yearsExperience: e.target.value })}/></label>
        <label className="control-field">School, institution or centre (optional)<input maxLength={160} placeholder="Name of school or learning centre" value={form.institution} onChange={e => set({ institution: e.target.value })}/></label></div>
      <label className="control-field">Languages you can teach in<input required placeholder="English, Hausa, Arabic" value={form.teachingLanguages} onChange={e => set({ teachingLanguages: e.target.value })}/></label>
      <div className="field-row"><label className="control-field">State<input required minLength={2} maxLength={40} value={form.state} onChange={e => set({ state: e.target.value })}/></label>
        <label className="control-field">Town or area<input required minLength={2} maxLength={60} value={form.town} onChange={e => set({ town: e.target.value })}/></label></div>
      <label className="control-field">Lesson type<select value={form.mode} onChange={e => set({ mode: e.target.value as Teacher['mode'] })}><option value="BOTH">Online or in person</option><option value="ONLINE">Online only</option><option value="PHYSICAL">In person only</option></select></label>
      <label className="control-field">Fee per lesson (₦)<input type="number" min={500} max={500000} required value={form.feeNaira} onChange={e => set({ feeNaira: e.target.value })}/></label>
      <div className="field-row"><label className="control-field">Phone number<input inputMode="numeric" pattern={PHONE} required value={form.phone} onChange={e => set({ phone: e.target.value })}/><small>Shared only with students who have paid.</small></label>
        <label className="control-field">WhatsApp number<input inputMode="numeric" pattern={PHONE} value={form.whatsapp} onChange={e => set({ whatsapp: e.target.value })}/><small>Used for lesson coordination after a booking.</small></label></div>
      <fieldset className="lc-levels"><legend>Days you normally teach</legend>{DAYS.map(([code, text]) => <label className="lc-check" key={code}><input type="checkbox" checked={form.availableDays.includes(code)} onChange={e => set({ availableDays: e.target.checked ? [...form.availableDays, code] : form.availableDays.filter(day => day !== code) })}/><span>{text}</span></label>)}</fieldset>
      <fieldset className="availability-box"><legend>Lesson hours (Africa/Lagos)</legend><p className="control-help">Choose the time windows when students can request a lesson.</p>{(['morning', 'afternoon', 'evening'] as const).map(slot => <div className="availability-row" key={slot}><strong>{slot.charAt(0).toUpperCase() + slot.slice(1)}</strong><input type="time" aria-label={slot + ' start'} value={form.availability[slot].from} onChange={e => setSlot(slot, { from: e.target.value })}/><span>to</span><input type="time" aria-label={slot + ' end'} value={form.availability[slot].to} onChange={e => setSlot(slot, { to: e.target.value })}/></div>)}</fieldset>
      <Status message={save.message} error={save.error}/>
      <button className="button primary" disabled={save.busy}>{save.busy ? 'Saving…' : profile ? 'Update profile' : 'Save teacher profile'}</button>
    </form>
    {profile && <div className="panel commerce-form">
      <label className="control-field">ID card or teaching certificate (PDF or photo, up to 15 MB)<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" disabled={upload.busy} onChange={e => { void sendDocument(e.target.files?.[0]); e.target.value = ''; }}/></label>
      <Status message={upload.busy ? 'Uploading…' : upload.message} error={upload.error}/>
      <small>Only administrators can see this document.</small>
    </div>}
  </>;
}

export function TeachersPage({ auth, onAuth }: PageProps) {
  const [tab, setTab] = useState<'find' | 'lessons' | 'teach'>('find');
  const [subject, setSubject] = useState('');
  const [state, setState] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Teacher | null>(null);
  const [sent, setSent] = useState(false);
  const teachers = useResource<Teacher[]>('/teachers' + query);
  const lessons = useResource<Lessons>(auth ? '/teachers/lessons' : null, auth?.token);
  const mine = useResource<{ profile: Profile | null }>(auth ? '/teachers/me' : null, auth?.token);
  const pricing = useResource<{ lessonCommissionPercent: number }>('/pricing');
  function search(event: FormEvent) {
    event.preventDefault(); setSelected(null);
    const params = new URLSearchParams();
    if (subject.trim()) params.set('subject', subject.trim());
    if (state.trim()) params.set('state', state.trim());
    setQuery(params.size ? '?' + params.toString() : '');
  }
  return <div className="content-page directory-page">
    <Title eyebrow="EXTRA LESSONS" title="Teachers">Find a teacher for extra lessons and exam preparation, or apply to teach.</Title>
    <Tabs value={tab} onChange={value => { setTab(value); setSelected(null); if (value === 'lessons') void lessons.reload(); }} items={[['find', 'Find a teacher'], ['lessons', 'My lessons'], ['teach', 'Teach with us']]}/>
    {tab === 'find' && <>
      <Status message={sent ? 'Request sent. Open My lessons to follow it.' : ''} error={teachers.error}/>
      {selected && auth ? <BookingForm key={selected.id} teacher={selected} token={auth.token} onCancel={() => setSelected(null)} onDone={() => { setSelected(null); setSent(true); void lessons.reload(); }}/> : <>
        <form className="lc-search" onSubmit={search}><input placeholder="Subject" aria-label="Subject" value={subject} onChange={e => setSubject(e.target.value)}/>
          <input placeholder="State" aria-label="State" value={state} onChange={e => setState(e.target.value)}/><button className="button primary">Search</button></form>
        <div className="lc-grid">{teachers.data?.map(t => <article className="panel lc-card" key={t.id}>
          <h2>{t.name}</h2><strong>{t.headline}</strong><p>{t.bio}</p>
          <small>{t.qualifications}</small><small>{t.teacherType === 'ISLAMIC' ? 'Islamic teacher' : t.teacherType === 'BOTH' ? 'Islamic and school teacher' : t.teacherType === 'VOCATIONAL' ? 'Vocational instructor' : 'School teacher'}{t.teachingTrack ? ' · ' + t.teachingTrack.replace('_', ' ') : ''}</small><small>{t.subjects.join(', ')} · {t.town}, {t.state} · {modeText[t.mode]}</small><small>Teaches: {t.levels.join(', ')}{t.availableDays.length ? ' · Available ' + t.availableDays.map(day => day.slice(0, 3)).join(', ') : ''}</small>
          <strong>{naira(t.feeKobo)} per lesson</strong>
          <button className="button primary" onClick={() => { if (auth) { setSelected(t); setSent(false); } else onAuth(); }}>Request lessons</button>
        </article>)}
        {teachers.data && !teachers.data.length && <div className="panel lc-empty"><p>No teachers match yet. Try another subject or state.</p></div>}</div>
      </>}
    </>}
    {tab === 'lessons' && (!auth ? <SignInPrompt onAuth={onAuth}>Sign in to see your lessons.</SignInPrompt> : <>
      <Status error={lessons.error}/>
      <h2>Lessons I requested</h2><LessonList lessons={lessons.data?.asStudent || []} as="student" token={auth.token} reload={lessons.reload}/>
      {!!mine.data?.profile && <><h2>My students</h2><LessonList lessons={lessons.data?.asTeacher || []} as="teacher" token={auth.token} reload={lessons.reload}/></>}
    </>)}
    {tab === 'teach' && (!auth ? <SignInPrompt onAuth={onAuth}>Create an account or sign in to apply as a teacher.</SignInPrompt> : <>
      <p className="notice">We review every teacher before students see them.{pricing.data?.lessonCommissionPercent ? ' The platform keeps ' + pricing.data.lessonCommissionPercent + '% of each paid lesson.' : ''} Earnings go to your wallet after the student confirms the lessons.</p>
      <Status error={mine.error}/>
      {mine.data && <TeacherForm key={auth.user.id} profile={mine.data.profile} token={auth.token} reload={mine.reload}/>}
    </>)}
  </div>;
}
